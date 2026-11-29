import { Card } from '../components/ui';
import { SCHOOL_NAME } from '../lib/env';

export function SetupPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl items-center px-4 py-10">
      <Card className="w-full">
        <p className="text-sm font-semibold text-teal-700">Presensi Digital</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Supabase belum dikonfigurasi</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Aplikasi {SCHOOL_NAME} memerlukan Project URL dan anon/public key Supabase. Keduanya
          bukan rahasia dan dibatasi oleh Row Level Security. Jangan pernah memakai service_role
          key di frontend.
        </p>

        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-slate-700">
          <li>Salin <code className="rounded bg-slate-100 px-1.5 py-0.5">.env.example</code> menjadi <code className="rounded bg-slate-100 px-1.5 py-0.5">.env</code>.</li>
          <li>Isi <code className="rounded bg-slate-100 px-1.5 py-0.5">VITE_SUPABASE_URL</code> dan <code className="rounded bg-slate-100 px-1.5 py-0.5">VITE_SUPABASE_ANON_KEY</code>.</li>
          <li>Jalankan kedua migrasi di folder <code className="rounded bg-slate-100 px-1.5 py-0.5">supabase/migrations/</code> pada SQL Editor Supabase.</li>
          <li>Buat administrator pertama memakai <code className="rounded bg-slate-100 px-1.5 py-0.5">supabase/bootstrap-admin.sql.template</code>.</li>
          <li>Jalankan <code className="rounded bg-slate-100 px-1.5 py-0.5">npm run dev</code> dan muat ulang halaman.</li>
        </ol>

        <p className="mt-5 rounded-xl bg-teal-50 px-4 py-3 text-sm text-teal-900">
          Panduan lengkap ada di <code className="font-semibold">README.md</code> dan{' '}
          <code className="font-semibold">supabase/README.md</code>.
        </p>
      </Card>
    </main>
  );
}
