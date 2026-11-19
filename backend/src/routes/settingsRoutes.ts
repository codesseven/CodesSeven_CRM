import { Router } from 'express';
import multer from 'multer';
import { SettingsController } from '../controllers/settingsController';
import { DocumentController, AuditController, NotificationController } from '../controllers/documentController';
import { authenticate } from '../middleware/authMiddleware';
import { requireRoles } from '../middleware/rbacMiddleware';
import { Role } from '@prisma/client';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB
});

router.use(['/settings', '/backups', '/audit-logs', '/notifications', '/documents'], authenticate);

// Settings
router.get('/settings', SettingsController.getSettings);
router.put('/settings', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), SettingsController.updateSettings);

// Backups
router.get('/backups', requireRoles(Role.SUPER_ADMIN), SettingsController.listBackups);
router.post('/backups', requireRoles(Role.SUPER_ADMIN), SettingsController.createBackup);

// Audit Logs
router.get('/audit-logs', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), AuditController.listAuditLogs);

// Notifications
router.get('/notifications', NotificationController.listNotifications);
router.put('/notifications/:id/read', NotificationController.markAsRead);

// Documents
router.get('/documents', DocumentController.listDocuments);
router.post('/documents', upload.single('file'), DocumentController.uploadDocument);
router.get('/documents/:id/download', DocumentController.downloadDocument);

export default router;
