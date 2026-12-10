export type Role = 'SUPER_ADMIN' | 'ADMIN' | 'SALES_MANAGER' | 'EMPLOYEE' | 'ACCOUNTS' | 'CLIENT';

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type LeadStatus =
  | 'NEW'
  | 'CONTACTED'
  | 'INTERESTED'
  | 'FOLLOW_UP'
  | 'PROPOSAL_SENT'
  | 'NEGOTIATION'
  | 'WON'
  | 'LOST'
  | 'ON_HOLD';

export type ClientStatus =
  | 'ACTIVE'
  | 'ONBOARDING'
  | 'PROJECT_ONGOING'
  | 'COMPLETED'
  | 'INACTIVE'
  | 'ON_HOLD';

export type FollowUpStatus = 'PENDING' | 'COMPLETED' | 'OVERDUE' | 'CANCELLED' | 'RESCHEDULED';

export type FollowUpType = 'CALL' | 'WHATSAPP' | 'EMAIL' | 'MEETING' | 'REMINDER' | 'SITE_VISIT' | 'DEMO' | 'OTHER';

export type DocumentStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'SENT' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';

export type ApprovalStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'MODIFICATION_REQUESTED';

export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'CANCELLED';

export type ProjectStatus = 'PLANNING' | 'IN_PROGRESS' | 'TESTING' | 'IN_REVIEW' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';

export type HrEmploymentType = 'FULL_TIME' | 'PART_TIME' | 'INTERN' | 'CONTRACT';

export interface EmployeeProfileData {
  id: string;
  userId?: string;
  designation: string;
  department: string;
  joiningDate?: string | null;
  reportingManagerId?: string | null;
  reportingManager?: {
    id: string;
    employeeId?: string | null;
    name: string;
    email?: string;
    role?: Role;
  } | null;
  employmentStatus?: string;
  employmentType?: HrEmploymentType | string;
  personalEmail?: string | null;
  workLocation?: string | null;
  monthlySalary?: number | null;
  ctcAnnual?: number | null;
  internshipDuration?: string | null;
  internshipEndDate?: string | null;
  probationPeriod?: string | null;
  lastWorkingDate?: string | null;
  relievingDate?: string | null;
  bloodGroup?: string | null;
  authorizedSignatory?: string | null;
  signatoryDesignation?: string | null;
  address?: string | null;
  emergencyContact?: string | null;
  notes?: string | null;
  updatedAt?: string;
}

export interface HrDocExtraField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'textarea';
  placeholder?: string;
  defaultValue?: string;
  profileFieldKey?: string;
}

export interface EmployeeDocumentTemplate {
  id: string;
  templateKey: string;
  name: string;
  category: string;
  description?: string | null;
  subjectLine?: string | null;
  bodyTemplate: string;
  termsTemplate?: string | null;
  pageFormat: 'A4' | 'CR80';
  requiresApproval: boolean;
  applicableTypes: string[];
  extraFields: HrDocExtraField[];
  customBranding?: Record<string, unknown> | null;
  isActive: boolean;
  isSystem: boolean;
  displayOrder: number;
  eligible?: boolean;
  missingExtraCount?: number;
  updatedAt?: string;
}

export interface EmployeeGeneratedDocument {
  id: string;
  documentNumber: string;
  employeeUserId: string;
  templateId?: string | null;
  templateKey: string;
  title: string;
  category: string;
  pageFormat: 'A4' | 'CR80';
  status: ApprovalStatus;
  requiresApproval: boolean;
  isIssued: boolean;
  resolvedSubject?: string | null;
  resolvedBody: string;
  resolvedTerms?: string | null;
  placeholders?: Record<string, string>;
  qrDataUrl?: string | null;
  brandSummary?: {
    name: string;
    tagline?: string;
    address: string;
    phone?: string;
    email?: string;
    website?: string;
    authorizedSignatory: string;
    signatoryDesignation: string;
    hasLogo: boolean;
    hasSignature: boolean;
    hasStamp: boolean;
  };
  pdfPath?: string | null;
  approvalComments?: string | null;
  approvedAt?: string | null;
  issuedAt?: string | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  createdAt: string;
  employeeUser?: {
    id: string;
    employeeId?: string | null;
    name: string;
    email?: string;
    phone?: string | null;
    avatarUrl?: string | null;
    employeeProfile?: {
      designation?: string;
      department?: string;
      employmentType?: string;
    } | null;
  };
  generatedBy?: { id: string; name: string; employeeId?: string | null } | null;
  approvedBy?: { id: string; name: string; employeeId?: string | null } | null;
  cancelledBy?: { id: string; name: string; employeeId?: string | null } | null;
}

