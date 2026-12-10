import { createBrowserRouter } from 'react-router-dom';
import { AppLayout } from './layout/app-layout';
import { ProtectedRoute } from '../features/auth/components/protected-route';
import { ChangePasswordPage } from '../features/auth/pages/change-password-page';
import { ForgotPasswordPage } from '../features/auth/pages/forgot-password-page';
import { HomePage } from '../features/auth/pages/home-page';
import { LoginPage } from '../features/auth/pages/login-page';
import { ResetPasswordPage } from '../features/auth/pages/reset-password-page';
import { SessionsPage } from '../features/auth/pages/sessions-page';
import { BookAppointmentPage } from '../features/appointments/pages/book-appointment-page';
import { MyAppointmentsPage } from '../features/appointments/pages/my-appointments-page';
import { AuditEventsPage } from '../features/audit/pages/audit-events-page';
import { ImagingUploadPage } from '../features/diagnostics/pages/imaging-upload-page';
import { LabUploadPage } from '../features/diagnostics/pages/lab-upload-page';
import { MedicalReviewInboxPage } from '../features/validation/pages/medical-review-inbox-page';
import { PatientResultsPage } from '../features/delivery/pages/patient-results-page';
import { RepresentationsPage } from '../features/representations/pages/representations-page';
import { SchedulesAdminPage } from '../features/schedules/pages/schedules-admin-page';
import { UsersAdminPage } from '../features/users/pages/users-admin-page';
import { LandingPage } from '../features/landing/pages/landing-page';
import { RegisterPage } from '../features/onboarding/pages/register-page';
import { VerificationPage } from '../features/onboarding/pages/verification-page';
import { DeskRegisterPage } from '../features/onboarding/pages/desk-register-page';
import { VerificationReviewPage } from '../features/onboarding/pages/verification-review-page';
import { DoctorAgendaPage } from '../features/schedules/pages/doctor-agenda-page';
import { StatusPage } from '../shared/ui/status-page';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <LandingPage />,
  },
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/register',
    element: <RegisterPage />,
  },
  {
    path: '/forgot-password',
    element: <ForgotPasswordPage />,
  },
  {
    path: '/reset-password',
    element: <ResetPasswordPage />,
  },
  {
    path: '/app',
    element: (
      <ProtectedRoute>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <HomePage /> },
      { path: 'sessions', element: <SessionsPage /> },
      { path: 'change-password', element: <ChangePasswordPage /> },
      { path: 'appointments', element: <MyAppointmentsPage /> },
      { path: 'appointments/book', element: <BookAppointmentPage /> },
      {
        path: 'diagnostics/laboratory',
        element: (
          <ProtectedRoute allowedRoles={['LABORATORIO']}>
            <LabUploadPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'diagnostics/imaging',
        element: (
          <ProtectedRoute allowedRoles={['IMAGENES']}>
            <ImagingUploadPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'diagnostics/validation',
        element: (
          <ProtectedRoute allowedRoles={['VALIDADOR', 'MEDICO']}>
            <MedicalReviewInboxPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'results',
        element: (
          <ProtectedRoute allowedRoles={['PACIENTE', 'REPRESENTANTE']}>
            <PatientResultsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'representations',
        element: (
          <ProtectedRoute
            allowedRoles={['PACIENTE', 'REPRESENTANTE', 'AGENTE_ADMISION', 'ADMINISTRADOR']}
          >
            <RepresentationsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'verification',
        element: (
          <ProtectedRoute allowedRoles={['PACIENTE', 'REPRESENTANTE']}>
            <VerificationPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'admission/register',
        element: (
          <ProtectedRoute allowedRoles={['AGENTE_ADMISION']}>
            <DeskRegisterPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'doctor/agenda',
        element: (
          <ProtectedRoute allowedRoles={['MEDICO', 'VALIDADOR']}>
            <DoctorAgendaPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'admission/verifications',
        element: (
          <ProtectedRoute allowedRoles={['AGENTE_ADMISION']}>
            <VerificationReviewPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'audit',
        element: (
          <ProtectedRoute allowedRoles={['AUDITOR']}>
            <AuditEventsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'admin/users',
        element: (
          <ProtectedRoute allowedRoles={['ADMINISTRADOR']}>
            <UsersAdminPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'admin/schedules',
        element: (
          <ProtectedRoute allowedRoles={['ADMINISTRADOR']}>
            <SchedulesAdminPage />
          </ProtectedRoute>
        ),
      },
    ],
  },
  {
    path: '/403',
    element: (
      <StatusPage
        code="403"
        title="Acceso denegado"
        message="No tiene permisos para realizar esta operación."
      />
    ),
  },
  {
    path: '*',
    element: (
      <StatusPage
        code="404"
        title="Página no encontrada"
        message="La dirección solicitada no existe o ya no está disponible."
      />
    ),
  },
]);
