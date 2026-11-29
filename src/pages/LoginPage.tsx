import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { Button, Card, ErrorBanner, Field, TextInput } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useSchoolSettings } from '../hooks/useSchoolSettings';
import { emailError } from '../lib/validation';

export function LoginPage() {
  const { profile, loading, signIn } = useAuth();
  const { schoolName, logoUrl } = useSchoolSettings();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validation, setValidation] = useState<string | null>(null);

  if (!loading && profile) {
    return <Navigate to={profile.role === 'administrator' ? '/admin' : '/teacher'} replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invalid = emailError(email);
    setValidation(invalid);
    if (invalid) return;

    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
      navigate('/', { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Login gagal.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-teal-50 to-slate-100 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          {logoUrl && (
            <img
              src={logoUrl}
              alt="Logo sekolah"
              className="mx-auto mb-3 h-16 w-16 rounded-2xl border border-slate-200 bg-white object-contain p-1"
            />
          )}
          <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">Presensi Digital</p>
          <h1 className="mt-2 text-xl font-bold leading-tight text-slate-900 sm:text-2xl">
            {schoolName}
          </h1>
          <p className="mt-2 text-sm text-slate-600">Masuk menggunakan akun sekolah Anda.</p>
        </div>

        <Card>
          <ErrorBanner message={error ?? validation} />
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Field label="Email" error={validation}>
              <TextInput
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setValidation(null);
                }}
                placeholder="nama@sekolah.example"
              />
            </Field>
            <Field label="Kata sandi">
              <div className="relative">
                <TextInput
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  minLength={10}
                  className="pr-12"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Masukkan kata sandi"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>
            <Button type="submit" loading={busy} className="w-full">
              <LogIn className="h-4 w-4" /> Masuk
            </Button>
          </form>
        </Card>

        <p className="mt-4 text-center text-xs text-slate-500">
          Pendaftaran publik dinonaktifkan. Akun dibuat oleh administrator.
        </p>
      </div>
    </main>
  );
}