export interface EmployeeDocumentPreviewData {
  template: EmployeeDocumentTemplate;
  employee: {
    id: string;
    employeeId?: string | null;
    name: string;
    email: string;
    phone?: string | null;
    avatarUrl?: string | null;
    designation: string;
    department: string;
    employmentType: string;
  };
  pageFormat: 'A4' | 'CR80';
  isIssued: boolean;
  resolvedSubject: string;
  resolvedBody: string;
  resolvedTerms: string;
  placeholders: Record<string, string>;
  qrDataUrl?: string | null;
  missingExtraFields: HrDocExtraField[];
  brandSummary: {
    name: string;
    tagline?: string;
    address: string;
    phone?: string;
    email?: string;
    website?: string;
    authorizedSignatory: string;
    signatoryDesignation: string;
    hasLogo: boolean;
    hasSignature: boolean;
    hasStamp: boolean;
  };
}

export interface User {
  id: string;
  employeeId?: string | null;
  name: string;
  email: string;
  role: Role;
  phone?: string | null;
  avatarUrl?: string | null;
  department?: string | null;
  designation?: string | null;
  isActive?: boolean;
  deletedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  employeeProfile?: EmployeeProfileData | null;
  _count?: {
    assignedLeads?: number;
    assignedClients?: number;
    managedProjects?: number;
    assignedTasks?: number;
    taskAssignments?: number;
  };
  clientId?: string | null;
}

export interface Industry {
  id: string;
  name: string;
  code?: string | null;
  description?: string | null;
  isActive?: boolean;
  isSystem?: boolean;
  _count?: { leads: number; services?: number };
}

export interface ServiceItem {
  id: string;
  name: string;
  category: string;
  industryId?: string | null;
  industry?: { id: string; name: string; isActive?: boolean } | null;
  description?: string | null;
  basePrice: number;
  gstPercent?: number;
  deliveryTime?: string | null;
  isActive?: boolean;
  isSystem?: boolean;
  _count?: { leads: number };
}

export interface LeadActivity {
  id: string;
  leadId: string;
  userId: string;
  user?: { id: string; name: string; employeeId?: string; role?: Role };
  type: string;
  field?: string;
  oldValue?: string;
  newValue?: string;
  remarks?: string;
  createdAt: string;
}

export interface Lead {
  id: string;
  leadId: string;
  companyName: string;
  contactPerson: string;
  designation?: string | null;
  phone: string;
  whatsappNumber?: string | null;
  alternatePhone?: string | null;
  email?: string | null;
  website?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  industryName?: string | null;
  serviceRequirement?: string | null;
  leadSource: string;
  leadType?: string;
  sourceUrl?: string | null;
  budget: number;
  decisionMaker?: string | null;
  expectedClosingDate?: string | null;
  priority: Priority;
  status: LeadStatus;
  assignedToId?: string | null;
  assignedTo?: { id: string; name: string; employeeId?: string; email: string };
  nextFollowUpDate?: string | null;
  notes?: string | null;
  isConverted: boolean;
  convertedClientId?: string | null;
  createdAt: string;
  updatedAt: string;
  leadActivities?: LeadActivity[];
  _count?: { followUps: number; proposals: number; quotations: number; leadActivities?: number };
}

