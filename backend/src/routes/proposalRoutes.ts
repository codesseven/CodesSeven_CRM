import { Router } from 'express';
import { ProposalController } from '../controllers/proposalController';
import { authenticate } from '../middleware/authMiddleware';
import { requireRoles, requireStaff } from '../middleware/rbacMiddleware';
import { Role } from '@prisma/client';

const router = Router();

// Public / Auth download route
router.get('/download/:filename', ProposalController.downloadPDF);

router.use(authenticate);
router.use(requireStaff());
router.get('/', ProposalController.listProposals);
router.get('/:id', ProposalController.getProposalById);
router.post('/', ProposalController.createProposal);
router.put('/:id', ProposalController.updateProposal);
router.post('/:id/submit-approval', ProposalController.submitForApproval);
router.post('/:id/review', requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.SALES_MANAGER), ProposalController.reviewApproval);
router.post('/:id/generate-pdf', ProposalController.generatePDF);
router.post('/:id/send', ProposalController.sendProposal);

export default router;
