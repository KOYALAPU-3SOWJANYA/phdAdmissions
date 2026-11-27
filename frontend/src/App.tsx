import { lazy, Suspense, type ReactNode } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/common";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { TopProgress } from "@/components/layout/PageTransition";
import { useAuth } from "@/lib/auth";
import { ROLE_HOME } from "@/lib/constants";

const HomePage = lazy(() => import("@/pages/public/HomePage"));
const LoginPage = lazy(() => import("@/pages/auth/LoginPage"));
const RegisterPage = lazy(() => import("@/pages/auth/RegisterPage"));
const VerifyEmailPage = lazy(() => import("@/pages/auth/VerifyEmailPage"));
const ForgotPasswordPage = lazy(() => import("@/pages/auth/ForgotPasswordPage"));

const ApplicantDashboard = lazy(() => import("@/pages/applicant/DashboardPage"));
const ApplicationWizardPage = lazy(() => import("@/pages/applicant/ApplicationWizardPage"));
const DocumentsPage = lazy(() => import("@/pages/applicant/DocumentsPage"));
const PaymentsPage = lazy(() => import("@/pages/applicant/PaymentsPage"));
const StatusPage = lazy(() => import("@/pages/applicant/StatusPage"));
const InterviewPage = lazy(() => import("@/pages/applicant/InterviewPage"));
const HelpdeskPage = lazy(() => import("@/pages/applicant/HelpdeskPage"));
const ProfilePage = lazy(() => import("@/pages/applicant/ProfilePage"));
const NotificationsPage = lazy(() => import("@/pages/shared/NotificationsPage"));

const AdminDashboard = lazy(() => import("@/pages/admin/DashboardPage"));
const ApplicationsPage = lazy(() => import("@/pages/admin/ApplicationsPage"));
const ApplicationDetailPage = lazy(() => import("@/pages/admin/ApplicationDetailPage"));
const MeritListPage = lazy(() => import("@/pages/admin/MeritListPage"));
const SupervisorsPage = lazy(() => import("@/pages/admin/SupervisorsPage"));
const CyclesPage = lazy(() => import("@/pages/admin/CyclesPage"));
const DepartmentsPage = lazy(() => import("@/pages/admin/DepartmentsPage"));
const ProgramsPage = lazy(() => import("@/pages/admin/ProgramsPage"));
const AnnouncementsPage = lazy(() => import("@/pages/admin/AnnouncementsPage"));
const UsersPage = lazy(() => import("@/pages/admin/UsersPage"));
const AuditLogsPage = lazy(() => import("@/pages/admin/AuditLogsPage"));
const HelpdeskAdminPage = lazy(() => import("@/pages/admin/HelpdeskAdminPage"));
const SettingsPage = lazy(() => import("@/pages/admin/SettingsPage"));
const ReportsPage = lazy(() => import("@/pages/admin/ReportsPage"));

const FacultyDashboard = lazy(() => import("@/pages/faculty/FacultyDashboard"));
const AssignmentsPage = lazy(() => import("@/pages/faculty/AssignmentsPage"));
const EvaluatePage = lazy(() => import("@/pages/faculty/EvaluatePage"));
const FacultyProfilePage = lazy(() => import("@/pages/faculty/FacultyProfilePage"));

/** Login and register pages: a signed in user is sent to their portal (or back to the page they came from). */
function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingState />;
  if (user) {
    const home = ROLE_HOME[user.role];
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from && from.startsWith(home) ? from : home} replace />;
  }
  return <>{children}</>;
}

function SuperAdminOnly({ children }: { children: ReactNode }) {
  return <ProtectedRoute roles={["super_admin"]}>{children}</ProtectedRoute>;
}

function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
      <p className="font-serif text-6xl font-semibold text-navy">404</p>
      <p className="text-muted-foreground">The page you are looking for does not exist.</p>
      <Button asChild><Link to="/">Back to home</Link></Button>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<TopProgress />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<HomePage />} />
          <Route path="login" element={<GuestOnly><LoginPage /></GuestOnly>} />
          <Route path="register" element={<GuestOnly><RegisterPage /></GuestOnly>} />
          <Route path="verify-email" element={<VerifyEmailPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
        </Route>

        <Route path="applicant" element={<ProtectedRoute roles={["applicant"]}><DashboardLayout area="applicant" /></ProtectedRoute>}>
          <Route index element={<ApplicantDashboard />} />
          <Route path="application" element={<ApplicationWizardPage />} />
          <Route path="documents" element={<DocumentsPage />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="status" element={<StatusPage />} />
          <Route path="interview" element={<InterviewPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="helpdesk" element={<HelpdeskPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        <Route path="admin" element={<ProtectedRoute roles={["super_admin", "coordinator"]}><DashboardLayout area="admin" /></ProtectedRoute>}>
          <Route index element={<AdminDashboard />} />
          <Route path="applications" element={<ApplicationsPage />} />
          <Route path="applications/:id" element={<ApplicationDetailPage />} />
          <Route path="merit-list" element={<MeritListPage />} />
          <Route path="supervisors" element={<SupervisorsPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="helpdesk" element={<HelpdeskAdminPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="cycles" element={<SuperAdminOnly><CyclesPage /></SuperAdminOnly>} />
          <Route path="departments" element={<SuperAdminOnly><DepartmentsPage /></SuperAdminOnly>} />
          <Route path="programs" element={<SuperAdminOnly><ProgramsPage /></SuperAdminOnly>} />
          <Route path="announcements" element={<SuperAdminOnly><AnnouncementsPage /></SuperAdminOnly>} />
          <Route path="users" element={<SuperAdminOnly><UsersPage /></SuperAdminOnly>} />
          <Route path="audit-logs" element={<SuperAdminOnly><AuditLogsPage /></SuperAdminOnly>} />
          <Route path="settings" element={<SuperAdminOnly><SettingsPage /></SuperAdminOnly>} />
        </Route>

        <Route path="faculty" element={<ProtectedRoute roles={["faculty"]}><DashboardLayout area="faculty" /></ProtectedRoute>}>
          <Route index element={<FacultyDashboard />} />
          <Route path="assignments" element={<AssignmentsPage />} />
          <Route path="applications/:id" element={<EvaluatePage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<FacultyProfilePage />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