export interface Client {
  id: string;
  clientId: string;
  companyName: string;
  clientType?: string;
  industryName?: string | null;
  contactPerson: string;
  designation?: string | null;
  phone: string;
  whatsappNumber?: string | null;
  alternatePhone?: string | null;
  email: string;
  website?: string | null;
  billingAddress?: string | null;
  shippingAddress?: string | null;
  city?: string | null;
  state?: string | null;
  country: string;
  postalCode?: string | null;
  gstin?: string | null;
  panNumber?: string | null;
  paymentTerms?: string | null;
  creditLimit?: number | null;
  preferredPaymentMode?: string | null;
  status: ClientStatus;
  notes?: string | null;
  assignedToId?: string | null;
  assignedTo?: { id: string; name: string; employeeId?: string };
  user?: { id: string; email: string; isActive: boolean } | null;
  createdAt: string;
  _count?: { projects: number; invoices: number; proposals: number; quotations: number };
}

export interface FollowUp {
  id: string;
  followupId: string;
  leadId?: string | null;
  lead?: {
    id: string;
    leadId: string;
    companyName: string;
    phone: string;
    contactPerson?: string;
    email?: string;
  };
  clientId?: string | null;
  client?: {
    id: string;
    clientId: string;
    companyName: string;
    phone: string;
    contactPerson?: string;
    email?: string;
  };
  type: FollowUpType;
  scheduledAt: string;
  completedAt?: string | null;
  status: FollowUpStatus;
  outcome?: string | null;
  remarks?: string | null;
  priority?: 'HIGH' | 'MEDIUM' | 'LOW';
  nextFollowUpDate?: string | null;
  assignedToId?: string | null;
  assignedTo: {
    id: string;
    name: string;
    employeeId?: string;
    email?: string;
  };
}

export interface TaskChecklistItem {
  id: string;
  text: string;
  completed: boolean;
}

export interface TaskAssignment {
  id: string;
  taskId: string;
  userId: string;
  status: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'COMPLETED' | 'CANCELLED';
  progressPercent: number;
  progressNotes?: string | null;
  startedAt?: string | null;
  submittedAt?: string | null;
  completedAt?: string | null;
  user: {
    id: string;
    name: string;
    employeeId?: string;
    email?: string;
    role?: Role;
    employeeProfile?: { designation?: string; department?: string };
  };
}

export interface TaskAttachment {
  id: string;
  taskId: string;
  uploadedById: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  extension: string;
  fileSize: number;
  storagePath: string;
  createdAt: string;
  uploadedBy?: { id: string; name: string; employeeId?: string; role?: Role };
}

export interface TaskActivity {
  id: string;
  taskId: string;
  userId: string;
  user: { id: string; name: string; employeeId?: string; role: Role };
  type: string;
  remarks?: string;
  attachment?: string;
  oldStatus?: string;
  newStatus?: string;
  createdAt: string;
}

export interface Task {
  id: string;
  taskId: string;
  title: string;
  description?: string;
  category?: string;
  priority: Priority;
  status: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'COMPLETED' | 'CANCELLED';
  progressPercent?: number;
  startDate?: string;
  dueDate?: string;
  completedAt?: string;
  submittedForReviewAt?: string;
  completionRemarks?: string;
  reviewFeedback?: string;
  internalRemarks?: string | null;
  checklist?: TaskChecklistItem[] | null;
  attachments?: any;
  assignedToId?: string;
  assignedTo: { id: string; name: string; employeeId?: string; email?: string; role?: Role };
  assignments?: TaskAssignment[];
  taskAttachments?: TaskAttachment[];
  createdById?: string;
  createdBy?: { id: string; name: string; employeeId?: string; role?: Role };
  leadId?: string;
  lead?: { id: string; leadId?: string; companyName: string; contactPerson?: string; phone?: string };
  clientId?: string;
  client?: { id: string; clientId?: string; companyName: string; contactPerson?: string; phone?: string };
  projectId?: string;
  project?: { id: string; projectId?: string; title: string; status?: string; priority?: Priority };
  milestoneId?: string | null;
  milestone?: { id: string; title: string; status?: string; dueDate?: string } | null;
  dependsOnTaskId?: string | null;
  isOverdue?: boolean;
  activities?: TaskActivity[];
  _count?: { activities: number; taskAttachments?: number };
  createdAt?: string;
  updatedAt?: string;
}

