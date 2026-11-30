import { Router } from 'express';
import { LeadController } from '../controllers/leadController';
import { authenticate } from '../middleware/authMiddleware';
import { requireStaff } from '../middleware/rbacMiddleware';

const router = Router();

router.use(authenticate);
router.use(requireStaff());
router.get('/', LeadController.listLeads);
router.get('/export', LeadController.exportLeadsToExcel);
router.get('/:id', LeadController.getLeadById);
router.post('/', LeadController.createLead);
router.put('/:id', LeadController.updateLead);
router.delete('/:id', LeadController.deleteLead);
router.post('/:id/convert', LeadController.convertLeadToClient);

export default router;
