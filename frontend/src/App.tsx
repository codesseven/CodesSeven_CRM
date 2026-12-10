import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ModuleKey } from './types';
import { getFirstPermittedRoute } from './utils/rbacRoutes';
import { AccessDeniedPage } from './pages/AccessDeniedPage';
import { Layout } from './components/layout/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { LeadsPage } from './pages/LeadsPage';
import { ClientsPage } from './pages/ClientsPage';
import { FollowUpsPage } from './pages/FollowUpsPage';
import { TasksPage } from './pages/TasksPage';
import { ProposalsPage } from './pages/ProposalsPage';
import { QuotationsPage } from './pages/QuotationsPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ClientPortalPage } from './pages/ClientPortalPage';
import { ReportsPage } from './pages/ReportsPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { EmployeeProfilePage } from './pages/EmployeeProfilePage';
import { EmployeeDocumentsPage } from './pages/EmployeeDocumentsPage';
import { MyDocumentsPage } from './pages/MyDocumentsPage';
import { CatalogPage } from './pages/CatalogPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { SettingsPage } from './pages/SettingsPage';
import { RoleAccessPolicyPage } from './pages/RoleAccessPolicyPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';

const RoutePermissionSync: React.FC = () => {
  const location = useLocation();
  const { user, refreshPermissions } = useAuth();

  useEffect(() => {
    if (user) {
      void refreshPermissions();
    }
  }, [location.pathname, user, refreshPermissions]);

  return null;
};

const HomeRedirect: React.FC = () => {
  const { user, loading, permissionsLoaded, hasPermission, hasAnySettingsPermission, hasClientPermission } = useAuth();

  if (loading || (user && !permissionsLoaded)) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  const target = getFirstPermittedRoute(
    user.role,
    hasPermission,
    hasAnySettingsPermission,
    hasClientPermission
  );
  if (!target) {
    return (
      <AccessDeniedPage
        title="403 — No Workspace Modules Permitted"
        message="Your account currently has no enabled CRM modules. Please contact your Super Admin to assign module permissions."
      />
    );
  }

  return <Navigate to={target} replace />;
};

const EmployeeProfileGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { employeeId } = useParams<{ employeeId: string }>();
  const { user, hasPermission } = useAuth();

  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'SUPER_ADMIN') return <>{children}</>;

  const isOwnProfile = Boolean(
    employeeId && (employeeId === user.id || (user.employeeId && employeeId === user.employeeId))
  );

  if (isOwnProfile || hasPermission('EMPLOYEES', 'view')) {
    return <>{children}</>;
  }

  return <AccessDeniedPage moduleKey="EMPLOYEES" />;
};

// Protected Route Component with Role & Dynamic RBAC Module enforcement
const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  roles?: string[];
  moduleKey?: ModuleKey | 'SETTINGS_ANY';
}> = ({ children, roles, moduleKey }) => {
  const { user, loading, permissionsLoaded, hasPermission, hasAnySettingsPermission } = useAuth();

  if (loading || (user && !permissionsLoaded)) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-900">
        <div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // If user is a Client, redirect from admin pages to /portal
  if (user.role === 'CLIENT' && !window.location.pathname.startsWith('/portal')) {
    return <Navigate to="/portal" replace />;
  }

  if (roles && !roles.includes(user.role) && user.role !== 'SUPER_ADMIN') {
    return (
      <AccessDeniedPage
        moduleKey={moduleKey}
        message={`Your role (${user.role.replace(/_/g, ' ')}) is not authorized to access this page.`}
      />
    );
  }

  if (moduleKey && user.role !== 'SUPER_ADMIN') {
    const allowed =
      moduleKey === 'SETTINGS_ANY'
        ? hasAnySettingsPermission()
        : hasPermission(moduleKey, 'view');

    if (!allowed) {
      return <AccessDeniedPage moduleKey={moduleKey} />;
    }
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <RoutePermissionSync />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<HomeRedirect />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute moduleKey="DASHBOARD">
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leads"
              element={
                <ProtectedRoute moduleKey="LEADS">
                  <LeadsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/clients"
              element={
                <ProtectedRoute moduleKey="CLIENTS">
                  <ClientsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/followups"
              element={
                <ProtectedRoute moduleKey="FOLLOWUPS">
                  <FollowUpsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/tasks"
              element={
                <ProtectedRoute moduleKey="TASKS">
                  <TasksPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/proposals"
              element={
                <ProtectedRoute moduleKey="PROPOSALS">
                  <ProposalsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/quotations"
              element={
                <ProtectedRoute moduleKey="QUOTATIONS">
                  <QuotationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/invoices"
              element={
                <ProtectedRoute moduleKey="INVOICES">
                  <InvoicesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/payments"
              element={
                <ProtectedRoute moduleKey="PAYMENTS">
                  <PaymentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/projects"
              element={
                <ProtectedRoute moduleKey="PROJECTS">
                  <ProjectsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/portal/*"
              element={
                <ProtectedRoute roles={['CLIENT', 'SUPER_ADMIN']}>
                  <ClientPortalPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedRoute moduleKey="REPORTS">
                  <ReportsPage />
                </ProtectedRoute>
              }
            />
            <Route path="/communication-logs" element={<HomeRedirect />} />
            <Route path="/excel-migration" element={<HomeRedirect />} />

            {/* Management & Admin Routes (Dynamic RBAC enforced) */}
            <Route
              path="/employees"
              element={
                <ProtectedRoute moduleKey="EMPLOYEES">
                  <EmployeesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/employee-documents"
              element={
                <ProtectedRoute moduleKey="EMPLOYEE_DOCUMENTS">
                  <EmployeeDocumentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-documents"
              element={
                <ProtectedRoute roles={['SUPER_ADMIN', 'ADMIN', 'SALES_MANAGER', 'EMPLOYEE', 'ACCOUNTS']}>
                  <MyDocumentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/employees/:employeeId"
              element={
                <ProtectedRoute roles={['SUPER_ADMIN', 'ADMIN', 'SALES_MANAGER', 'EMPLOYEE', 'ACCOUNTS']}>
                  <EmployeeProfileGuard>
                    <EmployeeProfilePage />
                  </EmployeeProfileGuard>
                </ProtectedRoute>
              }
            />
            <Route
              path="/catalog"
              element={
                <ProtectedRoute moduleKey="CATALOG">
                  <CatalogPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/audit-logs"
              element={
                <ProtectedRoute moduleKey="AUDIT_LOGS">
                  <AuditLogsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute moduleKey="SETTINGS_ANY">
                  <SettingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/rbac-policies"
              element={
                <ProtectedRoute roles={['SUPER_ADMIN']}>
                  <RoleAccessPolicyPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
