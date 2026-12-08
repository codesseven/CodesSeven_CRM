import { Router } from 'express';
import { ReportController } from '../controllers/reportController';
import { authenticate } from '../middleware/authMiddleware';
import { requirePermission, requireStaff } from '../middleware/rbacMiddleware';

const router = Router();

router.use(authenticate);
router.use(requireStaff());

router.get('/master-export/stats', requirePermission('REPORTS', 'view'), ReportController.getMasterExportStats);
router.get('/master-export/excel', requirePermission('REPORTS', 'export'), ReportController.exportMasterExcel);
router.get('/master-export/csv', requirePermission('REPORTS', 'export'), ReportController.exportMasterCSV);
router.get('/master-export/pdf', requirePermission('REPORTS', 'export'), ReportController.exportMasterPDF);

export default router;
