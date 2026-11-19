import { Router } from 'express';
import { CatalogController } from '../controllers/catalogController';
import { authenticate } from '../middleware/authMiddleware';
import { requireRoles } from '../middleware/rbacMiddleware';
import { Role } from '@prisma/client';

const router = Router();

router.use(authenticate);

// Industries
router.get('/industries', CatalogController.listIndustries);
router.post('/industries', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), CatalogController.createIndustry);
router.put('/industries/:id', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), CatalogController.updateIndustry);
router.delete('/industries/:id', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), CatalogController.deleteIndustry);

// Services
router.get('/services', CatalogController.listServices);
router.post('/services', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), CatalogController.createService);
router.put('/services/:id', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), CatalogController.updateService);

// Dropdowns
router.get('/dropdowns', CatalogController.listDropdowns);
router.post('/dropdowns', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), CatalogController.createDropdownOption);

// Templates
router.get('/templates', CatalogController.listTemplates);
router.put('/templates/:id', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), CatalogController.updateTemplate);

export default router;
