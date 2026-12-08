import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import { requireDatabaseSuperAdmin } from '../middleware/rbacMiddleware';
import { RbacController } from '../controllers/rbacController';

const router = Router();

router.use(authenticate);

// Authenticated user fetches their own live permissions
router.get('/my-permissions', RbacController.getMyPermissions);

// Strict PostgreSQL SUPER_ADMIN ONLY: Manage Role Access Policy Control Center & Employee Overrides
router.get('/policies', requireDatabaseSuperAdmin(), RbacController.getPolicies);
router.put('/policies', requireDatabaseSuperAdmin(), RbacController.savePolicies);
router.post('/policies/reset', requireDatabaseSuperAdmin(), RbacController.resetPolicies);

router.get('/employees', requireDatabaseSuperAdmin(), RbacController.listEmployees);
router.get('/employees/:userId', requireDatabaseSuperAdmin(), RbacController.getEmployeeAccess);
router.put('/employees/:userId', requireDatabaseSuperAdmin(), RbacController.saveEmployeeOverrides);
router.post('/employees/:userId/reset', requireDatabaseSuperAdmin(), RbacController.resetEmployeeOverrides);
router.post('/employees/:userId/copy-from', requireDatabaseSuperAdmin(), RbacController.copyEmployeeOverrides);

// Strict PostgreSQL SUPER_ADMIN ONLY: Manage Client Portal Permissions (isolated from staff roles)
router.get('/client-policies', requireDatabaseSuperAdmin(), RbacController.getClientPolicies);
router.put('/client-policies', requireDatabaseSuperAdmin(), RbacController.saveClientPolicies);
router.post('/client-policies/reset', requireDatabaseSuperAdmin(), RbacController.resetClientPolicies);

router.get('/clients', requireDatabaseSuperAdmin(), RbacController.listClientAccounts);
router.get('/clients/:userId', requireDatabaseSuperAdmin(), RbacController.getClientAccountAccess);
router.put('/clients/:userId', requireDatabaseSuperAdmin(), RbacController.saveClientAccountOverrides);
router.post('/clients/:userId/reset', requireDatabaseSuperAdmin(), RbacController.resetClientAccountOverrides);

export default router;
