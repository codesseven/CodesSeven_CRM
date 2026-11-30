import { Router } from 'express';
import { QuotationController } from '../controllers/quotationController';
import { authenticate } from '../middleware/authMiddleware';
import { requireRoles, requireStaff } from '../middleware/rbacMiddleware';
import { Role } from '@prisma/client';

const router = Router();

// Public download (token or direct filename lookup)
router.get('/download/:filename', QuotationController.downloadPDF);

// Authenticated routes
router.use(authenticate);
router.use(requireStaff());

// Analytics & Reports
router.get('/analytics', QuotationController.getAnalytics);
router.get('/export', QuotationController.exportQuotations);

// Quotation CRUD & Actions
router.get('/', QuotationController.listQuotations);
router.get('/:id', QuotationController.getQuotationById);
router.post('/', QuotationController.createQuotation);
router.put('/:id', QuotationController.updateQuotation);
router.delete('/:id', QuotationController.deleteQuotation);

// Versioning
router.post('/:id/revise', QuotationController.createRevision);
router.get('/:id/revisions', QuotationController.getRevisions);

// Approval Workflow
router.post('/:id/submit-approval', QuotationController.submitForApproval);
router.post(
  '/:id/review',
  requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.SALES_MANAGER),
  QuotationController.reviewApproval
);

// Status & Conversion
router.patch('/:id/status', QuotationController.updateStatus);
router.post('/:id/convert-invoice', QuotationController.convertToInvoice);
router.post('/:id/duplicate', QuotationController.duplicateQuotation);

// PDF & Dispatch
router.post('/:id/generate-pdf', QuotationController.generatePDF);
router.post('/:id/send', QuotationController.sendQuotation);

export default router;
