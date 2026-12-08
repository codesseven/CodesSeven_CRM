export type ClientModuleKey =
  | 'PORTAL_OVERVIEW'
  | 'PORTAL_PROPOSALS'
  | 'PORTAL_PROPOSAL_RESPONSE'
  | 'PORTAL_QUOTATIONS'
  | 'PORTAL_QUOTATION_APPROVAL'
  | 'PORTAL_INVOICES_PAYMENTS'
  | 'PORTAL_PAYMENT_SUBMISSION'
  | 'PORTAL_PROJECTS'
  | 'PORTAL_DELIVERABLES'
  | 'PORTAL_SUPPORT_TICKETS'
  | 'PORTAL_PROFILE';

export type ClientPermissionDecision = 'ALLOW' | 'DENY' | 'REQUIRE_ADMIN_APPROVAL';
export type ClientOverrideDecision = 'INHERIT' | ClientPermissionDecision;
export type ClientModuleOverrideState = 'INHERIT' | 'ALLOW' | 'DENY';

export interface ClientActionDefinition {
  key: string;
  label: string;
  description: string;
  defaultValue: ClientPermissionDecision;
  allowedDecisions: ClientPermissionDecision[];
}

export interface ClientPortalModuleDefinition {
  key: ClientModuleKey;
  order: number;
  label: string;
  description: string;
  routePath: string;
  primaryViewAction?: string;
  actions: ClientActionDefinition[];
}

export interface ClientModulePolicyState {
  enabled: boolean;
  permissions: Record<string, ClientPermissionDecision>;
}

export interface ClientModuleOverrideStateObj {
  enabledOverride: ClientModuleOverrideState;
  actionOverrides: Record<string, ClientOverrideDecision>;
}

const BINARY_DECISIONS: ClientPermissionDecision[] = ['ALLOW', 'DENY'];
const APPROVAL_DECISIONS: ClientPermissionDecision[] = ['ALLOW', 'REQUIRE_ADMIN_APPROVAL', 'DENY'];

