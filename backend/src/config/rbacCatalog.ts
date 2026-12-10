import { Role } from '@prisma/client';

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'export' | 'manage';
export const ALL_PERMISSION_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'delete',
  'export',
  'manage',
];
export type OverrideState = 'INHERIT' | 'ALLOW' | 'DENY';

export type ModuleKey =
  | 'DASHBOARD'
  | 'LEADS'
  | 'CLIENTS'
  | 'FOLLOWUPS'
  | 'TASKS'
  | 'PROPOSALS'
  | 'QUOTATIONS'
  | 'INVOICES'
  | 'PAYMENTS'
  | 'PROJECTS'
  | 'REPORTS'
  | 'COMMUNICATIONS'
  | 'EMPLOYEES'
  | 'EMPLOYEE_DOCUMENTS'
  | 'ROLE_ACCESS_POLICY'
  | 'CATALOG'
  | 'AUDIT_LOGS'
  | 'EXCEL_MIGRATION'
  | 'SETTINGS_BRANDING'
  | 'SETTINGS_GST_BANKING'
  | 'SETTINGS_WHATSAPP'
  | 'SETTINGS_EMAIL'
  | 'SETTINGS_BACKUPS'
  | 'SETTINGS_SECURITY';

export interface PermissionFlags {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  export: boolean;
  manage: boolean;
}

export interface ActionOverrideFlags {
  view: OverrideState;
  create: OverrideState;
  edit: OverrideState;
  delete: OverrideState;
  export: OverrideState;
  manage: OverrideState;
}

export interface RbacModuleDefinition {
  key: ModuleKey;
  group:
    | 'CORE_WORKSPACE'
    | 'DOCUMENTS_DEALS'
    | 'FINANCE_PROJECTS'
    | 'ANALYTICS_REPORTS'
    | 'MANAGEMENT'
    | 'SYSTEM_CONFIGURATION_BACKUP';
  groupLabel: string;
  label: string;
  description: string;
  routePath: string;
  applicableActions: PermissionAction[];
  actionLabels?: Partial<Record<PermissionAction, string>>;
  isLocked?: boolean;
}

export const STAFF_MATRIX_ROLES: Role[] = [
  Role.SUPER_ADMIN,
  Role.ADMIN,
  Role.SALES_MANAGER,
  Role.EMPLOYEE,
  Role.ACCOUNTS,
];

export const EDITABLE_MATRIX_ROLES: Role[] = [
  Role.ADMIN,
  Role.SALES_MANAGER,
  Role.EMPLOYEE,
  Role.ACCOUNTS,
];

export const ROLE_DISPLAY_INFO: Record<Role, { label: string; badge: string; description: string; locked?: boolean }> = {
  SUPER_ADMIN: {
    label: 'Super Admin',
    badge: 'Unrestricted',
    description: 'Full unrestricted access across all CRM modules, RBAC policies, and system configuration.',
    locked: true,
  },
  ADMIN: {
    label: 'Admin',
    badge: 'Operations',
    description: 'Operational leadership over staff, CRM modules, and authorized system settings.',
  },
  SALES_MANAGER: {
    label: 'Sales Manager',
    badge: 'Pipeline & Deals',
    description: 'Manages sales pipeline, lead assignments, proposal/quotation approvals, and team tracking.',
  },
  EMPLOYEE: {
    label: 'Employee',
    badge: 'Assigned Scope',
    description: 'Works on assigned leads, follow-ups, tasks, projects, and client deals.',
  },
  ACCOUNTS: {
    label: 'Accounts',
    badge: 'Finance & GST',
    description: 'Manages tax invoices, GST reports, payment recording, receipts, and bank reconciliation.',
  },
  CLIENT: {
    label: 'Client',
    badge: 'Portal Only',
    description: 'External client portal account (isolated from internal staff RBAC matrix).',
    locked: true,
  },
};

