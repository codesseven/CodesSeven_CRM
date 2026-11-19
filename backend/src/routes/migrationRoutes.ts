import { Router } from 'express';
import multer from 'multer';
import { MigrationController } from '../controllers/migrationController';
import { authenticate } from '../middleware/authMiddleware';
import { requireRoles } from '../middleware/rbacMiddleware';
import { Role } from '@prisma/client';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
});

router.use(authenticate);
router.use(requireRoles(Role.SUPER_ADMIN, Role.ADMIN));

router.post('/preview', upload.single('file'), MigrationController.previewWorkbook);
router.post('/import', MigrationController.executeImport);

export default router;