export interface Proposal {
  id: string;
  proposalId: string;
  version: number;
  title: string;
  leadId?: string;
  lead?: { companyName: string; contactPerson: string; email?: string; phone?: string };
  clientId?: string;
  client?: { companyName: string; contactPerson: string; email?: string; phone?: string };
  templateId?: string;
  scopeOfWork?: string;
  features?: string;
  deliverables?: string;
  timeline?: string;
  termsAndConditions?: string;
  totalAmount: number;
  validUntil?: string;
  status: DocumentStatus;
  approvalStatus: ApprovalStatus;
  pdfPath?: string;
  approvedBy?: { id: string; name: string };
  createdBy: { id: string; name: string };
  createdAt: string;
}

export interface QuotationItem {
  id?: string;
  title: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
  taxRate?: number;
  amount: number;
}

export interface QuotationRevision {
  id: string;
  quotationId: string;
  version: number;
  title: string;
  subtotal: number;
  discountAmount: number;
  taxRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  additionalCharges: number;
  totalAmount: number;
  isInterState: boolean;
  itemsData: any;
  termsAndConditions?: string;
  notes?: string;
  templateName: string;
  validUntil?: string;
  modifiedById: string;
  modifiedBy?: { id: string; name: string; employeeId?: string };
  revisionRemarks?: string;
  createdAt: string;
}

export interface QuotationAnalyticsData {
  totalQuotations: number;
  totalValue: number;
  approvedCount: number;
  approvedValue: number;
  pendingCount: number;
  pendingValue: number;
  rejectedCount: number;
  rejectedValue: number;
  acceptedCount: number;
  acceptedValue: number;
  conversionRate: number;
  employeePerformance: { id: string; name: string; totalQuotes: number; totalValue: number; acceptedCount: number; acceptedValue: number }[];
  monthlyTrends: { month: string; createdCount: number; createdValue: number; acceptedCount: number; acceptedValue: number }[];
}

export interface Quotation {
  id: string;
  quotationId: string;
  version: number;
  title: string;
  leadId?: string;
  lead?: { id?: string; leadId?: string; companyName: string; contactPerson: string; phone?: string; email?: string; city?: string; gstin?: string };
  clientId?: string;
  client?: { id?: string; clientId?: string; companyName: string; contactPerson: string; phone?: string; email?: string; city?: string; gstin?: string; billingAddress?: string };
  subtotal: number;
  discountAmount: number;
  additionalCharges?: number;
  additionalChargesRemarks?: string;
  taxRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  isInterState: boolean;
  totalAmount: number;
  templateName?: string;
  notes?: string;
  termsAndConditions?: string;
  quotationDate?: string;
  validUntil?: string;
  status: DocumentStatus;
  approvalStatus: ApprovalStatus;
  pdfPath?: string;
  viewedAt?: string;
  convertedInvoiceId?: string;
  createdById?: string;
  createdBy?: { id: string; name: string; employeeId?: string };
  approvedById?: string;
  approvedBy?: { id: string; name: string };
  items: QuotationItem[];
  revisions?: QuotationRevision[];
  approvalLogs?: any[];
  communicationLogs?: any[];
  createdAt: string;
}

