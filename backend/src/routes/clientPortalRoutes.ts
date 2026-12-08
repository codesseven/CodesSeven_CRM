import { Router } from 'express';
import { Role } from '@prisma/client';
import { ClientPortalController } from '../controllers/clientPortalController';
import { InvoiceController } from '../controllers/invoiceController';
import { authenticate } from '../middleware/authMiddleware';
import { requireClientPermission, requireRoles } from '../middleware/rbacMiddleware';
import { ticketFilesUploadMiddleware } from '../middleware/ticketUploadMiddleware';

const router = Router();

// Strict Client Portal authentication
router.use(authenticate);
router.use(requireRoles(Role.CLIENT, Role.SUPER_ADMIN));

// 1. Portal Overview
router.get(
  '/dashboard',
  requireClientPermission({ moduleKey: 'PORTAL_OVERVIEW', action: 'view' }),
  ClientPortalController.getPortalDashboard
);

// 2 & 3. My Proposals & Proposal Accept / Reject
router.get(
  '/proposals',
  requireClientPermission({ moduleKey: 'PORTAL_PROPOSALS', action: 'view' }),
  ClientPortalController.listProposals
);
router.get(
  '/proposals/:id',
  requireClientPermission({ moduleKey: 'PORTAL_PROPOSALS', action: 'view' }),
  ClientPortalController.getProposalById
);
router.get(
  '/proposals/:id/pdf',
  requireClientPermission([
    { moduleKey: 'PORTAL_PROPOSALS', action: 'view' },
    { moduleKey: 'PORTAL_PROPOSALS', action: 'downloadPdf' },
  ]),
  ClientPortalController.generateProposalPDF
);
router.post(
  '/proposals/:id/generate-pdf',
  requireClientPermission([
    { moduleKey: 'PORTAL_PROPOSALS', action: 'view' },
    { moduleKey: 'PORTAL_PROPOSALS', action: 'downloadPdf' },
  ]),
  ClientPortalController.generateProposalPDF
);
router.post(
  '/proposals/:id/respond',
  requireClientPermission([
    { moduleKey: 'PORTAL_PROPOSALS', action: 'view' },
    { moduleKey: 'PORTAL_PROPOSALS', action: 'acceptReject' },
    { moduleKey: 'PORTAL_PROPOSAL_RESPONSE', action: 'acceptReject' },
  ]),
  ClientPortalController.respondToProposal
);
router.delete(
  '/proposals/:id',
  requireClientPermission({ moduleKey: 'PORTAL_PROPOSALS', action: 'delete' }),
  ClientPortalController.deleteProposalDenied
);

// 4 & 5. My Quotations & Quotation Approval
router.get(
  '/quotations',
  requireClientPermission({ moduleKey: 'PORTAL_QUOTATIONS', action: 'view' }),
  ClientPortalController.listQuotations
);
router.get(
  '/quotations/:id',
  requireClientPermission({ moduleKey: 'PORTAL_QUOTATIONS', action: 'view' }),
  ClientPortalController.getQuotationById
);
router.get(
  '/quotations/:id/pdf',
  requireClientPermission([
    { moduleKey: 'PORTAL_QUOTATIONS', action: 'view' },
    { moduleKey: 'PORTAL_QUOTATIONS', action: 'downloadPdf' },
  ]),
  ClientPortalController.generateQuotationPDF
);
router.post(
  '/quotations/:id/generate-pdf',
  requireClientPermission([
    { moduleKey: 'PORTAL_QUOTATIONS', action: 'view' },
    { moduleKey: 'PORTAL_QUOTATIONS', action: 'downloadPdf' },
  ]),
  ClientPortalController.generateQuotationPDF
);
router.post(
  '/quotations/:id/approve',
  requireClientPermission([
    { moduleKey: 'PORTAL_QUOTATIONS', action: 'view' },
    { moduleKey: 'PORTAL_QUOTATIONS', action: 'approve' },
    { moduleKey: 'PORTAL_QUOTATION_APPROVAL', action: 'approve' },
  ]),
  ClientPortalController.approveQuotation
);
router.post(
  '/quotations/:id/request-revision',
  requireClientPermission([
    { moduleKey: 'PORTAL_QUOTATIONS', action: 'view' },
    { moduleKey: 'PORTAL_QUOTATIONS', action: 'requestRevision' },
    { moduleKey: 'PORTAL_QUOTATION_APPROVAL', action: 'requestRevision' },
  ]),
  ClientPortalController.requestQuotationRevision
);

