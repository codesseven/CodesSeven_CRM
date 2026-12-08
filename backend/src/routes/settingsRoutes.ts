import { Router } from 'express';
import multer from 'multer';
import { SettingsController } from '../controllers/settingsController';
import { SecurityController } from '../controllers/securityController';
import { DocumentController, NotificationController } from '../controllers/documentController';
import { AuditController } from '../controllers/auditController';
import { authenticate } from '../middleware/authMiddleware';
import {
  requireAnyPermission,
  requireAnySettingsPermission,
  requirePermission,
  requireStaff,
} from '../middleware/rbacMiddleware';
import { brandAssetUploadMiddleware } from '../middleware/brandAssetUploadMiddleware';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB
});

// Public branding metadata & company logo for login/sidebar/PDFs
router.get('/settings/public-branding', SettingsController.getPublicBranding);
router.get('/settings/brand-assets/logo', (req, res) => {
  (req.params as Record<string, string>).assetType = 'logo';
  return SettingsController.getBrandAsset(req, res);
});

// Authenticated routes
router.use(['/settings', '/backups', '/audit-logs', '/notifications', '/documents'], authenticate);

// Protected brand assets (signature & stamp require Identity & Branding view permission)
router.get(
  '/settings/brand-assets/:assetType',
  requirePermission('SETTINGS_BRANDING', 'view'),
  SettingsController.getBrandAsset
);
router.post(
  '/settings/brand-assets/:assetType',
  requirePermission('SETTINGS_BRANDING', 'edit'),
  brandAssetUploadMiddleware,
  SettingsController.uploadBrandAsset
);
router.delete(
  '/settings/brand-assets/:assetType',
  requirePermission('SETTINGS_BRANDING', 'delete'),
  SettingsController.deleteBrandAsset
);

// Settings (section-level View/Edit enforced inside controller + middleware)
router.get('/settings', requireAnySettingsPermission(), SettingsController.getSettings);
router.put('/settings', requireAnySettingsPermission(), SettingsController.updateSettings);

// Integration Verification (Section Manage Configuration)
router.post(
  '/settings/whatsapp/test',
  requirePermission('SETTINGS_WHATSAPP', 'manage'),
  SettingsController.testWhatsAppConnection
);
router.post(
  '/settings/email/test',
  requirePermission('SETTINGS_EMAIL', 'manage'),
  SettingsController.testEmailConnection
);

// Security & System Monitoring + 2FA (Section View / Manage Configuration)
router.get(
  '/settings/security/overview',
  requirePermission('SETTINGS_SECURITY', 'view'),
  SecurityController.getSecurityOverview
);
router.post(
  '/settings/security/sessions/:sessionId/revoke',
  requirePermission('SETTINGS_SECURITY', 'manage'),
  SecurityController.revokeSession
);
router.post(
  '/settings/security/sessions/revoke-all',
  requirePermission('SETTINGS_SECURITY', 'manage'),
  SecurityController.revokeAllSessions
);
router.post(
  '/settings/security/2fa/setup',
  requirePermission('SETTINGS_SECURITY', 'manage'),
  SecurityController.setupTwoFactor
);
router.post(
  '/settings/security/2fa/verify',
  requirePermission('SETTINGS_SECURITY', 'manage'),
  SecurityController.verifyAndEnableTwoFactor
);
router.post(
  '/settings/security/2fa/disable',
  requirePermission('SETTINGS_SECURITY', 'manage'),
  SecurityController.disableTwoFactor
);

// Backups & Recovery (Section View / Create / Export / Delete / Manage)
router.get('/backups', requirePermission('SETTINGS_BACKUPS', 'view'), SettingsController.listBackups);
router.post('/backups', requirePermission('SETTINGS_BACKUPS', 'create'), SettingsController.createBackup);
router.post('/backups/prune', requirePermission('SETTINGS_BACKUPS', 'manage'), SettingsController.pruneBackups);
router.post(
  '/backups/:filename/verify',
  requirePermission('SETTINGS_BACKUPS', 'manage'),
  SettingsController.verifyBackup
);
router.get(
  '/backups/:filename/download',
  requirePermission('SETTINGS_BACKUPS', 'export'),
  SettingsController.downloadBackup
);
router.post(
  '/backups/:filename/restore',
  requirePermission('SETTINGS_BACKUPS', 'manage'),
  SettingsController.restoreBackup
);
router.delete(
  '/backups/:filename',
  requirePermission('SETTINGS_BACKUPS', 'delete'),
  SettingsController.deleteBackup
);

// Audit Logs (Immutable, Read/Export enforced via AUDIT_LOGS RBAC)
router.get('/audit-logs', requirePermission('AUDIT_LOGS', 'view'), AuditController.listAuditLogs);
router.get('/audit-logs/export', requirePermission('AUDIT_LOGS', 'export'), AuditController.exportAuditLogs);
router.get(
  '/audit-logs/employee/:employeeId',
  requirePermission('AUDIT_LOGS', 'view'),
  AuditController.getEmployeeTimeline
);
router.put('/audit-logs', AuditController.rejectImmutableMutation);
router.put('/audit-logs/:id', AuditController.rejectImmutableMutation);
router.patch('/audit-logs/:id', AuditController.rejectImmutableMutation);
router.delete('/audit-logs', AuditController.rejectImmutableMutation);
router.delete('/audit-logs/:id', AuditController.rejectImmutableMutation);

// Notifications
router.get('/notifications', NotificationController.listNotifications);
router.put('/notifications/read-all', NotificationController.markAllAsRead);
router.put('/notifications/:id/read', NotificationController.markAsRead);

// Documents
router.get(
  '/documents',
  requireStaff(),
  requireAnyPermission([
    { moduleKey: 'PROJECTS', action: 'view' },
    { moduleKey: 'CLIENTS', action: 'view' },
    { moduleKey: 'LEADS', action: 'view' },
    { moduleKey: 'TASKS', action: 'view' },
    { moduleKey: 'SETTINGS_BRANDING', action: 'view' },
  ]),
  DocumentController.listDocuments
);
router.post(
  '/documents',
  requireStaff(),
  requireAnyPermission([
    { moduleKey: 'PROJECTS', action: 'edit' },
    { moduleKey: 'CLIENTS', action: 'edit' },
    { moduleKey: 'LEADS', action: 'edit' },
    { moduleKey: 'TASKS', action: 'edit' },
  ]),
  upload.single('file'),
  DocumentController.uploadDocument
);
router.get(
  '/documents/:id/download',
  requireStaff(),
  requireAnyPermission([
    { moduleKey: 'PROJECTS', action: 'view' },
    { moduleKey: 'CLIENTS', action: 'view' },
    { moduleKey: 'LEADS', action: 'view' },
    { moduleKey: 'TASKS', action: 'view' },
    { moduleKey: 'SETTINGS_BRANDING', action: 'view' },
  ]),
  DocumentController.downloadDocument
);

export default router;