export const CLIENT_PORTAL_MODULES: ClientPortalModuleDefinition[] = [
  {
    key: 'PORTAL_OVERVIEW',
    order: 1,
    label: 'Portal Overview',
    description: 'Client dashboard summary cards, account snapshot, and portal overview (/portal)',
    routePath: '/portal',
    primaryViewAction: 'view',
    actions: [
      {
        key: 'view',
        label: 'View',
        description: 'View the Client Portal overview dashboard and account summary',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
    ],
  },
  {
    key: 'PORTAL_PROPOSALS',
    order: 2,
    label: 'My Proposals',
    description: 'View sent proposals, download PDFs, and control proposal actions (/portal/proposals)',
    routePath: '/portal/proposals',
    primaryViewAction: 'view',
    actions: [
      {
        key: 'view',
        label: 'View',
        description: 'View own proposals shared by CodesSeven',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'downloadPdf',
        label: 'Download PDF',
        description: 'Generate and download PDF copies of own proposals',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'acceptReject',
        label: 'Accept / Reject',
        description: 'Accept or decline sent proposals',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'delete',
        label: 'Delete',
        description: 'Delete proposal records (restricted by default)',
        defaultValue: 'DENY',
        allowedDecisions: BINARY_DECISIONS,
      },
    ],
  },
  {
    key: 'PORTAL_PROPOSAL_RESPONSE',
    order: 3,
    label: 'Proposal Accept / Reject',
    description: 'Dedicated module control for client proposal acceptance and rejection workflow',
    routePath: '/portal/proposals',
    actions: [
      {
        key: 'acceptReject',
        label: 'Accept / Reject Proposals',
        description: 'Submit formal Accept or Reject decisions on own sent proposals',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
    ],
  },
  {
    key: 'PORTAL_QUOTATIONS',
    order: 4,
    label: 'My Quotations',
    description: 'View own commercial quotations, download PDFs, approve or request revisions (/portal/quotations)',
    routePath: '/portal/quotations',
    primaryViewAction: 'view',
    actions: [
      {
        key: 'view',
        label: 'View',
        description: 'View own quotations and itemized GST breakdowns',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'downloadPdf',
        label: 'Download PDF',
        description: 'Download PDF copies of own quotations',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'approve',
        label: 'Approve',
        description: 'Approve own quotations for billing',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'requestRevision',
        label: 'Request Revision',
        description: 'Request quotation scope or pricing revision',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
    ],
  },
  {
    key: 'PORTAL_QUOTATION_APPROVAL',
    order: 5,
    label: 'Quotation Approval',
    description: 'Dedicated module control for quotation approval and revision requests',
    routePath: '/portal/quotations',
    actions: [
      {
        key: 'approve',
        label: 'Approve Quotation',
        description: 'Confirm acceptance on a sent quotation',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'requestRevision',
        label: 'Request Revision',
        description: 'Submit a revision request with comments',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
    ],
  },
  {
    key: 'PORTAL_INVOICES_PAYMENTS',
    order: 6,
    label: 'Invoices & Payments',
    description: 'Own GST invoices, PDFs, payment receipts, and UTR submission controls (/portal/invoices)',
    routePath: '/portal/invoices',
    primaryViewAction: 'viewOwnInvoices',
    actions: [
      {
        key: 'viewOwnInvoices',
        label: 'View Own Invoices',
        description: 'View own tax invoices and outstanding balances',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'downloadInvoices',
        label: 'Download Invoices',
        description: 'Download authenticated PDF copies of own invoices',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'viewPaymentReceipts',
        label: 'View Payment Receipts',
        description: 'View own payment history and download official receipts',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'submitUtr',
        label: 'Submit UTR / Payment Confirmation',
        description: 'Submit UTR / bank transfer confirmation against own invoices',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'editPaymentRecords',
        label: 'Edit Payment Records',
        description: 'Modify recorded payment entries (restricted by default)',
        defaultValue: 'DENY',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'deletePaymentRecords',
        label: 'Delete Payment Records',
        description: 'Delete payment records (restricted by default)',
        defaultValue: 'DENY',
        allowedDecisions: BINARY_DECISIONS,
      },
    ],
  },
  {
    key: 'PORTAL_PAYMENT_SUBMISSION',
    order: 7,
    label: 'Payment Confirmation / UTR Submission',
    description: 'Dedicated module control for client UTR / payment reference submission',
    routePath: '/portal/invoices',
    actions: [
      {
        key: 'submitUtr',
        label: 'Submit UTR / Payment Confirmation',
        description: 'Submit UTR and payment proof details for finance verification',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
    ],
  },
  {
    key: 'PORTAL_PROJECTS',
    order: 8,
    label: 'Project Progress',
    description: 'Track own project status, milestones, deliverables, and feedback (/portal/projects)',
    routePath: '/portal/projects',
    primaryViewAction: 'viewOwnProjects',
    actions: [
      {
        key: 'viewOwnProjects',
        label: 'View Own Projects',
        description: 'View own active and completed projects',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'viewMilestones',
        label: 'View Milestones',
        description: 'View sprint milestones and delivery schedules',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'downloadDeliverables',
        label: 'Download Approved Deliverables',
        description: 'Download client-visible approved project deliverables',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'submitFeedback',
        label: 'Submit Feedback',
        description: 'Post client feedback notes on project delivery',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'modifyInternalRecords',
        label: 'Modify Internal Project Records',
        description: 'Edit internal project budgets, tasks, or team records (restricted by default)',
        defaultValue: 'DENY',
        allowedDecisions: BINARY_DECISIONS,
      },
    ],
  },
  {
    key: 'PORTAL_DELIVERABLES',
    order: 9,
    label: 'Deliverables Download',
    description: 'Dedicated module control for downloading approved client-visible project deliverables',
    routePath: '/portal/projects',
    actions: [
      {
        key: 'downloadDeliverables',
        label: 'Download Approved Deliverables',
        description: 'Download client-visible project deliverables and release files',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
    ],
  },
  {
    key: 'PORTAL_SUPPORT_TICKETS',
    order: 10,
    label: 'Support Tickets',
    description: 'Create and track own support tickets, post replies, and attach files (/portal/support)',
    routePath: '/portal/support',
    primaryViewAction: 'viewOwnTickets',
    actions: [
      {
        key: 'viewOwnTickets',
        label: 'View Own Tickets',
        description: 'View own support tickets and resolution updates',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'createTickets',
        label: 'Create Tickets',
        description: 'Open new technical or billing support tickets',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'replyTickets',
        label: 'Reply to Tickets',
        description: 'Post follow-up replies on own support tickets',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'uploadAttachments',
        label: 'Upload Attachments',
        description: 'Attach screenshots or documents to tickets and replies',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'deleteTickets',
        label: 'Delete Tickets',
        description: 'Delete support tickets (restricted by default)',
        defaultValue: 'DENY',
        allowedDecisions: BINARY_DECISIONS,
      },
    ],
  },
  {
    key: 'PORTAL_PROFILE',
    order: 11,
    label: 'My Profile',
    description: 'Client profile, permitted contact updates, password change, and GST/legal change requests (/portal/profile)',
    routePath: '/portal/profile',
    primaryViewAction: 'viewProfile',
    actions: [
      {
        key: 'viewProfile',
        label: 'View Profile',
        description: 'View company profile, billing details, and primary contact info',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'editContactDetails',
        label: 'Edit Permitted Contact Details',
        description: 'Update contact person, phone, WhatsApp, designation, and shipping address',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'changePassword',
        label: 'Change Password',
        description: 'Update own Client Portal login password',
        defaultValue: 'ALLOW',
        allowedDecisions: BINARY_DECISIONS,
      },
      {
        key: 'changeLegalGstInfo',
        label: 'Change GST / Legal Company Information',
        description: 'Modify GSTIN, PAN, company legal name, or billing address (requires admin approval by default)',
        defaultValue: 'REQUIRE_ADMIN_APPROVAL',
        allowedDecisions: APPROVAL_DECISIONS,
      },
    ],
  },
];

export const CLIENT_PORTAL_MODULE_MAP = new Map<ClientModuleKey, ClientPortalModuleDefinition>(
  CLIENT_PORTAL_MODULES.map((m) => [m.key, m])
);

export function getDefaultClientPortalPolicies(): Record<ClientModuleKey, ClientModulePolicyState> {
  const out = {} as Record<ClientModuleKey, ClientModulePolicyState>;
  for (const mod of CLIENT_PORTAL_MODULES) {
    const permissions: Record<string, ClientPermissionDecision> = {};
    for (const act of mod.actions) {
      permissions[act.key] = act.defaultValue;
    }
    out[mod.key] = {
      enabled: true,
      permissions,
    };
  }
  return out;
}

export function normalizeClientModulePolicy(
  moduleKey: ClientModuleKey,
  rawEnabled: unknown,
  rawPerms: unknown
): ClientModulePolicyState {
  const def = CLIENT_PORTAL_MODULE_MAP.get(moduleKey);
  const enabled = rawEnabled === undefined ? true : Boolean(rawEnabled);
  const rawMap =
    rawPerms && typeof rawPerms === 'object' && !Array.isArray(rawPerms)
      ? (rawPerms as Record<string, unknown>)
      : {};

  const permissions: Record<string, ClientPermissionDecision> = {};
  for (const act of def?.actions || []) {
    const candidate = rawMap[act.key];
    if (
      typeof candidate === 'string' &&
      act.allowedDecisions.includes(candidate as ClientPermissionDecision)
    ) {
      permissions[act.key] = candidate as ClientPermissionDecision;
    } else {
      permissions[act.key] = act.defaultValue;
    }
  }

  return { enabled, permissions };
}

export function getEmptyClientOverrides(): Record<ClientModuleKey, ClientModuleOverrideStateObj> {
  const out = {} as Record<ClientModuleKey, ClientModuleOverrideStateObj>;
  for (const mod of CLIENT_PORTAL_MODULES) {
    const actionOverrides: Record<string, ClientOverrideDecision> = {};
    for (const act of mod.actions) {
      actionOverrides[act.key] = 'INHERIT';
    }
    out[mod.key] = {
      enabledOverride: 'INHERIT',
      actionOverrides,
    };
  }
  return out;
}

export function normalizeClientOverride(
  moduleKey: ClientModuleKey,
  rawEnabledOverride: unknown,
  rawActionOverrides: unknown
): ClientModuleOverrideStateObj {
  const def = CLIENT_PORTAL_MODULE_MAP.get(moduleKey);
  const enabledOverride: ClientModuleOverrideState =
    rawEnabledOverride === 'ALLOW' || rawEnabledOverride === 'DENY' || rawEnabledOverride === 'INHERIT'
      ? rawEnabledOverride
      : 'INHERIT';

  const rawMap =
    rawActionOverrides && typeof rawActionOverrides === 'object' && !Array.isArray(rawActionOverrides)
      ? (rawActionOverrides as Record<string, unknown>)
      : {};

  const actionOverrides: Record<string, ClientOverrideDecision> = {};
  for (const act of def?.actions || []) {
    const candidate = rawMap[act.key];
    if (candidate === 'INHERIT') {
      actionOverrides[act.key] = 'INHERIT';
    } else if (
      typeof candidate === 'string' &&
      act.allowedDecisions.includes(candidate as ClientPermissionDecision)
    ) {
      actionOverrides[act.key] = candidate as ClientPermissionDecision;
    } else {
      actionOverrides[act.key] = 'INHERIT';
    }
  }

  return { enabledOverride, actionOverrides };
}

export function resolveEffectiveClientModulePolicy(
  moduleKey: ClientModuleKey,
  roleDefault: ClientModulePolicyState,
  override?: ClientModuleOverrideStateObj
): ClientModulePolicyState {
  const def = CLIENT_PORTAL_MODULE_MAP.get(moduleKey);
  const enabled =
    override?.enabledOverride === 'ALLOW'
      ? true
      : override?.enabledOverride === 'DENY'
      ? false
      : Boolean(roleDefault.enabled);

  const permissions: Record<string, ClientPermissionDecision> = {};
  for (const act of def?.actions || []) {
    if (!enabled) {
      permissions[act.key] = 'DENY';
      continue;
    }
    const ovState = override?.actionOverrides?.[act.key] || 'INHERIT';
    if (ovState !== 'INHERIT' && act.allowedDecisions.includes(ovState as ClientPermissionDecision)) {
      permissions[act.key] = ovState as ClientPermissionDecision;
    } else {
      permissions[act.key] = roleDefault.permissions[act.key] || act.defaultValue;
    }
  }

  // If the module's primary view action is explicitly denied, treat module view-dependent actions as denied
  if (enabled && def?.primaryViewAction && permissions[def.primaryViewAction] === 'DENY') {
    for (const act of def.actions) {
      if (act.key !== def.primaryViewAction) {
        permissions[act.key] = 'DENY';
      }
    }
  }

  return { enabled, permissions };
}
