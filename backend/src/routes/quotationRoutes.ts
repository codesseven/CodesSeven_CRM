import { Router } from 'express';
import { QuotationController } from '../controllers/quotationController';
import { authenticate } from '../middleware/authMiddleware';
import { requirePermission, requireStaff } from '../middleware/rbacMiddleware';

const router = Router();

// Public download (token or direct filename lookup)
router.get('/download/:filename', QuotationController.downloadPDF);

// Authenticated routes
router.use(authenticate);
router.use(requireStaff());

// Analytics & Reports
router.get('/analytics', requirePermission('QUOTATIONS', 'view'), QuotationController.getAnalytics);
router.get('/export', requirePermission('QUOTATIONS', 'export'), QuotationController.exportQuotations);

// Quotation CRUD & Actions
router.get('/', requirePermission('QUOTATIONS', 'view'), QuotationController.listQuotations);
router.get('/:id', requirePermission('QUOTATIONS', 'view'), QuotationController.getQuotationById);
router.post('/', requirePermission('QUOTATIONS', 'create'), QuotationController.createQuotation);
router.put('/:id', requirePermission('QUOTATIONS', 'edit'), QuotationController.updateQuotation);
router.delete('/:id', requirePermission('QUOTATIONS', 'delete'), QuotationController.deleteQuotation);

// Versioning
router.post('/:id/revise', requirePermission('QUOTATIONS', 'edit'), QuotationController.createRevision);
router.get('/:id/revisions', requirePermission('QUOTATIONS', 'view'), QuotationController.getRevisions);

// Approval Workflow
router.post('/:id/submit-approval', requirePermission('QUOTATIONS', 'edit'), QuotationController.submitForApproval);
router.post('/:id/review', requirePermission('QUOTATIONS', 'manage'), QuotationController.reviewApproval);

// Status & Conversion
router.patch('/:id/status', requirePermission('QUOTATIONS', 'edit'), QuotationController.updateStatus);
router.post('/:id/convert-invoice', requirePermission('QUOTATIONS', 'manage'), QuotationController.convertToInvoice);
router.post('/:id/duplicate', requirePermission('QUOTATIONS', 'create'), QuotationController.duplicateQuotation);

// PDF & Dispatch
router.post('/:id/generate-pdf', requirePermission('QUOTATIONS', 'export'), QuotationController.generatePDF);
router.post('/:id/send', requirePermission('QUOTATIONS', 'manage'), QuotationController.sendQuotation);

export default router;
