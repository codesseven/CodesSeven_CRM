import { Router } from 'express';
import { ProjectController } from '../controllers/projectController';
import { authenticate } from '../middleware/authMiddleware';
import { requireRoles } from '../middleware/rbacMiddleware';
import { Role } from '@prisma/client';

const router = Router();

router.use(authenticate);
router.use(requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.SALES_MANAGER, Role.EMPLOYEE));

router.get('/', ProjectController.listProjects);
router.get('/:id', ProjectController.getProjectById);

router.post('/', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), ProjectController.createProject);
router.put('/:id', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), ProjectController.updateProject);
router.delete('/:id', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), ProjectController.deleteProject);

router.post('/:id/milestones', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), ProjectController.addMilestone);
router.put('/milestones/:milestoneId', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), ProjectController.updateMilestone);

export default router;
