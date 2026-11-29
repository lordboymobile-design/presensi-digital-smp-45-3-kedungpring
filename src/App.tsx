import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './components/AdminLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { TeacherLayout } from './components/TeacherLayout';
import { LoadingState } from './components/ui';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { SchoolSettingsProvider } from './hooks/useSchoolSettings';
import { supabaseConfig } from './lib/env';
import { LoginPage } from './pages/LoginPage';
import { SetupPage } from './pages/SetupPage';
import { AcademicYearsPage } from './pages/admin/AcademicYearsPage';
import { AdminProfilePage } from './pages/admin/AdminProfilePage';
import { CheckInPage } from './pages/admin/CheckInPage';
import { CheckOutPage } from './pages/admin/CheckOutPage';
import { ClassesPage } from './pages/admin/ClassesPage';
import { DashboardPage } from './pages/admin/DashboardPage';
import { QrCodesPage } from './pages/admin/QrCodesPage';
import { RecapPage } from './pages/admin/RecapPage';
import { SettingsPage } from './pages/admin/SettingsPage';
import { StudentsPage } from './pages/admin/StudentsPage';
import { TeachersPage } from './pages/admin/TeachersPage';
import { HistoryPage } from './pages/teacher/HistoryPage';
import { HomePage } from './pages/teacher/HomePage';
import { ProfilePage } from './pages/teacher/ProfilePage';
import { ScannerPage } from './pages/teacher/ScannerPage';
import { SyncPage } from './pages/teacher/SyncPage';

function RootRedirect() {
  const { profile, loading } = useAuth();
  if (loading) return <LoadingState label="Menyiapkan aplikasi…" />;
  if (!profile) return <Navigate to="/login" replace />;
  return <Navigate to={profile.role === 'administrator' ? '/admin' : '/teacher'} replace />;
}

export default function App() {
  if (!supabaseConfig.configured) return <SetupPage />;

  return (
    <AuthProvider>
      <SchoolSettingsProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />

            <Route element={<ProtectedRoute roles={['administrator']} />}>
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<DashboardPage />} />
                <Route path="students" element={<StudentsPage />} />
                <Route path="teachers" element={<TeachersPage />} />
                <Route path="classes" element={<ClassesPage />} />
                <Route path="academic-years" element={<AcademicYearsPage />} />
                <Route path="qr-codes" element={<QrCodesPage />} />
                <Route path="check-in" element={<CheckInPage />} />
                <Route path="check-out" element={<CheckOutPage />} />
                <Route path="recap" element={<RecapPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="profile" element={<AdminProfilePage />} />
              </Route>
            </Route>

            <Route element={<ProtectedRoute roles={['teacher']} />}>
              <Route path="/teacher" element={<TeacherLayout />}>
                <Route index element={<HomePage />} />
                <Route path="scanner" element={<ScannerPage />} />
                <Route path="history" element={<HistoryPage />} />
                <Route path="sync" element={<SyncPage />} />
                <Route path="profile" element={<ProfilePage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </SchoolSettingsProvider>
    </AuthProvider>
  );
}
