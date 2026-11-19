import { Router } from 'express';
import { ClientPortalController } from '../controllers/clientPortalController';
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

export default router;
