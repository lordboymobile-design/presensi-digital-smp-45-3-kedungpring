import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  History,
  Home,
  LogOut,
  Menu,
  QrCode,
  RefreshCw,
  UserRound,
  X
} from 'lucide-react';
import { useAutoSync } from '../hooks/useAutoSync';
import { useAuth } from '../hooks/useAuth';
import { useSchoolSettings } from '../hooks/useSchoolSettings';
import { errorMessage } from '../lib/supabase';

const nav = [
  { to: '/teacher', label: 'Beranda', icon: Home, end: true },
  { to: '/teacher/scanner', label: 'Scanner QR', icon: QrCode },
  { to: '/teacher/history', label: 'Riwayat', icon: History },
  { to: '/teacher/sync', label: 'Sinkronisasi', icon: RefreshCw },
  { to: '/teacher/profile', label: 'Profil', icon: UserRound }
];

export function TeacherLayout() {
  const { profile, signOut } = useAuth();
  const { schoolName, logoUrl } = useSchoolSettings();
  const { error: syncError } = useAutoSync();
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
    <nav className="flex flex-col gap-1" aria-label="Navigasi guru">
      {nav.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={() => setOpen(false)}
          className={({ isActive }) =>
            `flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
              isActive ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'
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
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Buka menu"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {logoUrl && <img src={logoUrl} alt="Logo sekolah" className="h-8 w-8 shrink-0 rounded object-contain" />}
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-teal-800">{schoolName}</p>
            <p className="text-xs text-slate-500">Panel Guru</p>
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
          <button type="button" aria-label="Tutup menu" className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-white p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <p className="text-sm font-bold">{profile?.full_name}</p>
              <button type="button" onClick={() => setOpen(false)} aria-label="Tutup menu" className="p-1">
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            {links}
          </aside>
        </div>
      )}

      <div className="mx-auto flex w-full max-w-[1400px]">
        <aside className="sticky top-[65px] hidden h-[calc(100vh-65px)] w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 lg:flex">
          <div className="flex-1">{links}</div>
          <p className="truncate border-t border-slate-200 pt-4 text-sm font-medium text-slate-700">
            {profile?.full_name}
          </p>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-6">
          {(error ?? syncError) && (
            <div role="alert" className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error ?? syncError}
            </div>
          )}
          <Outlet />
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[10px] font-medium ${
                isActive ? 'text-teal-700' : 'text-slate-500'
              }`
            }
          >
            <Icon className="h-5 w-5" aria-hidden />
            {label === 'Sinkronisasi' ? 'Sinkron' : label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
