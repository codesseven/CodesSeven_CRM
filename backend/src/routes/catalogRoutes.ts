import { Router } from 'express';
import { CatalogController } from '../controllers/catalogController';
import { authenticate } from '../middleware/authMiddleware';
import { requireAnyPermission, requirePermission, requireStaff } from '../middleware/rbacMiddleware';

const router = Router();

router.use(authenticate);
router.use(requireStaff());

// Read-only catalog lookups needed across Catalog / Leads / Clients / Proposals / Quotations / Reports
const canReadCatalogLookups = requireAnyPermission([
  { moduleKey: 'CATALOG', action: 'view' },
  { moduleKey: 'LEADS', action: 'view' },
  { moduleKey: 'CLIENTS', action: 'view' },
  { moduleKey: 'PROPOSALS', action: 'view' },
  { moduleKey: 'QUOTATIONS', action: 'view' },
  { moduleKey: 'REPORTS', action: 'view' },
]);

router.get('/industries', canReadCatalogLookups, CatalogController.listIndustries);
router.get('/services', canReadCatalogLookups, CatalogController.listServices);
router.get('/dropdowns', canReadCatalogLookups, CatalogController.listDropdowns);
router.get(
  '/templates',
  requireAnyPermission([
    { moduleKey: 'CATALOG', action: 'view' },
    { moduleKey: 'PROPOSALS', action: 'view' },
    { moduleKey: 'QUOTATIONS', action: 'view' },
  ]),
  CatalogController.listTemplates
);

// Industries Master Mutations
router.post('/industries', requirePermission('CATALOG', 'create'), CatalogController.createIndustry);
router.put('/industries/:id', requirePermission('CATALOG', 'edit'), CatalogController.updateIndustry);
router.patch('/industries/:id/status', requirePermission('CATALOG', 'manage'), CatalogController.toggleIndustryStatus);
router.delete('/industries/:id', requirePermission('CATALOG', 'delete'), CatalogController.deleteIndustry);

// Service Catalog Mutations
router.post('/services', requirePermission('CATALOG', 'create'), CatalogController.createService);
router.put('/services/:id', requirePermission('CATALOG', 'edit'), CatalogController.updateService);
router.patch('/services/:id/status', requirePermission('CATALOG', 'manage'), CatalogController.toggleServiceStatus);
router.delete('/services/:id', requirePermission('CATALOG', 'delete'), CatalogController.deleteService);

// Dropdowns & Templates Mutations
router.post('/dropdowns', requirePermission('CATALOG', 'create'), CatalogController.createDropdownOption);
router.put('/templates/:id', requirePermission('CATALOG', 'edit'), CatalogController.updateTemplate);

export default router;
