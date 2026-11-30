import { Router } from 'express';
import { ClientPortalController } from '../controllers/clientPortalController';
import { InvoiceController } from '../controllers/invoiceController';
import { authenticate } from '../middleware/authMiddleware';
import { requireRoles } from '../middleware/rbacMiddleware';
import { Role } from '@prisma/client';

const router = Router();

// Strict Client Portal authentication
router.use(authenticate);
router.use(requireRoles(Role.CLIENT, Role.SUPER_ADMIN));

router.get('/dashboard', ClientPortalController.getPortalDashboard);
router.get('/projects/:projectId', ClientPortalController.getProjectDetails);
router.post('/tickets', ClientPortalController.createSupportTicket);

// Client Invoices Access
router.get('/invoices', InvoiceController.listInvoices);
router.get('/invoices/:id', InvoiceController.getInvoiceById);

export default router;