// 6 & 7. Invoices, Payment Receipts & UTR Submission
router.get(
  '/invoices',
  requireClientPermission({ moduleKey: 'PORTAL_INVOICES_PAYMENTS', action: 'viewOwnInvoices' }),
  InvoiceController.listInvoices
);
router.get(
  '/invoices/:id',
  requireClientPermission({ moduleKey: 'PORTAL_INVOICES_PAYMENTS', action: 'viewOwnInvoices' }),
  InvoiceController.getInvoiceById
);
router.get(
  '/invoices/:id/pdf',
  requireClientPermission([
    { moduleKey: 'PORTAL_INVOICES_PAYMENTS', action: 'viewOwnInvoices' },
    { moduleKey: 'PORTAL_INVOICES_PAYMENTS', action: 'downloadInvoices' },
  ]),
  InvoiceController.generatePDF
);
router.post(
  '/invoices/:id/generate-pdf',
  requireClientPermission([
    { moduleKey: 'PORTAL_INVOICES_PAYMENTS', action: 'viewOwnInvoices' },
    { moduleKey: 'PORTAL_INVOICES_PAYMENTS', action: 'downloadInvoices' },
  ]),
  InvoiceController.generatePDF
);
router.get(
  '/payments',
  requireClientPermission({ moduleKey: 'PORTAL_INVOICES_PAYMENTS', action: 'viewPaymentReceipts' }),
  ClientPortalController.listPayments
);
router.get(
  '/payments/:id/pdf',
  requireClientPermission({ moduleKey: 'PORTAL_INVOICES_PAYMENTS', action: 'viewPaymentReceipts' }),
  ClientPortalController.generatePaymentReceiptPDF
);
router.post(
  '/payments/:id/generate-pdf',
  requireClientPermission({ moduleKey: 'PORTAL_INVOICES_PAYMENTS', action: 'viewPaymentReceipts' }),
  ClientPortalController.generatePaymentReceiptPDF
);
router.post(
  '/invoices/:id/submit-utr',
  requireClientPermission([
    { moduleKey: 'PORTAL_INVOICES_PAYMENTS', action: 'viewOwnInvoices' },
    { moduleKey: 'PORTAL_INVOICES_PAYMENTS', action: 'submitUtr' },
    { moduleKey: 'PORTAL_PAYMENT_SUBMISSION', action: 'submitUtr' },
  ]),
  ClientPortalController.submitUtrPaymentConfirmation
);
router.put(
  '/payments/:id',
  requireClientPermission({ moduleKey: 'PORTAL_INVOICES_PAYMENTS', action: 'editPaymentRecords' }),
  ClientPortalController.modifyPaymentDenied
);
router.delete(
  '/payments/:id',
  requireClientPermission({ moduleKey: 'PORTAL_INVOICES_PAYMENTS', action: 'deletePaymentRecords' }),
  ClientPortalController.modifyPaymentDenied
);

// 8 & 9. Project Progress & Deliverables Download
router.get(
  '/projects',
  requireClientPermission({ moduleKey: 'PORTAL_PROJECTS', action: 'viewOwnProjects' }),
  ClientPortalController.listProjects
);
router.get(
  '/projects/:projectId',
  requireClientPermission({ moduleKey: 'PORTAL_PROJECTS', action: 'viewOwnProjects' }),
  ClientPortalController.getProjectDetails
);
router.get(
  '/projects/:projectId/deliverables/:docId/download',
  requireClientPermission([
    { moduleKey: 'PORTAL_PROJECTS', action: 'viewOwnProjects' },
    { moduleKey: 'PORTAL_PROJECTS', action: 'downloadDeliverables' },
    { moduleKey: 'PORTAL_DELIVERABLES', action: 'downloadDeliverables' },
  ]),
  ClientPortalController.downloadDeliverable
);
router.post(
  '/projects/:projectId/feedback',
  requireClientPermission([
    { moduleKey: 'PORTAL_PROJECTS', action: 'viewOwnProjects' },
    { moduleKey: 'PORTAL_PROJECTS', action: 'submitFeedback' },
  ]),
  ClientPortalController.submitProjectFeedback
);
router.put(
  '/projects/:projectId',
  requireClientPermission({ moduleKey: 'PORTAL_PROJECTS', action: 'modifyInternalRecords' }),
  ClientPortalController.modifyProjectDenied
);
router.delete(
  '/projects/:projectId',
  requireClientPermission({ moduleKey: 'PORTAL_PROJECTS', action: 'modifyInternalRecords' }),
  ClientPortalController.modifyProjectDenied
);

// 10. Support Tickets
router.get(
  '/tickets',
  requireClientPermission({ moduleKey: 'PORTAL_SUPPORT_TICKETS', action: 'viewOwnTickets' }),
  ClientPortalController.listSupportTickets
);
router.get(
  '/tickets/:id',
  requireClientPermission({ moduleKey: 'PORTAL_SUPPORT_TICKETS', action: 'viewOwnTickets' }),
  ClientPortalController.getSupportTicketById
);
router.post(
  '/tickets',
  requireClientPermission({ moduleKey: 'PORTAL_SUPPORT_TICKETS', action: 'createTickets' }),
  ticketFilesUploadMiddleware,
  ClientPortalController.createSupportTicket
);
router.post(
  '/tickets/:id/replies',
  requireClientPermission([
    { moduleKey: 'PORTAL_SUPPORT_TICKETS', action: 'viewOwnTickets' },
    { moduleKey: 'PORTAL_SUPPORT_TICKETS', action: 'replyTickets' },
  ]),
  ticketFilesUploadMiddleware,
  ClientPortalController.replySupportTicket
);
router.get(
  '/tickets/:id/attachments/:attachmentId',
  requireClientPermission({ moduleKey: 'PORTAL_SUPPORT_TICKETS', action: 'viewOwnTickets' }),
  ClientPortalController.downloadTicketAttachment
);
router.delete(
  '/tickets/:id',
  requireClientPermission({ moduleKey: 'PORTAL_SUPPORT_TICKETS', action: 'deleteTickets' }),
  ClientPortalController.deleteTicketDenied
);

// 11. My Profile
router.get(
  '/profile',
  requireClientPermission({ moduleKey: 'PORTAL_PROFILE', action: 'viewProfile' }),
  ClientPortalController.getProfile
);
router.put(
  '/profile',
  requireClientPermission([
    { moduleKey: 'PORTAL_PROFILE', action: 'viewProfile' },
    { moduleKey: 'PORTAL_PROFILE', action: 'editContactDetails' },
  ]),
  ClientPortalController.updatePermittedContactDetails
);
router.post(
  '/profile/legal-info-request',
  requireClientPermission({ moduleKey: 'PORTAL_PROFILE', action: 'viewProfile' }),
  ClientPortalController.requestLegalGstInfoChange
);
router.post(
  '/profile/change-password',
  requireClientPermission({ moduleKey: 'PORTAL_PROFILE', action: 'changePassword' }),
  ClientPortalController.changePassword
);

export default router;
