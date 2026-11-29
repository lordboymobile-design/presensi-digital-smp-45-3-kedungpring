import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Field,
  InfoBanner,
  PageHeader,
  TextareaInput,
  TextInput
} from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useOnline } from '../../hooks/useOnline';
import { useSchoolSettings } from '../../hooks/useSchoolSettings';
import { saveSchoolSettings } from '../../lib/api';
import { getDeviceIdentifier } from '../../lib/device';
import { SCHOOL_TIME_ZONE, supabaseConfig } from '../../lib/env';
import {
  SCHOOL_ASSETS_BUCKET,
  SCHOOL_LOGO_PATH,
  logoFileError
} from '../../lib/school';
import { errorMessage, requireSupabase } from '../../lib/supabase';
import {
  addressError,
  contactEmailError,
  contactPhoneError,
  npsnError,
  schoolNameError,
  websiteError
} from '../../lib/validation';

export function SettingsPage() {
  const { profile } = useAuth();
  const { settings, logoUrl, refresh } = useSchoolSettings();
  const online = useOnline();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);

  const [schoolName, setSchoolName] = useState('');
  const [npsn, setNpsn] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setSchoolName(settings.school_name);
      setNpsn(settings.npsn ?? '');
      setAddress(settings.address ?? '');
      setPhone(settings.phone ?? '');
      setEmail(settings.email ?? '');
      setWebsite(settings.website ?? '');
    }
  }, [settings]);

  const clearFile = () => {
    setLogoFile(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const validate = (): string | null =>
    schoolNameError(schoolName) ??
    npsnError(npsn) ??
    contactEmailError(email) ??
    contactPhoneError(phone) ??
    websiteError(website) ??
    addressError(address);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const invalid = validate();
    if (invalid) {
      setError(invalid);
      return;
    }
    if (logoFile) {
      const invalidLogo = logoFileError(logoFile);
      if (invalidLogo) {
        setError(invalidLogo);
        return;
      }
    }

    setBusy(true);
    try {
      let logoPath = settings?.logo_path ?? null;
      if (logoFile) {
        const { error: uploadError } = await requireSupabase()
          .storage.from(SCHOOL_ASSETS_BUCKET)
          .upload(SCHOOL_LOGO_PATH, logoFile, { upsert: true, contentType: logoFile.type });
        if (uploadError) throw new Error(errorMessage(uploadError));
        logoPath = SCHOOL_LOGO_PATH;
      }

      await saveSchoolSettings({
        school_name: schoolName.trim(),
        npsn: npsn.trim() || null,
        address: address.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || null,
        website: website.trim() || null,
        logo_path: logoPath
      });
      await refresh();
      clearFile();
      setMessage('Identitas sekolah berhasil disimpan.');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const removeLogo = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await saveSchoolSettings({
        school_name: schoolName.trim(),
        npsn: npsn.trim() || null,
        address: address.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || null,
        website: website.trim() || null,
        logo_path: null
      });
      await refresh();
      const { error: deleteError } = await requireSupabase()
        .storage.from(SCHOOL_ASSETS_BUCKET)
        .remove([SCHOOL_LOGO_PATH]);
      setMessage(
        deleteError
          ? 'Logo dihapus dari data sekolah, tetapi file lama gagal dihapus dari Storage.'
          : 'Logo sekolah berhasil dihapus.'
      );
      clearFile();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Pengaturan"
        subtitle="Identitas sekolah dan konfigurasi fondasi aplikasi."
        action={
          <Button variant="secondary" onClick={() => navigate('/admin/profile')}>
            Profil Administrator
          </Button>
        }
      />
      <InfoBanner>
        Isi data resmi sekolah sesuai dokumen sekolah. Aplikasi tidak mengarang NPSN, alamat, atau
        logo. Perubahan yang disimpan tampil di halaman login dan panel pengguna.
      </InfoBanner>
      <ErrorBanner message={error} />
      {message && (
        <div className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold text-slate-900">Identitas sekolah</h2>
          <p className="mt-1 text-sm text-slate-500">Data ini dapat diubah oleh administrator.</p>

          <form onSubmit={save} className="mt-4 space-y-4" noValidate>
            <Field label="Nama sekolah">
              <TextInput value={schoolName} onChange={(event) => setSchoolName(event.target.value)} required />
            </Field>
            <Field label="NPSN" hint="6-12 digit angka sesuai data resmi; kosongkan bila belum tersedia.">
              <TextInput
                value={npsn}
                onChange={(event) => setNpsn(event.target.value)}
                inputMode="numeric"
                placeholder="NPSN sekolah"
              />
            </Field>
            <Field label="Alamat">
              <TextareaInput
                rows={2}
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="Alamat resmi sekolah"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Telepon sekolah (opsional)">
                <TextInput value={phone} onChange={(event) => setPhone(event.target.value)} />
              </Field>
              <Field label="Email sekolah (opsional)">
                <TextInput
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </Field>
            </div>
            <Field label="Website sekolah (opsional)" hint=" Diawali http:// atau https://.">
              <TextInput
                type="url"
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
                placeholder="https://..."
              />
            </Field>

            <div>
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Logo sekolah</span>
              <div className="flex flex-wrap items-center gap-3">
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt="Logo sekolah saat ini"
                    className="h-14 w-14 rounded-xl border border-slate-200 bg-white object-contain p-1"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-500">
                    Tanpa logo
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(event) => setLogoFile(event.target.files?.[0] ?? null)}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-teal-700 hover:file:bg-teal-100"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    {logoFile ? `Akan diunggah: ${logoFile.name}` : 'PNG/JPEG/WebP, maksimal 2 MB.'}
                  </p>
                  {settings?.logo_path && (
                    <button
                      type="button"
                      onClick={removeLogo}
                      disabled={busy}
                      className="mt-2 text-xs font-semibold text-rose-600 hover:underline disabled:text-slate-400"
                    >
                      Hapus logo
                    </button>
                  )}
                </div>
              </div>
            </div>

            <Button type="submit" loading={busy}>Simpan identitas sekolah</Button>
          </form>
        </Card>

        <div className="space-y-4">
          <Card>
            <h2 className="font-semibold text-slate-900">Status sistem</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-500">Koneksi</dt>
                <dd><Badge tone={online ? 'success' : 'warning'}>{online ? 'Online' : 'Offline'}</Badge></dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-500">Supabase</dt>
                <dd><Badge tone={supabaseConfig.configured ? 'success' : 'danger'}>{supabaseConfig.configured ? 'Terhubung' : 'Belum diisi'}</Badge></dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-500">Pendaftaran publik</dt>
                <dd><Badge tone="success">Dinonaktifkan</Badge></dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Zona waktu</dt>
                <dd className="font-medium">{SCHOOL_TIME_ZONE}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Akun</dt>
                <dd className="text-right font-medium">{profile?.full_name}</dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-slate-500">ID perangkat lokal</dt>
                <dd className="break-all font-mono text-xs">{getDeviceIdentifier()}</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <h2 className="font-semibold text-slate-900">Arsitektur keamanan</h2>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600">
              <li>Semua tabel aplikasi memakai Row Level Security.</li>
              <li>Service_role key tidak pernah dikirim ke browser.</li>
              <li>Pembuatan akun guru memakai Edge Function; penerbitan QR dan status guru memakai RPC dengan pemeriksaan peran.</li>
              <li>Identitas sekolah hanya bisa diubah administrator; logo dibatasi pada satu jalur di Storage.</li>
              <li>Kata sandi administrator diubah lewat Supabase Auth, bukan disimpan di kode.</li>
              <li>Antrean presensi offline disimpan di IndexedDB dan dikirim otomatis saat koneksi kembali.</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
