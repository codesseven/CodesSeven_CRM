import { Router } from 'express';
import { UserController } from '../controllers/userController';
import { authenticate } from '../middleware/authMiddleware';
import { requirePermission, requireStaff } from '../middleware/rbacMiddleware';
import { employeePhotoUploadMiddleware } from '../middleware/employeePhotoUploadMiddleware';

const router = Router();

router.use(authenticate);

router.get('/roles', UserController.getRoles);

// Employee Directory Listing & Filters
router.get('/employees', requirePermission('EMPLOYEES', 'view'), UserController.listEmployees);

// Individual Employee Profile (RBAC enforced in controller: Admin views any; Staff views self only)
router.get('/employees/:id', requireStaff(), UserController.getEmployeeProfile);

// Employee Profile Photo (upload & private fetch)
router.post(
  '/employees/:id/photo',
  requireStaff(),
  employeePhotoUploadMiddleware,
  UserController.uploadEmployeePhoto
);
router.get('/employees/:id/photo', requireStaff(), UserController.getEmployeePhoto);

// Employee Management Actions (Dynamic RBAC enforced)
router.post('/employees', requirePermission('EMPLOYEES', 'create'), UserController.createEmployee);
router.put('/employees/:id', requirePermission('EMPLOYEES', 'edit'), UserController.updateEmployee);
router.patch('/employees/:id/status', requirePermission('EMPLOYEES', 'manage'), UserController.toggleEmployeeStatus);
router.post('/employees/:id/reset-password', requirePermission('EMPLOYEES', 'manage'), UserController.resetEmployeePassword);
router.delete('/employees/:id', requirePermission('EMPLOYEES', 'delete'), UserController.deleteEmployee);

export default router;
