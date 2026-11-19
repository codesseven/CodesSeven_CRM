import { Router } from 'express';
import { DashboardController } from '../controllers/dashboardController';
import { authenticate } from '../middleware/authMiddleware';
import { requireRoles } from '../middleware/rbacMiddleware';
import { Role } from '@prisma/client';

const router = Router();

router.use(authenticate);
router.get('/admin', requireRoles(Role.SUPER_ADMIN, Role.ADMIN, Role.SALES_MANAGER, Role.ACCOUNTS), DashboardController.getAdminDashboard);
router.get('/employee', requireRoles(Role.EMPLOYEE, Role.SALES_MANAGER, Role.ADMIN, Role.SUPER_ADMIN), DashboardController.getEmployeeDashboard);

export default router;
