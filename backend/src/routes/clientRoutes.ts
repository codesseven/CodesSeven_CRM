import { Router } from 'express';
import { ClientController } from '../controllers/clientController';
import { authenticate } from '../middleware/authMiddleware';
import { requireStaff } from '../middleware/rbacMiddleware';

const router = Router();

router.use(authenticate);
router.use(requireStaff());
router.get('/', ClientController.listClients);
router.get('/export', ClientController.exportClientsToExcel);
router.get('/:id', ClientController.getClientById);
router.post('/', ClientController.createClient);
router.put('/:id', ClientController.updateClient);
router.delete('/:id', ClientController.deleteClient);
router.post('/:id/create-portal-account', ClientController.createPortalAccount);

export default router;
