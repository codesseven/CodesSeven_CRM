import { Router } from 'express';
import { QuotationController } from '../controllers/quotationController';
import { authenticate } from '../middleware/authMiddleware';
import { requireRoles, requireStaff } from '../middleware/rbacMiddleware';
import { Role } from '@prisma/client';

const router = Router();

router.get('/download/:filename', QuotationController.downloadPDF);

router.use(authenticate);
router.use(requireStaff());
router.get('/', QuotationController.listQuotations);
router.get('/:id', QuotationController.getQuotationById);
router.post('/', QuotationController.createQuotation);
router.post('/:id/submit-approval', QuotationController.submitForApproval);
router.post('/:id/review', requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.SALES_MANAGER), QuotationController.reviewApproval);
router.post('/:id/generate-pdf', QuotationController.generatePDF);
router.post('/:id/send', QuotationController.sendQuotation);

export default router;
