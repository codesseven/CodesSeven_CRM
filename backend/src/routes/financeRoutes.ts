import { Router } from 'express';
import { InvoiceController } from '../controllers/invoiceController';
import { authenticate } from '../middleware/authMiddleware';
import { requireRoles, requireStaff } from '../middleware/rbacMiddleware';
import { Role } from '@prisma/client';

const router = Router();

router.get('/invoices/download/:filename', InvoiceController.downloadPDF);

router.use(authenticate);
router.use(requireStaff());
router.get('/invoices', InvoiceController.listInvoices);
router.get('/invoices/:id', InvoiceController.getInvoiceById);
router.post('/invoices', requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTS), InvoiceController.createInvoice);
router.post('/invoices/:id/generate-pdf', InvoiceController.generatePDF);
router.post('/invoices/:id/send', InvoiceController.sendInvoice);
router.post('/invoices/:id/payments', requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTS), InvoiceController.recordPayment);

export default router;
