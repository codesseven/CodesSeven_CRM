import { Router } from 'express';
import { UserController } from '../controllers/userController';
import { authenticate } from '../middleware/authMiddleware';
import { requireRoles } from '../middleware/rbacMiddleware';
import { Role } from '@prisma/client';

const router = Router();

router.use(authenticate);
router.get('/roles', UserController.getRoles);
router.get('/employees', requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.SALES_MANAGER), UserController.listEmployees);
router.post('/employees', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), UserController.createEmployee);
router.put('/employees/:id', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), UserController.updateEmployee);

export default router;
