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

export type ProjectStatus = 'PLANNING' | 'IN_PROGRESS' | 'TESTING' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';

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
  clientId?: string | null;
}

export interface Industry {
  id: string;
  name: string;
  code?: string;
  description?: string;
  _count?: { leads: number };
}

export interface ServiceItem {
  id: string;
  name: string;
  category: string;
  basePrice: number;
}

export interface Lead {
  id: string;
  leadId: string;
  companyName: string;
  contactPerson: string;
  phone: string;
  whatsappNumber?: string | null;
  email?: string | null;
  website?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  industryName?: string | null;
  serviceRequirement?: string | null;
  leadSource: string;
  sourceUrl?: string | null;
  budget: number;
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
  _count?: { followUps: number; proposals: number; quotations: number };
}

export interface Client {
  id: string;
  clientId: string;
  companyName: string;
  contactPerson: string;
  phone: string;
  whatsappNumber?: string | null;
  email: string;
  website?: string | null;
  billingAddress?: string | null;
  city?: string | null;
  state?: string | null;
  country: string;
  gstin?: string | null;
  panNumber?: string | null;
  status: ClientStatus;
  notes?: string | null;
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
  priority: Priority;
  status: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'COMPLETED' | 'CANCELLED';
  startDate?: string;
  dueDate?: string;
  completedAt?: string;
  submittedForReviewAt?: string;
  completionRemarks?: string;
  reviewFeedback?: string;
  attachments?: any;
  assignedToId?: string;
  assignedTo: { id: string; name: string; employeeId?: string; email?: string; role?: Role };
  createdById?: string;
  createdBy?: { id: string; name: string; employeeId?: string; role?: Role };
  leadId?: string;
  lead?: { id: string; leadId?: string; companyName: string; contactPerson?: string; phone?: string };
  clientId?: string;
  client?: { id: string; clientId?: string; companyName: string; contactPerson?: string; phone?: string };
  projectId?: string;
  project?: { id: string; projectId?: string; title: string; status?: string; priority?: Priority };
  activities?: TaskActivity[];
  _count?: { activities: number };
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

export interface ProjectMilestone {
  id: string;
  title: string;
  description?: string;
  dueDate?: string;
  status: string;
  order: number;
}

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  user: { id: string; name: string; employeeId?: string; email?: string; role?: Role };
  role: string;
}

export interface Project {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  clientId?: string;
  client: { id: string; clientId?: string; companyName: string; contactPerson: string; phone?: string };
  managerId?: string;
  manager: { id: string; name: string; employeeId?: string; email?: string };
  progressPercent: number;
  priority?: Priority;
  status: ProjectStatus;
  startDate?: string;
  targetEndDate?: string;
  actualEndDate?: string;
  budget: number;
  spent: number;
  stagingUrl?: string;
  liveUrl?: string;
  internalNotes?: string;
  members?: ProjectMember[];
  milestones?: ProjectMilestone[];
  _count?: { tasks: number; milestones: number; invoices: number; documents: number };
  createdAt: string;
}

export interface AuditLog {
  id: string;
  action: string;
  entity: string;
  entityId?: string;
  user?: { name: string; employeeId?: string; role: Role };
  ipAddress?: string;
  oldValues?: string;
  newValues?: string;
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
