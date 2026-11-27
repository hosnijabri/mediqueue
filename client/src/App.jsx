import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { Capacitor } from '@capacitor/core';
import MobileTrackerPage from './pages/mobile/MobileTrackerPage';

// Patient Pages
import HomePage          from './pages/patient/HomePage';
import DepartmentsPage   from './pages/patient/DepartmentsPage';
import DoctorsPage       from './pages/patient/DoctorsPage';
import ReservationPage   from './pages/patient/ReservationPage';
import ConfirmationPage  from './pages/patient/ConfirmationPage';
import CheckInPage       from './pages/patient/CheckInPage';
import QueueTrackingPage from './pages/patient/QueueTrackingPage';
import LoginPage         from './pages/patient/LoginPage';
import RegisterPage      from './pages/patient/RegisterPage';
import MyPrescriptionsPage from './pages/patient/MyPrescriptionsPage';

// Admin Pages
import AdminLayout          from './components/admin/AdminLayout';
import AdminOverviewPage    from './pages/admin/AdminOverviewPage';
import AdminDepartmentsPage from './pages/admin/AdminDepartmentsPage';
import AdminDoctorsPage     from './pages/admin/AdminDoctorsPage';
import AdminPatientsPage    from './pages/admin/AdminPatientsPage';
import AdminStaffPage       from './pages/admin/AdminStaffPage';
import AdminStatisticsPage  from './pages/admin/AdminStatisticsPage';
import AdminActivityLogsPage from './pages/admin/AdminActivityLogsPage';
import AdminCalendarPage    from './pages/admin/AdminCalendarPage';
import AdminOperationsPage  from './pages/admin/AdminOperationsPage';
import AdminFeedbackPage    from './pages/admin/AdminFeedbackPage';
import DoctorConsultationsPage from './pages/doctor/DoctorConsultationsPage';

// Doctor Pages
import CommunicationPage from './pages/doctor/CommunicationPage';

// ── Protected Route Guards ─────────────────────────────────────────────────
function RequireAuth({ element, roles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-teal-600 text-lg font-semibold">Loading…</div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  if (roles && !roles.includes(user.role)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center p-8">
          <p className="text-6xl mb-4">🚫</p>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
          <p className="text-gray-500 mb-6">You don't have permission to view this page.</p>
          <a href="/" className="px-5 py-2.5 bg-teal-600 text-white rounded-xl font-semibold hover:bg-teal-700 transition-colors">
            Go Home
          </a>
        </div>
      </div>
    );
  }

  return element;
}

// ── 404 Page ──────────────────────────────────────────────────────────────
function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center">
        <p className="text-7xl font-extrabold text-teal-600 mb-4">404</p>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Page Not Found</h1>
        <p className="text-gray-500 mb-6">The page you're looking for doesn't exist.</p>
        <a href="/" className="px-5 py-2.5 bg-teal-600 text-white rounded-xl font-semibold hover:bg-teal-700 transition-colors">
          Go Home
        </a>
      </div>
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────
export default function App() {
  // Native (Capacitor) build = patient app only: the website, dashboards and router are never mounted.
  if (Capacitor.isNativePlatform()) {
    return (
      <AuthProvider>
        <SocketProvider><MobileTrackerPage /></SocketProvider>
      </AuthProvider>
    );
  }

  return (
    <AuthProvider>
      <SocketProvider>
      <BrowserRouter>
        <Routes>
          {/* ── Public Patient Routes ── */}
          <Route path="/"             element={<HomePage />}          />
          <Route path="/departments"  element={<DepartmentsPage />}   />
          <Route path="/doctors"      element={<DoctorsPage />}       />
          <Route path="/reservation"  element={<ReservationPage />}   />
          <Route path="/confirmation" element={<ConfirmationPage />}  />
          <Route path="/checkin"      element={<CheckInPage />}       />
          <Route path="/queue"        element={<QueueTrackingPage />} />

          {/* ── Patient mobile app screen (also the native app's only screen) ── */}
          <Route path="/m" element={<MobileTrackerPage />} />

          <Route path="/my-prescriptions" element={<RequireAuth roles={['PATIENT']} element={<MyPrescriptionsPage />} />} />

          {/* ── Auth Routes ── */}
          <Route path="/login"    element={<LoginPage />}    />
          <Route path="/register" element={<RegisterPage />} />

          {/* ── Admin Routes (ADMIN role only) ── */}
          <Route path="/admin" element={<RequireAuth roles={['ADMIN']} element={<AdminLayout />} />}>
            <Route index              element={<AdminOverviewPage />}     />
            <Route path="departments" element={<AdminDepartmentsPage />}  />
            <Route path="doctors"     element={<AdminDoctorsPage />}      />
            <Route path="patients"    element={<AdminPatientsPage />}     />
            <Route path="staff"       element={<AdminStaffPage />}        />
            <Route path="statistics"  element={<AdminStatisticsPage />}   />
            <Route path="operations"  element={<AdminOperationsPage />}   />
            <Route path="feedback"    element={<AdminFeedbackPage />}     />
            {/* Old Daily Agenda / Queue Monitor links land on the combined page */}
            <Route path="queue"       element={<Navigate to="/admin/operations" replace />} />
            <Route path="agenda"      element={<Navigate to="/admin/operations" replace />} />
            <Route path="logs"        element={<AdminActivityLogsPage />} />
            <Route path="calendar"    element={<AdminCalendarPage />}     />
          </Route>

          {/* ── Doctor pages share the dashboard shell (DOCTOR + ADMIN) ── */}
          <Route element={<RequireAuth roles={['DOCTOR', 'ADMIN']} element={<AdminLayout />} />}>
            <Route path="/doctor/communication" element={<CommunicationPage />} />
            <Route path="/doctor/consultations" element={<RequireAuth roles={['DOCTOR']} element={<DoctorConsultationsPage />} />} />
            <Route path="/doctor/calendar"      element={<AdminCalendarPage />} />
          </Route>

          {/* ── Catch-all 404 ── */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
      </SocketProvider>
    </AuthProvider>
  );
}
