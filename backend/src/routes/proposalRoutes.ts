import { Router } from 'express';
import { ProposalController } from '../controllers/proposalController';
import { authenticate } from '../middleware/authMiddleware';
import { requirePermission, requireStaff } from '../middleware/rbacMiddleware';

const router = Router();

// Public / Auth download route
router.get('/download/:filename', ProposalController.downloadPDF);

router.use(authenticate);
router.use(requireStaff());
router.get('/', requirePermission('PROPOSALS', 'view'), ProposalController.listProposals);
router.get('/:id', requirePermission('PROPOSALS', 'view'), ProposalController.getProposalById);
router.post('/', requirePermission('PROPOSALS', 'create'), ProposalController.createProposal);
router.put('/:id', requirePermission('PROPOSALS', 'edit'), ProposalController.updateProposal);
router.post('/:id/submit-approval', requirePermission('PROPOSALS', 'edit'), ProposalController.submitForApproval);
router.post('/:id/review', requirePermission('PROPOSALS', 'manage'), ProposalController.reviewApproval);
router.post('/:id/generate-pdf', requirePermission('PROPOSALS', 'export'), ProposalController.generatePDF);
router.post('/:id/send', requirePermission('PROPOSALS', 'manage'), ProposalController.sendProposal);

export default router;