export interface InvoiceItem {
  id?: string;
  description: string;
  hsnSac: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface PaymentRecord {
  id: string;
  invoiceId: string;
  amount: number;
  paymentDate: string;
  paymentMode: string;
  transactionId?: string;
  notes?: string;
  createdAt?: string;
}

export type PaymentStatusType =
  | 'PENDING_VERIFICATION'
  | 'CONFIRMED'
  | 'RECONCILED'
  | 'UNMATCHED'
  | 'REJECTED'
  | 'FAILED';

export interface PaymentReceiptItem {
  id: string;
  paymentId: string;
  invoiceId: string;
  clientId: string;
  amount: number;
  paymentDate: string;
  method: string;
  referenceNumber?: string | null;
  utrNumber?: string | null;
  receiptPath?: string | null;
  notes?: string | null;
  status: PaymentStatusType;
  reconciledAt?: string | null;
  reconciliationRemarks?: string | null;
  bankTransactionId?: string | null;
  previousOutstanding?: number;
  remainingBalance?: number;
  invoice?: {
    id: string;
    invoiceId: string;
    invoiceDate: string;
    dueDate: string;
    totalAmount: number;
    paidAmount: number;
    balanceAmount: number;
    status: string;
  };
  client?: {
    id: string;
    clientId: string;
    companyName: string;
    contactPerson: string;
    gstin?: string | null;
    email?: string;
    phone?: string;
    billingAddress?: string | null;
  };
  recordedBy?: { id: string; name: string; employeeId?: string; email?: string };
  confirmedBy?: { id: string; name: string; employeeId?: string; email?: string } | null;
  reconciledBy?: { id: string; name: string; employeeId?: string; email?: string } | null;
  createdAt: string;
}

export interface PaymentSummaryMetrics {
  totalCollected: number;
  totalReceiptsCount: number;
  todayCollection: number;
  todayReceiptsCount: number;
  monthlyCollection: number;
  monthlyReceiptsCount: number;
  pendingReconciliationAmount: number;
  pendingReconciliationCount: number;
  reconciledAmount: number;
  reconciledCount: number;
}

export interface InvoiceAdjustment {
  id: string;
  noteNumber: string;
  noteType: 'CREDIT_NOTE' | 'DEBIT_NOTE';
  invoiceId: string;
  clientId: string;
  amount: number;
  taxRate: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalAmount: number;
  reason: string;
  notes?: string;
  pdfPath?: string;
  createdAt: string;
  createdBy?: { id: string; name: string; employeeId?: string };
}

export interface PaymentReminder {
  id: string;
  reminderId: string;
  invoiceId: string;
  channel: 'EMAIL' | 'WHATSAPP';
  recipient: string;
  reminderType: string;
  status: string;
  message: string;
  sentAt: string;
  createdBy?: { id: string; name: string };
}

export interface RecurringInvoice {
  id: string;
  profileId: string;
  title: string;
  clientId: string;
  client?: { id: string; companyName: string; contactPerson: string; email: string; phone: string; gstin?: string };
  frequency: 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
  startDate: string;
  nextRunDate: string;
  endDate?: string;
  subtotal: number;
  taxRate: number;
  isInterState: boolean;
  totalAmount: number;
  itemsData: any[];
  status: 'ACTIVE' | 'PAUSED' | 'CANCELLED';
  notes?: string;
  terms?: string;
  createdAt: string;
}

export interface BankTransaction {
  id: string;
  transactionId: string;
  transactionDate: string;
  amount: number;
  type: 'CREDIT' | 'DEBIT';
  utrNumber: string;
  bankAccount: string;
  description?: string;
  matchStatus: 'MATCHED' | 'UNMATCHED';
  matchedPaymentId?: string;
  matchedInvoiceId?: string;
  matchedInvoice?: { invoiceId: string; client?: { companyName: string } };
  matchedAt?: string;
  matchedBy?: { id: string; name: string };
}

export interface InvoiceAnalyticsData {
  totalInvoices: number;
  totalValue: number;
  paidAmount: number;
  balanceAmount: number;
  overdueAmount: number;
  monthlyRevenue: number;
  totalGSTCollected: number;
  collectionRate: number;
  statusCounts: Record<string, number>;
  monthlyTrends: { month: string; createdCount: number; createdValue: number; paidValue: number }[];
}

export interface GSTReportData {
  summary: {
    totalInvoices: number;
    totalTaxableValue: number;
    totalCGST: number;
    totalSGST: number;
    totalIGST: number;
    totalGST: number;
    totalInvoiceValue: number;
  };
  b2bInvoices: any[];
  creditDebitNotes: any[];
  hsnSummary: any[];
  monthlyBreakdown: any[];
}

export interface Invoice {
  id: string;
  invoiceId: string;
  clientId: string;
  client: { id: string; clientId?: string; companyName: string; contactPerson: string; email: string; phone: string; gstin?: string; billingAddress?: string; city?: string; state?: string };
  projectId?: string;
  project?: { id: string; projectId?: string; title: string };
  invoiceDate: string;
  dueDate: string;
  subtotal: number;
  discount: number;
  taxRate: number;
  cgst: number;
  sgst: number;
  igst: number;
  isInterState: boolean;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  templateName?: string;
  recurringInvoiceId?: string;
  status: InvoiceStatus;
  pdfPath?: string;
  items: InvoiceItem[];
  payments?: PaymentRecord[];
  adjustments?: InvoiceAdjustment[];
  reminders?: PaymentReminder[];
  communicationLogs?: any[];
  createdAt: string;
}

export interface ProjectMilestoneAssignee {
  id: string;
  milestoneId: string;
  userId: string;
  user: { id: string; name: string; employeeId?: string };
}

export interface ProjectMilestone {
  id: string;
  projectId?: string;
  title: string;
  description?: string;
  startDate?: string;
  dueDate?: string;
  completedAt?: string;
  status: string;
  progressPercent?: number;
  remarks?: string;
  dependsOnMilestoneId?: string | null;
  order: number;
  isOverdue?: boolean;
  assignees?: ProjectMilestoneAssignee[];
  tasks?: Array<{ id: string; taskId: string; title: string; status: string; progressPercent: number }>;
}

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  user: { id: string; name: string; employeeId?: string; email?: string; role?: Role };
  role: string;
  responsibility?: string | null;
}

