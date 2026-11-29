import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  InfoBanner,
  LoadingState,
  PageHeader
} from '../../components/ui';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useAuth } from '../../hooks/useAuth';
import { useOnline } from '../../hooks/useOnline';
import { buildAttendanceInput, resolveQrPayload } from '../../lib/attendance';
import { insertAttendanceRecord } from '../../lib/api';
import { getDeviceIdentifier } from '../../lib/device';
import { DB_NAME, countPendingAttendance, enqueueAttendance } from '../../lib/offline/db';
import { errorMessage } from '../../lib/supabase';
import { formatDateTimeJakarta, todayInJakarta } from '../../lib/time';
import type { SessionType } from '../../lib/types';
import { sessionLabel } from '../../lib/validation';

interface ScanResult {
  title: string;
  detail: string;
  tone: 'success' | 'warning';
}

export function ScannerPage() {
  const online = useOnline();
  const { user } = useAuth();
  const { data: queueCount, loading, error: loadError, reload } = useAsyncData(
    () => countPendingAttendance(),
    []
  );

  const [sessionType, setSessionType] = useState<SessionType>('check_in');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const processingRef = useRef(false);
  const lastScanRef = useRef<{ payload: string; at: number }>({ payload: '', at: 0 });
  const sessionRef = useRef<SessionType>(sessionType);
  const handlePayloadRef = useRef<(payload: string) => Promise<void>>(async () => {});

  useEffect(() => {
    sessionRef.current = sessionType;
  }, [sessionType]);

  const handlePayload = useCallback(
    async (payload: string) => {
      const now = Date.now();
      if (processingRef.current) return;
      if (payload === lastScanRef.current.payload && now - lastScanRef.current.at < 4000) return;
      processingRef.current = true;
      setProcessing(true);
      setResult(null);

      try {
        const currentSession = sessionRef.current;
        const scannedAt = new Date().toISOString();
        const resolution = await resolveQrPayload(payload, currentSession, todayInJakarta());

        if (resolution.duplicate) {
          setResult({
            tone: 'warning',
            title: `${resolution.student.full_name} sudah tercatat`,
            detail: `${sessionLabel(currentSession)} · ${formatDateTimeJakarta(resolution.duplicate.recorded_at)}`
          });
          lastScanRef.current = { payload, at: now };
          return;
        }

        if (!user) throw new Error('Sesi login berakhir. Silakan masuk lagi.');
        const inputOptions = { createdBy: user.id, scannedAt };

        if (online) {
          const record = await insertAttendanceRecord(
            buildAttendanceInput(resolution, { ...inputOptions, source: 'scanner' })
          );
          setResult({
            tone: 'success',
            title: `${resolution.student.full_name} tersimpan`,
            detail: `${sessionLabel(currentSession)} · ${formatDateTimeJakarta(record.recorded_at)} · ${
              resolution.schedule ? 'sesuai jadwal' : 'tanpa jadwal aktif'
            }`
          });
        } else {
          const syncId =
            typeof crypto !== 'undefined' && 'randomUUID' in crypto
              ? crypto.randomUUID()
              : `sync-${Date.now()}-${Math.random().toString(16).slice(2)}`;
          await enqueueAttendance({
            sync_id: syncId,
            student_id: resolution.student.id,
            qr_payload: payload,
            session_type: currentSession,
            scanned_at: scannedAt,
            status: 'pending',
            attempts: 0,
            last_error: null,
            created_at: scannedAt
          });
          setResult({
            tone: 'warning',
            title: `${resolution.student.full_name} masuk antrean`,
            detail: `Offline · dikirim saat koneksi kembali · ID ${syncId.slice(0, 8)}`
          });
          reload();
        }
        lastScanRef.current = { payload, at: now };
      } catch (caught) {
        setResult({ tone: 'warning', title: 'Kartu belum bisa diproses', detail: errorMessage(caught) });
      } finally {
        processingRef.current = false;
        setProcessing(false);
      }
    },
    [online, user, reload]
  );

  useEffect(() => {
    handlePayloadRef.current = handlePayload;
  }, [handlePayload]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  }, []);

  const tick = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (video && canvas && video.readyState >= 2 && video.videoWidth > 0) {
      const scale = Math.min(1, 640 / video.videoWidth);
      const width = Math.max(1, Math.round(video.videoWidth * scale));
      const height = Math.max(1, Math.round(video.videoHeight * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (context) {
        context.drawImage(video, 0, 0, width, height);
        const frame = context.getImageData(0, 0, width, height);
        const decoded = jsQR(frame.data, width, height, { inversionAttempts: 'dontInvert' });
        if (decoded?.data) void handlePayloadRef.current(decoded.data);
      }
    }
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setResult(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser ini tidak menyediakan akses kamera. Gunakan browser modern melalui HTTPS.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      video.srcObject = stream;
      await video.play();
      setCameraActive(true);
      if (rafRef.current === null) rafRef.current = requestAnimationFrame(tick);
    } catch (caught) {
      const name = caught instanceof Error ? caught.name : '';
      setCameraError(
        name === 'NotAllowedError'
          ? 'Izin kamera ditolak. Izinkan kamera di browser lalu coba lagi.'
          : errorMessage(caught)
      );
    }
  }, [tick]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  return (
    <>
      <PageHeader
        title="Scanner QR"
        subtitle="Pindai kartu siswa untuk presensi masuk atau pulang."
      />
      <ErrorBanner message={loadError} />
      <ErrorBanner message={cameraError} />

      <Card>
        <h2 className="font-semibold text-slate-900">Jenis presensi</h2>
        <p className="mt-1 text-sm text-slate-500">Pilih sesi sebelum memindai kartu.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(['check_in', 'check_out'] as SessionType[]).map((type) => (
            <Button
              key={type}
              variant={sessionType === type ? 'primary' : 'secondary'}
              aria-pressed={sessionType === type}
              onClick={() => {
                setSessionType(type);
                setResult(null);
              }}
            >
              {sessionLabel(type)}
            </Button>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={() => (cameraActive ? stopCamera() : void startCamera())}>
            {cameraActive ? 'Hentikan kamera' : 'Mulai kamera'}
          </Button>
          <Badge tone={online ? 'success' : 'warning'}>
            {online ? 'Online · langsung tersimpan' : 'Offline · masuk antrean'}
          </Badge>
          {processing && <span className="text-sm text-slate-500">Memproses kartu…</span>}
        </div>

        <div className="relative mt-4 overflow-hidden rounded-xl bg-slate-900">
          <video ref={videoRef} playsInline muted className="h-64 w-full object-cover" />
          {!cameraActive && (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-300">
              Kamera belum aktif
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-10 inset-y-14 rounded-lg border-2 border-white/60" />
          <canvas ref={canvasRef} className="hidden" />
        </div>

        {result && (
          <div
            role="status"
            className={`mt-4 rounded-xl border px-4 py-3 text-sm ${
              result.tone === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <p className="font-semibold">{result.title}</p>
            <p className="mt-1 text-xs">{result.detail}</p>
          </div>
        )}
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold text-slate-900">Kesiapan perangkat</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Koneksi</dt>
              <dd><Badge tone={online ? 'success' : 'warning'}>{online ? 'Online' : 'Offline'}</Badge></dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Penyimpanan antrean</dt>
              <dd className="font-mono text-xs">{DB_NAME}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Antrean tertunda</dt>
              <dd>
                {loading ? (
                  <LoadingState label="" />
                ) : (
                  <span className="font-semibold">{queueCount ?? 0}</span>
                )}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-slate-500">ID perangkat</dt>
              <dd className="break-all font-mono text-xs">{getDeviceIdentifier()}</dd>
            </div>
          </dl>
        </Card>

        <Card>
          <h2 className="font-semibold text-slate-900">Catatan pemindaian</h2>
          <InfoBanner>
            Kartu divalidasi terhadap data siswa dan kartu aktif di database. Jadwal kelas dipakai
            untuk menentukan batas keterlambatan; tanpa jadwal, presensi tetap tercatat sebagai hadir.
          </InfoBanner>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
            <li>Presensi ganda untuk siswa dan sesi yang sama ditolak.</li>
            <li>Saat offline, kartu disimpan di antrean lalu dikirim dari halaman Sinkronisasi.</li>
            <li>Kartu yang sudah dicabut tidak dapat dipakai.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}
