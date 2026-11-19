import { Router } from 'express';
import { ReportController } from '../controllers/reportController';
import { authenticate } from '../middleware/authMiddleware';
import { requireStaff } from '../middleware/rbacMiddleware';

const router = Router();

router.use(authenticate);
router.use(requireStaff());

router.get('/master-export/stats', ReportController.getMasterExportStats);
router.get('/master-export/excel', ReportController.exportMasterExcel);
router.get('/master-export/csv', ReportController.exportMasterCSV);
router.get('/master-export/pdf', ReportController.exportMasterPDF);

export default router;