export interface ProjectExpense {
  id: string;
  projectId: string;
  title: string;
  category: string;
  amount: number;
  expenseDate: string;
  notes?: string | null;
  recordedById: string;
  recordedBy?: { id: string; name: string; employeeId?: string };
  createdAt: string;
}

export interface ProjectDocument {
  id: string;
  title: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  mimeType: string;
  category: string;
  isClientVisible: boolean;
  projectId?: string;
  uploadedById: string;
  uploadedBy?: { id: string; name: string; employeeId?: string; role?: Role };
  createdAt: string;
}

export interface ProjectActivityItem {
  id: string;
  activityId: string;
  type: string;
  summary: string;
  details?: string | null;
  userId: string;
  user?: { id: string; name: string; employeeId?: string; role?: Role };
  createdAt: string;
}

export interface ProjectBudgetSummary {
  estimatedBudget: number;
  actualExpenses: number;
  totalInvoiced: number;
  paymentsReceived: number;
  outstandingAmount: number;
  remainingBudget: number;
  budgetUtilizationPercent: number;
}

export interface ProjectEmployeePerformance {
  userId: string;
  name: string;
  employeeId?: string;
  email?: string;
  projectRole: string;
  responsibility?: string | null;
  assignedTasks: number;
  completedTasks: number;
  pendingTasks: number;
  overdueTasks: number;
  activeProjectsCount: number;
  completionRate: number;
}

export interface Project {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  clientId?: string;
  client: {
    id: string;
    clientId?: string;
    companyName: string;
    contactPerson: string;
    email?: string;
    phone?: string;
    gstin?: string;
    billingAddress?: string;
    city?: string;
    state?: string;
  };
  managerId?: string;
  manager: { id: string; name: string; employeeId?: string; email?: string; role?: Role };
  progressPercent: number;
  priority?: Priority;
  status: ProjectStatus;
  startDate?: string;
  targetEndDate?: string;
  actualEndDate?: string;
  budget: number;
  spent: number;
  isOverdue?: boolean;
  canManage?: boolean;
  repositoryUrl?: string;
  stagingUrl?: string;
  liveUrl?: string;
  internalNotes?: string;
  members?: ProjectMember[];
  milestones?: ProjectMilestone[];
  tasks?: Task[];
  documents?: ProjectDocument[];
  invoices?: Invoice[];
  expenses?: ProjectExpense[];
  activities?: ProjectActivityItem[];
  budgetSummary?: ProjectBudgetSummary;
  employeePerformance?: ProjectEmployeePerformance[];
  metrics?: {
    overallProgress: number;
    milestonesTotal: number;
    milestonesCompleted: number;
    milestonesOverdue: number;
    tasksTotal: number;
    tasksCompleted: number;
    tasksPending: number;
    tasksOverdue: number;
    estimatedBudget: number;
    actualExpenses: number;
    paymentsReceived: number;
    outstandingAmount: number;
    remainingBudget: number;
    budgetUtilizationPercent: number;
  };
  permissions?: {
    isAdmin: boolean;
    isProjectManager: boolean;
    canManageProject: boolean;
    canManageTeam: boolean;
    canChangeManager: boolean;
    canManageBudget: boolean;
    canUploadDocuments: boolean;
  };
  _count?: { tasks: number; milestones: number; invoices: number; documents: number };
  createdAt: string;
}

