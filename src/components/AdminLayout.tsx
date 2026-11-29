import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CalendarDays,
  ClipboardCheck,
  Clock3,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Settings,
  UserRound,
  Users,
  X
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useSchoolSettings } from '../hooks/useSchoolSettings';
import { errorMessage } from '../lib/supabase';

const nav = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/students', label: 'Data Siswa', icon: Users },
  { to: '/admin/teachers', label: 'Data Guru', icon: GraduationCap },
  { to: '/admin/classes', label: 'Data Kelas', icon: ClipboardCheck },
  { to: '/admin/academic-years', label: 'Tahun Pelajaran', icon: CalendarDays },
  { to: '/admin/qr-codes', label: 'Kartu QR Code', icon: QrCode },
  { to: '/admin/check-in', label: 'Presensi Masuk', icon: Clock3 },
  { to: '/admin/check-out', label: 'Presensi Pulang', icon: Clock3 },
  { to: '/admin/recap', label: 'Rekap Kehadiran', icon: BarChart3 },
  { to: '/admin/settings', label: 'Pengaturan', icon: Settings },
  { to: '/admin/profile', label: 'Profil Administrator', icon: UserRound }
];

export function AdminLayout() {
  const { profile, signOut } = useAuth();
  const { schoolName, logoUrl } = useSchoolSettings();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogout = async () => {
    try {
      await signOut();
      navigate('/login', { replace: true });
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const links = (
    <nav className="flex flex-col gap-1" aria-label="Navigasi administrator">
      {nav.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={() => setOpen(false)}
          className={({ isActive }) =>
            `flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
              isActive
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`
          }
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden />
          {label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Buka menu"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex min-w-0 items-center justify-center gap-2">
          {logoUrl && <img src={logoUrl} alt="Logo sekolah" className="h-8 w-8 shrink-0 rounded object-contain" />}
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-teal-800">{schoolName}</p>
            <p className="text-xs text-slate-500">Panel Administrator</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          aria-label="Keluar"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
        >
          <LogOut className="h-5 w-5" />
        </button>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Tutup menu"
            className="absolute inset-0 bg-slate-900/50"
            onClick={() => setOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-white p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                {logoUrl && <img src={logoUrl} alt="Logo sekolah" className="h-8 w-8 shrink-0 rounded object-contain" />}
                <p className="truncate text-sm font-bold text-teal-800">{schoolName}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Tutup menu" className="p-1">
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            {links}
          </aside>
        </div>
      )}

      <div className="mx-auto flex w-full max-w-[1600px]">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white p-4 lg:flex">
          <div className="mb-6 flex items-center gap-2">
            {logoUrl && <img src={logoUrl} alt="Logo sekolah" className="h-9 w-9 shrink-0 rounded object-contain" />}
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight text-teal-800">{schoolName}</p>
              <p className="mt-1 text-xs text-slate-500">Panel Administrator</p>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">{links}</div>
          <div className="mt-4 border-t border-slate-200 pt-4">
            <p className="mb-2 truncate text-sm font-medium text-slate-700">{profile?.full_name}</p>
            <button
              type="button"
              onClick={handleLogout}
              className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4" /> Keluar
            </button>
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {error && (
            <div role="alert" className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
