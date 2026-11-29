import { useState, type FormEvent } from 'react';
import { Badge, Button, Card, ErrorBanner, Field, PageHeader, TextInput } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { errorMessage, requireSupabase } from '../../lib/supabase';
import { nameError } from '../../lib/validation';

export function ProfilePage() {
  const { profile, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalid = nameError(fullName);
    if (invalid) {
      setError(invalid);
      setMessage(null);
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const { error: updateError } = await requireSupabase()
        .from('profiles')
        .update({ full_name: fullName.trim(), phone: phone.trim() || null })
        .eq('id', profile!.id);
      if (updateError) throw new Error(errorMessage(updateError));
      await refreshProfile();
      setMessage('Profil berhasil disimpan.');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Profil" subtitle="Data akun guru yang tersimpan di Supabase." />
      <ErrorBanner message={error} />
      {message && <div className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</div>}
      <Card>
        <dl className="mb-5 space-y-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Email</dt>
            <dd className="text-right">{profile?.email ?? '-'}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-slate-500">Peran</dt>
            <dd><Badge tone="info">Guru</Badge></dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-slate-500">Status akun</dt>
            <dd><Badge tone={profile?.is_active ? 'success' : 'warning'}>{profile?.is_active ? 'Aktif' : 'Nonaktif'}</Badge></dd>
          </div>
        </dl>

        <form onSubmit={save} className="space-y-4" noValidate>
          <Field label="Nama lengkap">
            <TextInput value={fullName} onChange={(event) => setFullName(event.target.value)} required />
          </Field>
          <Field label="Nomor telepon (opsional)">
            <TextInput value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="08xxxxxxxxxx" />
          </Field>
          <Button type="submit" loading={busy}>Simpan profil</Button>
        </form>
      </Card>
    </>
  );
}