export interface AuditLog {
  id: string;
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  user?: { id?: string; name: string; employeeId?: string; email?: string; role: Role };
  ipAddress?: string | null;
  userAgent?: string | null;
  deviceInfo?: {
    browser: string;
    os: string;
    device: string;
    summary: string;
  };
  oldValues?: string | null;
  newValues?: string | null;
  createdAt: string;
}

export interface CommunicationLog {
  id: string;
  channel: 'EMAIL' | 'WHATSAPP';
  recipient: string;
  subject?: string;
  templateName?: string;
  status: 'PENDING' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
  errorReason?: string;
  sentAt?: string;
  createdAt: string;
}

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'export' | 'manage';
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
  group: string;
  groupLabel: string;
  label: string;
  description: string;
  routePath: string;
  applicableActions: PermissionAction[];
  isLocked?: boolean;
}

export interface EmployeeRbacSummary {
  totalModules: number;
  grantedModules: number;
  restrictedModules: number;
  customizedModulesCount: number;
  customizedActionsCount: number;
  enabledModuleKeys: ModuleKey[];
  disabledModuleKeys: ModuleKey[];
}

export interface EmployeeRbacListItem {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  department: string | null;
  designation: string | null;
  employeeCode: string | null;
  isImmutable: boolean;
  summary: EmployeeRbacSummary;
}

export interface EmployeeAccessProfile {
  employee: {
    id: string;
    name: string;
    email: string;
    role: Role;
    isActive: boolean;
    department: string | null;
    designation: string | null;
    employeeCode: string | null;
    isImmutable: boolean;
  };
  roleDefaults: Record<ModuleKey, PermissionFlags>;
  overrides: Record<ModuleKey, ActionOverrideFlags>;
  effective: Record<ModuleKey, PermissionFlags>;
  summary: EmployeeRbacSummary;
}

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
  primaryViewAction: string;
  actions: ClientActionDefinition[];
}

export interface ClientModulePolicyState {
  enabled: boolean;
  permissions: Record<string, ClientPermissionDecision>;
}

export type ClientPolicyMatrix = Record<ClientModuleKey, ClientModulePolicyState>;

export interface ClientModuleOverrideStateObj {
  enabledOverride: ClientModuleOverrideState;
  actionOverrides: Record<string, ClientOverrideDecision>;
}

export interface ClientRbacSummary {
  totalModules: number;
  enabledModules: number;
  disabledModules: number;
  customizedModulesCount: number;
  customizedActionsCount: number;
}

export interface ClientRbacListItem {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  clientProfile: {
    id: string;
    clientId: string;
    companyName: string;
    contactPerson: string;
    status: string;
    city?: string | null;
  } | null;
  summary: ClientRbacSummary;
}

export interface ClientAccessProfile {
  clientUser: {
    id: string;
    name: string;
    email: string;
    role: Role;
    isActive: boolean;
    clientProfile: {
      id: string;
      clientId: string;
      companyName: string;
      contactPerson: string;
      status: string;
      city?: string | null;
    } | null;
  };
  roleDefaults: ClientPolicyMatrix;
  overrides: Record<ClientModuleKey, ClientModuleOverrideStateObj>;
  effective: ClientPolicyMatrix;
  summary: ClientRbacSummary;
}
