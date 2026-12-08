import { Router } from 'express';
import { ClientController } from '../controllers/clientController';
import { authenticate } from '../middleware/authMiddleware';
import { requirePermission, requireStaff } from '../middleware/rbacMiddleware';

const router = Router();

router.use(authenticate);
router.use(requireStaff());
router.get('/', requirePermission('CLIENTS', 'view'), ClientController.listClients);
router.get('/export', requirePermission('CLIENTS', 'export'), ClientController.exportClientsToExcel);
router.get('/check-duplicate', requirePermission('CLIENTS', 'view'), ClientController.checkDuplicate);
router.get('/:id', requirePermission('CLIENTS', 'view'), ClientController.getClientById);
router.post('/', requirePermission('CLIENTS', 'create'), ClientController.createClient);
router.put('/:id', requirePermission('CLIENTS', 'edit'), ClientController.updateClient);
router.delete('/:id', requirePermission('CLIENTS', 'delete'), ClientController.deleteClient);
router.post('/:id/create-portal-account', requirePermission('CLIENTS', 'manage'), ClientController.createPortalAccount);
router.patch('/:id/portal-status', requirePermission('CLIENTS', 'manage'), ClientController.togglePortalStatus);
router.post('/:id/reset-portal-password', requirePermission('CLIENTS', 'manage'), ClientController.resetPortalPassword);
router.get('/:id/profile-change-requests', requirePermission('CLIENTS', 'view'), ClientController.listProfileChangeRequests);
router.post('/profile-change-requests/:requestId/review', requirePermission('CLIENTS', 'manage'), ClientController.reviewProfileChangeRequest);

export default router;
