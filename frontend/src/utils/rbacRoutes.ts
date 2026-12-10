import { ClientModuleKey, ModuleKey, PermissionAction, Role } from '../types';

export const MODULE_ROUTE_META: Record<ModuleKey | 'SETTINGS_ANY', { label: string; route: string }> = {
  DASHBOARD: { label: 'Dashboard', route: '/dashboard' },
  LEADS: { label: 'Lead Management', route: '/leads' },
  CLIENTS: { label: 'Client Accounts', route: '/clients' },
  FOLLOWUPS: { label: 'Follow-ups & Alerts', route: '/followups' },
  TASKS: { label: 'Tasks & Activities', route: '/tasks' },
  PROPOSALS: { label: 'Proposal Generator', route: '/proposals' },
  QUOTATIONS: { label: 'Quotation Engine', route: '/quotations' },
  INVOICES: { label: 'Tax Invoices (GST)', route: '/invoices' },
  PAYMENTS: { label: 'Payments & Balance', route: '/payments' },
  PROJECTS: { label: 'Project Deliveries', route: '/projects' },
  REPORTS: { label: 'Reports & Analytics', route: '/reports' },
  COMMUNICATIONS: { label: 'Communication Logs', route: '/communication-logs' },
  EMPLOYEES: { label: 'Employees & Directory', route: '/employees' },
  EMPLOYEE_DOCUMENTS: { label: 'Employee Documents & HR', route: '/employee-documents' },
  ROLE_ACCESS_POLICY: { label: 'Role Access Policy', route: '/rbac-policies' },
  CATALOG: { label: 'Industries & Services', route: '/catalog' },
  AUDIT_LOGS: { label: 'System Audit Logs', route: '/audit-logs' },
  EXCEL_MIGRATION: { label: 'Excel Data Migration', route: '/excel-migration' },
  SETTINGS_BRANDING: { label: 'Identity & Branding Settings', route: '/settings?tab=branding' },
  SETTINGS_GST_BANKING: { label: 'GST & Banking Settings', route: '/settings?tab=gst' },
  SETTINGS_WHATSAPP: { label: 'WhatsApp Cloud API Settings', route: '/settings?tab=whatsapp' },
  SETTINGS_EMAIL: { label: 'Email & Templates Settings', route: '/settings?tab=email' },
  SETTINGS_BACKUPS: { label: 'Backup & Recovery', route: '/settings?tab=backups' },
  SETTINGS_SECURITY: { label: 'Security & Monitoring', route: '/settings?tab=security' },
  SETTINGS_ANY: { label: 'Settings & Backup', route: '/settings' },
};

const WORKSPACE_FALLBACK_ORDER: Array<{ key: ModuleKey | 'SETTINGS_ANY'; route: string }> = [
  { key: 'DASHBOARD', route: '/dashboard' },
  { key: 'LEADS', route: '/leads' },
  { key: 'CLIENTS', route: '/clients' },
  { key: 'FOLLOWUPS', route: '/followups' },
  { key: 'TASKS', route: '/tasks' },
  { key: 'PROPOSALS', route: '/proposals' },
  { key: 'QUOTATIONS', route: '/quotations' },
  { key: 'INVOICES', route: '/invoices' },
  { key: 'PAYMENTS', route: '/payments' },
  { key: 'PROJECTS', route: '/projects' },
  { key: 'REPORTS', route: '/reports' },
  { key: 'EMPLOYEES', route: '/employees' },
  { key: 'EMPLOYEE_DOCUMENTS', route: '/employee-documents' },
  { key: 'CATALOG', route: '/catalog' },
  { key: 'AUDIT_LOGS', route: '/audit-logs' },
  { key: 'SETTINGS_ANY', route: '/settings' },
];

export const CLIENT_PORTAL_FALLBACK_ORDER: Array<{
  moduleKey: ClientModuleKey;
  actionKey: string;
  route: string;
}> = [
  { moduleKey: 'PORTAL_OVERVIEW', actionKey: 'view', route: '/portal' },
  { moduleKey: 'PORTAL_PROJECTS', actionKey: 'viewOwnProjects', route: '/portal/projects' },
  { moduleKey: 'PORTAL_INVOICES_PAYMENTS', actionKey: 'viewOwnInvoices', route: '/portal/invoices' },
  { moduleKey: 'PORTAL_PROPOSALS', actionKey: 'view', route: '/portal/proposals' },
  { moduleKey: 'PORTAL_QUOTATIONS', actionKey: 'view', route: '/portal/quotations' },
  { moduleKey: 'PORTAL_SUPPORT_TICKETS', actionKey: 'viewOwnTickets', route: '/portal/support' },
  { moduleKey: 'PORTAL_PROFILE', actionKey: 'viewProfile', route: '/portal/profile' },
];

export function getFirstPermittedClientRoute(
  hasClientPermission: (moduleKey: ClientModuleKey, actionKey: string) => boolean
): string | null {
  for (const item of CLIENT_PORTAL_FALLBACK_ORDER) {
    if (hasClientPermission(item.moduleKey, item.actionKey)) {
      return item.route;
    }
  }
  return null;
}

export function getFirstPermittedRoute(
  role: Role | undefined,
  hasPermission: (moduleKey: ModuleKey, action?: PermissionAction) => boolean,
  hasAnySettingsPermission: () => boolean,
  hasClientPermission?: (moduleKey: ClientModuleKey, actionKey: string) => boolean
): string | null {
  if (!role) return null;
  if (role === 'CLIENT') {
    if (!hasClientPermission) return '/portal';
    return getFirstPermittedClientRoute(hasClientPermission);
  }
  if (role === 'SUPER_ADMIN') return '/dashboard';

  for (const item of WORKSPACE_FALLBACK_ORDER) {
    if (item.key === 'SETTINGS_ANY') {
      if (hasAnySettingsPermission()) return item.route;
    } else if (hasPermission(item.key, 'view')) {
      return item.route;
    }
  }
  return null;
}

export function notifyRbacPolicyUpdated(): void {
  const ts = String(Date.now());
  try {
    localStorage.setItem('cs_rbac_version', ts);
  } catch {
    // ignore storage errors
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('cs_rbac_sync');
      ch.postMessage({ type: 'RBAC_UPDATED', ts });
      ch.close();
    }
  } catch {
    // ignore BroadcastChannel errors
  }
  window.dispatchEvent(new CustomEvent('cs:rbac-refresh'));
}
