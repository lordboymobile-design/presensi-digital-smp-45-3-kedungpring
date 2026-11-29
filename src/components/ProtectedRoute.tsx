import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { LoadingState } from './ui';
import type { Role } from '../lib/types';

export function ProtectedRoute({ roles }: { roles?: Role[] }) {
  const { profile, loading } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingState label="Memeriksa sesi…" />;
  if (!profile) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (roles && !roles.includes(profile.role)) {
    return <Navigate to={profile.role === 'administrator' ? '/admin' : '/teacher'} replace />;
  }
  return <Outlet />;
}
