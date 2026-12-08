import { Router } from 'express';
import multer from 'multer';
import { MigrationController } from '../controllers/migrationController';
import { authenticate } from '../middleware/authMiddleware';
import { requirePermission, requireStaff } from '../middleware/rbacMiddleware';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
});

router.use(authenticate);
router.use(requireStaff());

router.post('/preview', requirePermission('EXCEL_MIGRATION', 'view'), upload.single('file'), MigrationController.previewWorkbook);
router.post('/import', requirePermission('EXCEL_MIGRATION', 'create'), MigrationController.executeImport);

export default router;