export const RBAC_MODULES: RbacModuleDefinition[] = [
  // Core Workspace
  {
    key: 'DASHBOARD',
    group: 'CORE_WORKSPACE',
    groupLabel: 'Core Workspace',
    label: 'Dashboard',
    description: 'Workspace KPIs, analytics summary, report export, and dashboard config (/dashboard)',
    routePath: '/dashboard',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'LEADS',
    group: 'CORE_WORKSPACE',
    groupLabel: 'Core Workspace',
    label: 'Lead Management',
    description: 'Lead directory, activity timeline, conversion, and Excel migration (/leads)',
    routePath: '/leads',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'CLIENTS',
    group: 'CORE_WORKSPACE',
    groupLabel: 'Core Workspace',
    label: 'Client Accounts',
    description: 'Client accounts directory, billing profiles, and portal access management (/clients)',
    routePath: '/clients',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'FOLLOWUPS',
    group: 'CORE_WORKSPACE',
    groupLabel: 'Core Workspace',
    label: 'Follow-ups & Alerts',
    description: 'Follow-up scheduling, calendar, reminders, and activity logs (/followups)',
    routePath: '/followups',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'TASKS',
    group: 'CORE_WORKSPACE',
    groupLabel: 'Core Workspace',
    label: 'Tasks & Activities',
    description: 'Task board, multi-assignee progress, attachments, and admin review (/tasks)',
    routePath: '/tasks',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },

  // Documents & Deals
  {
    key: 'PROPOSALS',
    group: 'DOCUMENTS_DEALS',
    groupLabel: 'Documents & Deals',
    label: 'Proposal Generator',
    description: 'Technical proposals, PDF generation, approvals, and client dispatch (/proposals)',
    routePath: '/proposals',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'QUOTATIONS',
    group: 'DOCUMENTS_DEALS',
    groupLabel: 'Documents & Deals',
    label: 'Quotation Engine',
    description: 'Quotations, revisions, approvals, PDFs, and invoice conversion (/quotations)',
    routePath: '/quotations',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },

  // Finance & Projects
  {
    key: 'INVOICES',
    group: 'FINANCE_PROJECTS',
    groupLabel: 'Finance & Projects',
    label: 'Tax Invoices (GST)',
    description: 'GST invoices, recurring profiles, credit/debit notes, and GST reports (/invoices)',
    routePath: '/invoices',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'PAYMENTS',
    group: 'FINANCE_PROJECTS',
    groupLabel: 'Finance & Projects',
    label: 'Payments & Balance',
    description: 'Payment recording, official receipts, and bank reconciliation (/payments)',
    routePath: '/payments',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'PROJECTS',
    group: 'FINANCE_PROJECTS',
    groupLabel: 'Finance & Projects',
    label: 'Project Deliveries',
    description: 'Project workspace, milestones, team, expenses, docs, and delivery reports (/projects)',
    routePath: '/projects',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },

  // Analytics & Reports
  {
    key: 'REPORTS',
    group: 'ANALYTICS_REPORTS',
    groupLabel: 'Analytics & Reports',
    label: 'Reports & Analytics',
    description: 'Master executive reports and CSV, Excel, and PDF exports (/reports)',
    routePath: '/reports',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },

  // Management
  {
    key: 'EMPLOYEES',
    group: 'MANAGEMENT',
    groupLabel: 'Management',
    label: 'Employees & Directory',
    description: 'Staff accounts, profiles, status control, and password resets (/employees)',
    routePath: '/employees',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'EMPLOYEE_DOCUMENTS',
    group: 'MANAGEMENT',
    groupLabel: 'Management',
    label: 'Employee Documents & HR Center',
    description: 'Smart auto templates, one-click HR letters/ID cards, approvals, and bulk ZIP exports (/employee-documents)',
    routePath: '/employee-documents',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'ROLE_ACCESS_POLICY',
    group: 'MANAGEMENT',
    groupLabel: 'Management',
    label: 'Role Access Policy',
    description: 'Super Admin governance center for role & employee permissions (/role-access-policy)',
    routePath: '/role-access-policy',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
    isLocked: true,
  },
  {
    key: 'CATALOG',
    group: 'MANAGEMENT',
    groupLabel: 'Management',
    label: 'Industries & Services',
    description: 'Industries master, service catalog pricing, templates, and dropdowns (/catalog)',
    routePath: '/catalog',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'AUDIT_LOGS',
    group: 'MANAGEMENT',
    groupLabel: 'Management',
    label: 'System Audit Logs',
    description: 'Immutable security & activity audit logs and employee timelines (/audit-logs)',
    routePath: '/audit-logs',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'COMMUNICATIONS',
    group: 'MANAGEMENT',
    groupLabel: 'Management',
    label: 'Communication Logs',
    description: 'WhatsApp & Email dispatch delivery logs (/communication-logs)',
    routePath: '/communication-logs',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'EXCEL_MIGRATION',
    group: 'MANAGEMENT',
    groupLabel: 'Management',
    label: 'Excel Data Migration',
    description: 'Bulk Excel preview & import into leads, clients, and CRM records',
    routePath: '/excel-migration',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },

  // SYSTEM CONFIGURATION & BACKUP CENTER (6 Integrated Settings Sections)
  {
    key: 'SETTINGS_BRANDING',
    group: 'SYSTEM_CONFIGURATION_BACKUP',
    groupLabel: 'SYSTEM CONFIGURATION & BACKUP CENTER',
    label: 'Identity & Branding',
    description: 'Company profile, logo upload, digital signature, company stamp, and letterhead',
    routePath: '/settings?tab=branding',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'SETTINGS_GST_BANKING',
    group: 'SYSTEM_CONFIGURATION_BACKUP',
    groupLabel: 'SYSTEM CONFIGURATION & BACKUP CENTER',
    label: 'GST & Banking',
    description: 'GSTIN, PAN, CGST/SGST/IGST rates, and bank settlement details',
    routePath: '/settings?tab=gst',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'SETTINGS_WHATSAPP',
    group: 'SYSTEM_CONFIGURATION_BACKUP',
    groupLabel: 'SYSTEM CONFIGURATION & BACKUP CENTER',
    label: 'WhatsApp Cloud API',
    description: 'Meta Phone Number ID, WABA ID, encrypted access/verify tokens, and test connection',
    routePath: '/settings?tab=whatsapp',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'SETTINGS_EMAIL',
    group: 'SYSTEM_CONFIGURATION_BACKUP',
    groupLabel: 'SYSTEM CONFIGURATION & BACKUP CENTER',
    label: 'Email & Templates',
    description: 'SMTP credentials, test email delivery, notification toggles, and invoice email templates',
    routePath: '/settings?tab=email',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'SETTINGS_BACKUPS',
    group: 'SYSTEM_CONFIGURATION_BACKUP',
    groupLabel: 'SYSTEM CONFIGURATION & BACKUP CENTER',
    label: 'Backup & Recovery',
    description: 'Create snapshots, verify SHA-256 integrity, download, restore, delete, and schedules',
    routePath: '/settings?tab=backups',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
  {
    key: 'SETTINGS_SECURITY',
    group: 'SYSTEM_CONFIGURATION_BACKUP',
    groupLabel: 'SYSTEM CONFIGURATION & BACKUP CENTER',
    label: 'Security & Monitoring',
    description: 'Active sessions, 2FA setup/policy, API/DB health, failed logins, and config logs',
    routePath: '/settings?tab=security',
    applicableActions: [...ALL_PERMISSION_ACTIONS],
  },
];

export const SETTINGS_MODULE_KEYS: ModuleKey[] = [
  'SETTINGS_BRANDING',
  'SETTINGS_GST_BANKING',
  'SETTINGS_WHATSAPP',
  'SETTINGS_EMAIL',
  'SETTINGS_BACKUPS',
  'SETTINGS_SECURITY',
];

export const RBAC_MODULE_MAP = new Map<ModuleKey, RbacModuleDefinition>(
  RBAC_MODULES.map((m) => [m.key, m])
);

export const ALL_TRUE: PermissionFlags = {
  view: true,
  create: true,
  edit: true,
  delete: true,
  export: true,
  manage: true,
};

export const ALL_FALSE: PermissionFlags = {
  view: false,
  create: false,
  edit: false,
  delete: false,
  export: false,
  manage: false,
};

function flags(
  partial: Partial<PermissionFlags>
): PermissionFlags {
  return { ...ALL_FALSE, ...partial };
}

/**
 * Sensible default permissions per role aligned with existing CRM responsibilities.
 * Super Admin can customize any non-SUPER_ADMIN role in Role Access Policy Control Center.
 */
export function getDefaultPermissionsForRole(role: Role): Record<ModuleKey, PermissionFlags> {
  if (role === Role.SUPER_ADMIN) {
    const out = {} as Record<ModuleKey, PermissionFlags>;
    for (const m of RBAC_MODULES) {
      out[m.key] = { ...ALL_TRUE };
    }
    return out;
  }

  if (role === Role.ADMIN) {
    return {
      DASHBOARD: flags({ view: true, export: true, manage: false }),
      LEADS: flags({ view: true, create: true, edit: true, delete: true, export: true }),
      CLIENTS: flags({ view: true, create: true, edit: true, delete: true, export: true, manage: false }),
      FOLLOWUPS: flags({ view: true, create: true, edit: true, delete: true, export: true }),
      TASKS: flags({ view: true, create: true, edit: true, delete: true, manage: true }),
      PROPOSALS: flags({ view: true, create: true, edit: true, export: true, manage: true }),
      QUOTATIONS: flags({ view: true, create: true, edit: true, delete: true, export: true, manage: true }),
      INVOICES: flags({ view: true, create: true, edit: true, delete: true, export: true, manage: true }),
      PAYMENTS: flags({ view: true, create: true, export: true, manage: true }),
      PROJECTS: flags({ view: true, create: true, edit: true, delete: true, export: true, manage: true }),
      REPORTS: flags({ view: true, export: true }),
      COMMUNICATIONS: flags({ view: true, export: true }),
      EMPLOYEES: flags({ view: true, create: true, edit: true, delete: true, manage: true }),
      EMPLOYEE_DOCUMENTS: flags({ view: true, create: true, edit: true, delete: true, export: true, manage: true }),
      ROLE_ACCESS_POLICY: flags({}),
      CATALOG: flags({ view: true, create: true, edit: true, delete: true, manage: true }),
      AUDIT_LOGS: flags({ view: true, export: true }),
      EXCEL_MIGRATION: flags({ view: true, create: true, manage: true }),
      SETTINGS_BRANDING: flags({ view: true, edit: true, delete: true, manage: true }),
      SETTINGS_GST_BANKING: flags({ view: true, edit: true, manage: true }),
      SETTINGS_WHATSAPP: flags({}),
      SETTINGS_EMAIL: flags({}),
      SETTINGS_BACKUPS: flags({}),
      SETTINGS_SECURITY: flags({}),
    };
  }

  if (role === Role.SALES_MANAGER) {
    return {
      DASHBOARD: flags({ view: true, export: true, manage: false }),
      LEADS: flags({ view: true, create: true, edit: true, delete: false, export: true }),
      CLIENTS: flags({ view: true, create: true, edit: true, delete: false, export: true }),
      FOLLOWUPS: flags({ view: true, create: true, edit: true, delete: true, export: true }),
      TASKS: flags({ view: true, create: true, edit: true, delete: false, manage: false }),
      PROPOSALS: flags({ view: true, create: true, edit: true, export: true, manage: true }),
      QUOTATIONS: flags({ view: true, create: true, edit: true, delete: false, export: true, manage: true }),
      INVOICES: flags({ view: true, export: true }),
      PAYMENTS: flags({ view: true, export: true }),
      PROJECTS: flags({ view: true, edit: true, export: true, manage: true }),
      REPORTS: flags({ view: true, export: true }),
      COMMUNICATIONS: flags({ view: true }),
      EMPLOYEES: flags({ view: true }),
      EMPLOYEE_DOCUMENTS: flags({}),
      ROLE_ACCESS_POLICY: flags({}),
      CATALOG: flags({ view: true }),
      AUDIT_LOGS: flags({}),
      EXCEL_MIGRATION: flags({}),
      SETTINGS_BRANDING: flags({}),
      SETTINGS_GST_BANKING: flags({}),
      SETTINGS_WHATSAPP: flags({}),
      SETTINGS_EMAIL: flags({}),
      SETTINGS_BACKUPS: flags({}),
      SETTINGS_SECURITY: flags({}),
    };
  }

  if (role === Role.EMPLOYEE) {
    return {
      DASHBOARD: flags({ view: true }),
      LEADS: flags({ view: true, create: true, edit: true }),
      CLIENTS: flags({ view: true, create: true, edit: true }),
      FOLLOWUPS: flags({ view: true, create: true, edit: true }),
      TASKS: flags({ view: true, create: true, edit: true }),
      PROPOSALS: flags({ view: true, create: true, edit: true, export: true }),
      QUOTATIONS: flags({ view: true, create: true, edit: true, export: true }),
      INVOICES: flags({ view: true }),
      PAYMENTS: flags({ view: true }),
      PROJECTS: flags({ view: true, edit: true, export: true }),
      REPORTS: flags({ view: true }),
      COMMUNICATIONS: flags({}),
      EMPLOYEES: flags({}),
      EMPLOYEE_DOCUMENTS: flags({}),
      ROLE_ACCESS_POLICY: flags({}),
      CATALOG: flags({ view: true }),
      AUDIT_LOGS: flags({}),
      EXCEL_MIGRATION: flags({}),
      SETTINGS_BRANDING: flags({}),
      SETTINGS_GST_BANKING: flags({}),
      SETTINGS_WHATSAPP: flags({}),
      SETTINGS_EMAIL: flags({}),
      SETTINGS_BACKUPS: flags({}),
      SETTINGS_SECURITY: flags({}),
    };
  }

  if (role === Role.ACCOUNTS) {
    return {
      DASHBOARD: flags({ view: true, export: true, manage: false }),
      LEADS: flags({ view: true }),
      CLIENTS: flags({ view: true, export: true }),
      FOLLOWUPS: flags({ view: true }),
      TASKS: flags({ view: true, edit: true }),
      PROPOSALS: flags({ view: true }),
      QUOTATIONS: flags({ view: true, export: true }),
      INVOICES: flags({ view: true, create: true, edit: true, export: true, manage: true }),
      PAYMENTS: flags({ view: true, create: true, export: true, manage: true }),
      PROJECTS: flags({ view: true, export: true }),
      REPORTS: flags({ view: true, export: true }),
      COMMUNICATIONS: flags({}),
      EMPLOYEES: flags({}),
      EMPLOYEE_DOCUMENTS: flags({ view: true, export: true }),
      ROLE_ACCESS_POLICY: flags({}),
      CATALOG: flags({ view: true }),
      AUDIT_LOGS: flags({}),
      EXCEL_MIGRATION: flags({}),
      SETTINGS_BRANDING: flags({}),
      SETTINGS_GST_BANKING: flags({}),
      SETTINGS_WHATSAPP: flags({}),
      SETTINGS_EMAIL: flags({}),
      SETTINGS_BACKUPS: flags({}),
      SETTINGS_SECURITY: flags({}),
    };
  }

  // CLIENT — isolated from internal staff RBAC matrix
  const clientOut = {} as Record<ModuleKey, PermissionFlags>;
  for (const m of RBAC_MODULES) {
    clientOut[m.key] = { ...ALL_FALSE };
  }
  return clientOut;
}

/**
 * Clamp permissions so only actions supported by a module can be true,
 * and non-viewable modules cannot hold write/manage actions.
 */
export function normalizeModulePermissions(
  moduleKey: ModuleKey,
  raw: Partial<PermissionFlags>,
  role?: Role
): PermissionFlags {
  const def = RBAC_MODULE_MAP.get(moduleKey);
  if (def?.isLocked && role && role !== Role.SUPER_ADMIN) {
    return { ...ALL_FALSE };
  }
  const allowed = new Set<PermissionAction>(def?.applicableActions || ['view']);

  const view = allowed.has('view') ? Boolean(raw.view) : false;
  if (!view) {
    return { ...ALL_FALSE };
  }

  return {
    view: true,
    create: allowed.has('create') ? Boolean(raw.create) : false,
    edit: allowed.has('edit') ? Boolean(raw.edit) : false,
    delete: allowed.has('delete') ? Boolean(raw.delete) : false,
    export: allowed.has('export') ? Boolean(raw.export) : false,
    manage: allowed.has('manage') ? Boolean(raw.manage) : false,
  };
}

export const ALL_INHERIT: ActionOverrideFlags = {
  view: 'INHERIT',
  create: 'INHERIT',
  edit: 'INHERIT',
  delete: 'INHERIT',
  export: 'INHERIT',
  manage: 'INHERIT',
};

const VALID_OVERRIDE_STATES = new Set<OverrideState>(['INHERIT', 'ALLOW', 'DENY']);

function clampOverrideState(val: unknown): OverrideState {
  return typeof val === 'string' && VALID_OVERRIDE_STATES.has(val as OverrideState)
    ? (val as OverrideState)
    : 'INHERIT';
}

export function normalizeOverrideFlags(
  moduleKey: ModuleKey,
  raw: Partial<ActionOverrideFlags>,
  targetRole?: Role
): ActionOverrideFlags {
  const def = RBAC_MODULE_MAP.get(moduleKey);
  if (def?.isLocked && targetRole !== Role.SUPER_ADMIN) {
    return { ...ALL_INHERIT };
  }
  const allowed = new Set<PermissionAction>(def?.applicableActions || ['view']);

  return {
    view: allowed.has('view') ? clampOverrideState(raw.view) : 'INHERIT',
    create: allowed.has('create') ? clampOverrideState(raw.create) : 'INHERIT',
    edit: allowed.has('edit') ? clampOverrideState(raw.edit) : 'INHERIT',
    delete: allowed.has('delete') ? clampOverrideState(raw.delete) : 'INHERIT',
    export: allowed.has('export') ? clampOverrideState(raw.export) : 'INHERIT',
    manage: allowed.has('manage') ? clampOverrideState(raw.manage) : 'INHERIT',
  };
}

export function resolveEffectiveModulePermissions(
  moduleKey: ModuleKey,
  roleDefault: PermissionFlags,
  override?: Partial<ActionOverrideFlags>,
  targetRole?: Role
): PermissionFlags {
  const def = RBAC_MODULE_MAP.get(moduleKey);
  if (def?.isLocked && targetRole && targetRole !== Role.SUPER_ADMIN) {
    return { ...ALL_FALSE };
  }
  const allowed = new Set<PermissionAction>(def?.applicableActions || ['view']);
  const ov = override || ALL_INHERIT;

  const resolveAction = (action: PermissionAction): boolean => {
    if (!allowed.has(action)) return false;
    const state = ov[action] || 'INHERIT';
    if (state === 'ALLOW') return true;
    if (state === 'DENY') return false;
    return Boolean(roleDefault[action]);
  };

  const view = resolveAction('view');
  if (!view) {
    return { ...ALL_FALSE };
  }

  return {
    view: true,
    create: resolveAction('create'),
    edit: resolveAction('edit'),
    delete: resolveAction('delete'),
    export: resolveAction('export'),
    manage: resolveAction('manage'),
  };
}
