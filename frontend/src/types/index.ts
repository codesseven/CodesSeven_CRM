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
  lead?: { id: string; leadId: string; companyName: string; phone: string };
  clientId?: string | null;
  client?: { id: string; clientId: string; companyName: string; phone: string };
  type: FollowUpType;
  scheduledAt: string;
  completedAt?: string | null;
  status: FollowUpStatus;
  outcome?: string | null;
  remarks?: string | null;
  nextFollowUpDate?: string | null;
  assignedTo: { id: string; name: string };
}

export interface Task {
  id: string;
  taskId: string;
  title: string;
  description?: string;
  priority: Priority;
  status: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'COMPLETED' | 'CANCELLED';
  dueDate?: string;
  assignedTo: { id: string; name: string };
  lead?: { id: string; companyName: string };
  client?: { id: string; companyName: string };
  project?: { id: string; title: string };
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
  amount: number;
}

export interface Quotation {
  id: string;
  quotationId: string;
  version: number;
  title: string;
  leadId?: string;
  lead?: { companyName: string; contactPerson: string };
  clientId?: string;
  client?: { companyName: string; contactPerson: string };
  subtotal: number;
  discountAmount: number;
  taxRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  isInterState: boolean;
  totalAmount: number;
  status: DocumentStatus;
  approvalStatus: ApprovalStatus;
  pdfPath?: string;
  items: QuotationItem[];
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

export interface Invoice {
  id: string;
  invoiceId: string;
  clientId: string;
  client: { id: string; companyName: string; contactPerson: string; email: string; phone: string; gstin?: string };
  projectId?: string;
  project?: { id: string; title: string };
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
  status: InvoiceStatus;
  pdfPath?: string;
  items: InvoiceItem[];
  payments?: any[];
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

export interface Project {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  client: { id: string; companyName: string; contactPerson: string };
  manager: { id: string; name: string };
  progressPercent: number;
  status: ProjectStatus;
  startDate?: string;
  targetEndDate?: string;
  budget: number;
  spent: number;
  stagingUrl?: string;
  liveUrl?: string;
  milestones?: ProjectMilestone[];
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
