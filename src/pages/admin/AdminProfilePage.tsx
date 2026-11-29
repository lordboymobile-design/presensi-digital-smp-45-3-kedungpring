import { useState, type FormEvent } from 'react';
import { Badge, Button, Card, ErrorBanner, Field, PageHeader, TextInput } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { errorMessage, requireSupabase } from '../../lib/supabase';
import { contactEmailError, contactPhoneError, nameError, passwordError } from '../../lib/validation';

export function AdminProfilePage() {
  const { profile, user, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [email, setEmail] = useState(profile?.email ?? user?.email ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeEmail = user?.email ?? profile?.email ?? '';

  const verifyCurrentPassword = async (supabase: ReturnType<typeof requireSupabase>, password: string) => {
    if (!password) throw new Error('Kata sandi saat ini wajib diisi.');
    if (!activeEmail) throw new Error('Email akun administrator tidak ditemukan.');
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: activeEmail,
      password
    });
    if (signInError) throw new Error('Kata sandi saat ini tidak benar.');
  };

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const invalid = nameError(fullName) ?? contactEmailError(email) ?? contactPhoneError(phone);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (!profile) {
      setError('Profil administrator belum tersedia.');
      return;
    }

    setProfileBusy(true);
    const supabase = requireSupabase();
    const nextEmail = email.trim().toLowerCase();
    const emailChanged = nextEmail !== activeEmail.toLowerCase();

    try {
      if (emailChanged) await verifyCurrentPassword(supabase, currentPassword);

      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          phone: phone.trim() || null
        })
        .eq('id', profile.id);
      if (profileError) throw new Error(errorMessage(profileError));

      let pendingEmail = false;
      let confirmedEmail = false;
      if (emailChanged) {
        const { data, error: authError } = await supabase.auth.updateUser(
          { email: nextEmail },
          { emailRedirectTo: window.location.origin }
        );
        if (authError) throw new Error(errorMessage(authError));
        pendingEmail = Boolean(data.user?.new_email);
        confirmedEmail = data.user?.email?.toLowerCase() === nextEmail;
      }

      await refreshProfile();
      if (pendingEmail) setEmail(activeEmail);
      if (confirmedEmail) setEmail(nextEmail);
      setCurrentPassword('');
      setMessage(
        pendingEmail
          ? 'Profil disimpan. Email baru menunggu konfirmasi sesuai kebijakan Supabase Auth.'
          : 'Profil administrator berhasil disimpan.'
      );
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setProfileBusy(false);
    }
  };

  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const invalid = passwordError(newPassword);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi kata sandi tidak sama.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Kata sandi baru harus berbeda dari kata sandi saat ini.');
      return;
    }

    setPasswordBusy(true);
    try {
      const supabase = requireSupabase();
      await verifyCurrentPassword(supabase, currentPassword);
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw new Error(errorMessage(updateError));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage('Kata sandi administrator berhasil diubah.');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Profil Administrator"
        subtitle="Kelola identitas dan kredensial akun administrator yang sedang masuk."
      />
      <ErrorBanner message={error} />
      {message && (
        <div className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold text-slate-900">Data administrator</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Peran</dt>
              <dd><Badge tone="info">Administrator</Badge></dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Status akun</dt>
              <dd>
                <Badge tone={profile?.is_active ? 'success' : 'warning'}>
                  {profile?.is_active ? 'Aktif' : 'Nonaktif'}
                </Badge>
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Email login saat ini</dt>
              <dd className="break-all text-right">{activeEmail || '-'}</dd>
            </div>
          </dl>

          <form onSubmit={saveProfile} className="mt-5 space-y-4" noValidate>
            <Field label="Nama lengkap">
              <TextInput value={fullName} onChange={(event) => setFullName(event.target.value)} required />
            </Field>
            <Field label="Email" hint="Perubahan email mengikuti konfirmasi Supabase Auth.">
              <TextInput
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
              />
            </Field>
            <Field label="Nomor telepon (opsional)">
              <TextInput
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="08xxxxxxxxxx"
              />
            </Field>
            <Field
              label="Kata sandi saat ini"
              hint="Wajib diisi hanya bila email ikut diubah."
            >
              <TextInput
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                autoComplete="current-password"
              />
            </Field>
            <Button type="submit" loading={profileBusy}>Simpan data administrator</Button>
          </form>
        </Card>

        <Card>
          <h2 className="font-semibold text-slate-900">Ganti kata sandi</h2>
          <p className="mt-1 text-sm text-slate-500">
            Kata sandi baru tidak disimpan di repo dan hanya dikirim sekali melalui Supabase Auth.
          </p>
          <form onSubmit={changePassword} className="mt-4 space-y-4" noValidate>
            <Field label="Kata sandi saat ini">
              <TextInput
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </Field>
            <Field label="Kata sandi baru" hint="Minimal 10 karakter, memuat huruf besar, kecil, dan angka.">
              <TextInput
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                required
              />
            </Field>
            <Field label="Konfirmasi kata sandi baru">
              <TextInput
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                required
              />
            </Field>
            <Button type="submit" variant="secondary" loading={passwordBusy}>
              Perbarui kata sandi
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
