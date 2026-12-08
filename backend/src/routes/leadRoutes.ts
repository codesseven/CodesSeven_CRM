import { Router } from 'express';
import { LeadController } from '../controllers/leadController';
import { authenticate } from '../middleware/authMiddleware';
import { requirePermission, requireStaff } from '../middleware/rbacMiddleware';

const router = Router();

router.use(authenticate);
router.use(requireStaff());

// Collection & utility endpoints
router.get('/', requirePermission('LEADS', 'view'), LeadController.listLeads);
router.get('/export', requirePermission('LEADS', 'export'), LeadController.exportLeadsToExcel);
router.get('/check-duplicate', requirePermission('LEADS', 'view'), LeadController.checkDuplicate);

// Individual Lead endpoints
router.get('/:id', requirePermission('LEADS', 'view'), LeadController.getLeadById);
router.get('/:id/activities', requirePermission('LEADS', 'view'), LeadController.getLeadActivities);
router.post('/', requirePermission('LEADS', 'create'), LeadController.createLead);
router.put('/:id', requirePermission('LEADS', 'edit'), LeadController.updateLead);
router.delete('/:id', requirePermission('LEADS', 'delete'), LeadController.deleteLead);
router.post('/:id/convert', requirePermission('LEADS', 'edit'), LeadController.convertLeadToClient);

export default router;
