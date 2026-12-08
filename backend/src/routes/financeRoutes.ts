import { Router } from 'express';
import { InvoiceController } from '../controllers/invoiceController';
import { PaymentController } from '../controllers/paymentController';
import { authenticate } from '../middleware/authMiddleware';
import { requirePermission, requireStaff } from '../middleware/rbacMiddleware';

const router = Router();

// All Finance & Invoice endpoints require valid JWT authentication + Staff role
router.use(authenticate);
router.use(requireStaff());

// Authenticated PDF download endpoints (ownership checked in controller)
router.get('/invoices/download/:filename', requirePermission('INVOICES', 'view'), InvoiceController.downloadPDF);
router.get('/adjustments/download/:filename', requirePermission('INVOICES', 'view'), InvoiceController.downloadAdjustmentPDF);

// Invoice Analytics & Metrics
router.get('/invoices/analytics', requirePermission('INVOICES', 'view'), InvoiceController.getInvoiceAnalytics);

// GST Reporting & GSTR-1 / GSTR-3B
router.get('/gst-report', requirePermission('INVOICES', 'view'), InvoiceController.getGSTReport);

// Recurring Invoices Management
router.get('/recurring', requirePermission('INVOICES', 'view'), InvoiceController.listRecurringProfiles);
router.post('/recurring', requirePermission('INVOICES', 'create'), InvoiceController.createRecurringProfile);
router.patch('/recurring/:id/toggle', requirePermission('INVOICES', 'manage'), InvoiceController.toggleRecurringProfile);
router.post('/recurring/:id/generate', requirePermission('INVOICES', 'create'), InvoiceController.generateRecurringInvoiceNow);

// Bank Reconciliation
router.get('/reconciliation', requirePermission('PAYMENTS', 'view'), InvoiceController.getBankTransactions);
router.post('/reconciliation/match', requirePermission('PAYMENTS', 'manage'), InvoiceController.matchBankTransaction);

// Main Invoices CRUD & Actions
router.get('/invoices', requirePermission('INVOICES', 'view'), InvoiceController.listInvoices);
router.get('/invoices/:id', requirePermission('INVOICES', 'view'), InvoiceController.getInvoiceById);
router.post('/invoices', requirePermission('INVOICES', 'create'), InvoiceController.createInvoice);
router.put('/invoices/:id', requirePermission('INVOICES', 'edit'), InvoiceController.updateInvoice);
router.delete('/invoices/:id', requirePermission('INVOICES', 'delete'), InvoiceController.deleteInvoice);

// Invoice PDF generation & streaming download + Email/WhatsApp sending
router.get('/invoices/:id/pdf', requirePermission('INVOICES', 'view'), InvoiceController.generatePDF);
router.post('/invoices/:id/generate-pdf', requirePermission('INVOICES', 'export'), InvoiceController.generatePDF);
router.post('/invoices/:id/send', requirePermission('INVOICES', 'manage'), InvoiceController.sendInvoice);

// Payment Recording & Receipts / Reconciliation Management
router.post('/invoices/:id/payments', requirePermission('PAYMENTS', 'create'), InvoiceController.recordPayment);
router.get('/payments', requirePermission('PAYMENTS', 'view'), PaymentController.listPayments);
router.get('/payments/export', requirePermission('PAYMENTS', 'export'), PaymentController.exportPayments);
router.get('/payments/:id', requirePermission('PAYMENTS', 'view'), PaymentController.getPaymentById);
router.get('/payments/:id/pdf', requirePermission('PAYMENTS', 'view'), PaymentController.generateReceiptPDF);
router.post('/payments/:id/generate-pdf', requirePermission('PAYMENTS', 'export'), PaymentController.generateReceiptPDF);
router.post('/payments/:id/reconcile', requirePermission('PAYMENTS', 'manage'), PaymentController.reconcilePayment);

// Credit Note & Debit Note Generation
router.post('/invoices/:id/adjustments', requirePermission('INVOICES', 'manage'), InvoiceController.createAdjustmentNote);

// Payment Reminders (Email & WhatsApp)
router.post('/invoices/:id/reminders', requirePermission('INVOICES', 'manage'), InvoiceController.sendPaymentReminder);

export default router;
