import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { RefreshCw } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageHeader
} from '../../components/ui';
import { useAsyncData } from '../../hooks/useAsyncData';
import { getQrCodes, getStudents } from '../../lib/api';
import { errorMessage, requireSupabase } from '../../lib/supabase';
import { formatDateTimeJakarta } from '../../lib/time';

export function QrCodesPage() {
  const { data, loading, error, reload } = useAsyncData(async () => {
    const [students, codes] = await Promise.all([getStudents(), getQrCodes()]);
    return { students, codes };
  }, []);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const issue = async (studentId: string) => {
    setBusyId(studentId);
    setActionError(null);
    try {
      const { error: rpcError } = await requireSupabase().rpc('issue_student_qr_code', {
        p_student_id: studentId
      });
      if (rpcError) throw new Error(errorMessage(rpcError));
      reload();
    } catch (caught) {
      setActionError(errorMessage(caught));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Kartu QR Code"
        subtitle="Kartu QR unik per siswa. Penerbitan ulang akan mencabut kartu lama."
      />
      <ErrorBanner message={error ?? actionError} />
      {loading && <LoadingState />}
      {!loading && data && (
        <div className="space-y-5">
          <Card>
            <h2 className="mb-3 font-semibold text-slate-900">Kartu aktif</h2>
            {data.codes.filter((code) => code.is_active).length === 0 ? (
              <EmptyState title="Belum ada kartu QR aktif" description="Terbitkan kartu melalui daftar siswa di bawah." />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {data.codes
                  .filter((code) => code.is_active)
                  .map((code) => {
                    const student = data.students.find((item) => item.id === code.student_id);
                    return (
                      <div key={code.id} className="rounded-xl border border-slate-200 p-4 text-center">
                        <p className="font-semibold text-slate-900">{student?.full_name ?? 'Siswa tidak ditemukan'}</p>
                        <p className="mb-3 text-xs text-slate-500">{student?.nis ?? '-'}</p>
                        <div className="mx-auto w-fit rounded-lg bg-white p-2">
                          <QRCodeSVG value={code.payload} size={144} level="M" />
                        </div>
                        <p className="mt-3 break-all font-mono text-[10px] text-slate-500">{code.payload}</p>
                        <p className="mt-2 text-xs text-slate-500">Diterbitkan {formatDateTimeJakarta(code.issued_at)}</p>
                      </div>
                    );
                  })}
              </div>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 font-semibold text-slate-900">Daftar siswa</h2>
            {data.students.filter((student) => student.is_active).length === 0 ? (
              <EmptyState title="Belum ada siswa aktif" description="Tambahkan siswa di menu Data Siswa." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2">Siswa</th>
                      <th className="py-2">Kartu</th>
                      <th className="py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.students
                      .filter((student) => student.is_active)
                      .map((student) => {
                        const active = data.codes.find((code) => code.student_id === student.id && code.is_active);
                        return (
                          <tr key={student.id}>
                            <td className="py-2 font-medium">
                              {student.full_name}
                              <span className="block text-xs text-slate-500">{student.nis}</span>
                            </td>
                            <td className="py-2">
                              {active ? <Badge tone="success">Aktif</Badge> : <Badge>Belum ada</Badge>}
                            </td>
                            <td className="py-2 text-right">
                              <Button
                                variant={active ? 'secondary' : 'primary'}
                                loading={busyId === student.id}
                                onClick={() => issue(student.id)}
                              >
                                <RefreshCw className="h-4 w-4" />
                                {active ? 'Terbitkan ulang' : 'Terbitkan'}
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
