import { Router } from 'express';
import { InvoiceController } from '../controllers/invoiceController';
import { authenticate } from '../middleware/authMiddleware';
import { requireRoles, requireStaff } from '../middleware/rbacMiddleware';
import { Role } from '@prisma/client';

const router = Router();

// Public / download endpoints (handled securely with filename matching)
router.get('/invoices/download/:filename', InvoiceController.downloadPDF);
router.get('/adjustments/download/:filename', InvoiceController.downloadAdjustmentPDF);

router.use(authenticate);
router.use(requireStaff());

// Invoice Analytics & Metrics
router.get('/invoices/analytics', InvoiceController.getInvoiceAnalytics);

// GST Reporting & GSTR-1 / GSTR-3B
router.get('/gst-report', InvoiceController.getGSTReport);

// Recurring Invoices Management
router.get('/recurring', InvoiceController.listRecurringProfiles);
router.post('/recurring', requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTS), InvoiceController.createRecurringProfile);
router.patch('/recurring/:id/toggle', requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTS), InvoiceController.toggleRecurringProfile);
router.post('/recurring/:id/generate', requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTS), InvoiceController.generateRecurringInvoiceNow);

// Bank Reconciliation
router.get('/reconciliation', InvoiceController.getBankTransactions);
router.post('/reconciliation/match', requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTS), InvoiceController.matchBankTransaction);

// Main Invoices CRUD & Actions
router.get('/invoices', InvoiceController.listInvoices);
router.get('/invoices/:id', InvoiceController.getInvoiceById);
router.post('/invoices', requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTS), InvoiceController.createInvoice);
router.put('/invoices/:id', requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTS), InvoiceController.updateInvoice);
router.delete('/invoices/:id', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), InvoiceController.deleteInvoice);

// Invoice PDF generation & Email/WhatsApp sending
router.post('/invoices/:id/generate-pdf', InvoiceController.generatePDF);
router.post('/invoices/:id/send', InvoiceController.sendInvoice);

// Payment Recording (Partial, Advance, Full)
router.post('/invoices/:id/payments', requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTS), InvoiceController.recordPayment);

// Credit Note & Debit Note Generation
router.post('/invoices/:id/adjustments', requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTS), InvoiceController.createAdjustmentNote);

// Payment Reminders (Email & WhatsApp)
router.post('/invoices/:id/reminders', requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTS), InvoiceController.sendPaymentReminder);

export default router;
