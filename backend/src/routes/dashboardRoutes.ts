import { Router } from 'express';
import { DashboardController } from '../controllers/dashboardController';
import { authenticate } from '../middleware/authMiddleware';
import { requirePermission, requireRoles, requireStaff } from '../middleware/rbacMiddleware';
import { Role } from '@prisma/client';

const router = Router();

router.use(authenticate);

// Unified role-scoped dashboard (derives userId & role strictly from authenticated token)
router.get('/summary', requireStaff(), requirePermission('DASHBOARD', 'view'), DashboardController.getRoleDashboard);

// Strict Admin-only dashboard route
router.get('/admin', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), requirePermission('DASHBOARD', 'view'), DashboardController.getAdminDashboard);

// Personal Employee Workspace dashboard route
router.get('/employee', requireStaff(), requirePermission('DASHBOARD', 'view'), DashboardController.getEmployeeDashboard);

export default router;
