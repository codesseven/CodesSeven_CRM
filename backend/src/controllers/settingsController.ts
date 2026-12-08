import fs from 'fs';
import path from 'path';
import { Request, Response } from 'express';
import { Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { extractClientIp, logAudit } from '../middleware/auditMiddleware';
import { BackupService, resolveSafeBackupPath } from '../services/backupService';
import { EmailService } from '../services/emailService';
import { SettingsService, resolveBrandAssetDiskPath } from '../services/settingsService';
import { WhatsAppService } from '../services/whatsappService';
import {
  BRAND_ASSET_SETTING_KEY,
  BrandAssetType,
  saveBrandAssetFile,
} from '../middleware/brandAssetUploadMiddleware';
import { SETTING_DEFINITIONS, validateSettingUpdates } from '../utils/settingsValidation';
import { RbacService } from '../services/rbacService';
import { SETTINGS_MODULE_KEYS } from '../config/rbacCatalog';

export class SettingsController {
  /**
   * Public branding subset for Login, Sidebar, Quotations, Invoices defaults
   */
  static async getPublicBranding(_req: Request, res: Response): Promise<void> {
    try {
      await SettingsService.ensureDefaultSettings();
      const brand = await SettingsService.getBrandInfo();
      res.json({
        success: true,
        data: {
          companyName: brand.name,
          tagline: brand.tagline,
          website: brand.website,
          crmUrl: brand.crmUrl,
          defaultGstRate: brand.defaultGstRate ?? 18,
          cgstRate: brand.cgstRate ?? 9,
          sgstRate: brand.sgstRate ?? 9,
          igstRate: brand.igstRate ?? 18,
          hasCustomLogo: Boolean(brand.logoPath),
        },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to load public branding' });
    }
  }

  /**
   * Get system settings filtered by caller's dynamic RBAC permissions (with secrets masked)
   */
  static async getSettings(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const role = req.user?.role;
      const userId = req.user?.userId;
      const [{ settings, secretFlags, raw }, effectiveAccess] = await Promise.all([
        SettingsService.getSettingsForRole(role, userId),
        role ? RbacService.getEffectivePermissionsForUser(userId, role) : Promise.resolve(null),
      ]);
      const rolePerms = effectiveAccess?.effective || null;

      const sectionPermissions: Record<string, any> = {};
      for (const key of SETTINGS_MODULE_KEYS) {
        sectionPermissions[key] = rolePerms?.[key] || {
          view: false,
          create: false,
          edit: false,
          delete: false,
          export: false,
          manage: false,
        };
      }

      res.json({
        success: true,
        data: settings,
        secretFlags,
        raw,
        sectionPermissions,
        permissions: {
          canEditSensitive: Boolean(
            role === Role.SUPER_ADMIN ||
              sectionPermissions.SETTINGS_WHATSAPP?.edit ||
              sectionPermissions.SETTINGS_EMAIL?.edit
          ),
          canManageBackups: Boolean(role === Role.SUPER_ADMIN || sectionPermissions.SETTINGS_BACKUPS?.view),
          canViewSecurity: Boolean(role === Role.SUPER_ADMIN || sectionPermissions.SETTINGS_SECURITY?.view),
        },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve settings' });
    }
  }

  /**
   * Update system settings with dynamic section-level RBAC & validation
   */
  static async updateSettings(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const updates: Record<string, unknown> = req.body;
      if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
        res.status(400).json({ success: false, message: 'Invalid settings payload' });
        return;
      }

      // Enforce per-section Edit / Manage Configuration permissions (role + employee overrides)
      if (req.user?.role !== Role.SUPER_ADMIN) {
        const { effective: rolePerms } = await RbacService.getEffectivePermissionsForUser(
          req.user!.userId,
          req.user!.role
        );
        const deniedKeys: string[] = [];

        for (const key of Object.keys(updates)) {
          const modKey = SettingsService.getModuleKeyForSetting(key);
          const perm = rolePerms?.[modKey];
          const canUpdate =
            modKey === 'SETTINGS_BACKUPS'
              ? Boolean(perm?.manage || perm?.edit)
              : Boolean(perm?.edit);

          if (!canUpdate) {
            deniedKeys.push(`${key} (${modKey})`);
          }
        }

        if (deniedKeys.length > 0) {
          res.status(403).json({
            success: false,
            message: `Forbidden: Your role lacks Edit permission for ${deniedKeys.join(', ')}.`,
          });
          return;
        }
      }

      const existingMap = await SettingsService.getRawMap();
      const validation = validateSettingUpdates(updates, existingMap);

      if (!validation.valid) {
        res.status(400).json({
          success: false,
          message: Object.values(validation.errors)[0] || 'Validation failed',
          errors: validation.errors,
        });
        return;
      }

      const { changedKeys, previousSnapshot, nextSnapshot } = await SettingsService.updateSettings(
        validation.normalized,
        req.user!.userId
      );

      if (changedKeys.length > 0) {
        await logAudit(
          req,
          'UPDATE',
          'SYSTEM_SETTINGS',
          undefined,
          previousSnapshot,
          nextSnapshot
        );
      }

      const { settings, secretFlags } = await SettingsService.getSettingsForRole(
        req.user?.role,
        req.user?.userId
      );

      res.json({
        success: true,
        message: 'System settings saved successfully',
        data: settings,
        secretFlags,
        changedKeys,
      });
    } catch (error: any) {
      console.error('Update settings error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to update settings' });
    }
  }

  /**
   * Upload Company Logo, Digital Signature, or Company Stamp
   */
  static async uploadBrandAsset(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const assetType = String(req.params.assetType || '').toLowerCase() as BrandAssetType;
      if (!['logo', 'signature', 'stamp'].includes(assetType)) {
        res.status(400).json({ success: false, message: 'Invalid brand asset type. Use logo, signature, or stamp.' });
        return;
      }

      if (!req.file) {
        res.status(400).json({ success: false, message: 'Image file is required.' });
        return;
      }

      const settingKey = BRAND_ASSET_SETTING_KEY[assetType];
      const existing = await prisma.systemSetting.findUnique({ where: { key: settingKey } });

      const storedFilename = saveBrandAssetFile(assetType, req.file);

      // Delete older custom asset file if present
      if (existing?.value) {
        const oldPath = resolveBrandAssetDiskPath(existing.value);
        if (oldPath && fs.existsSync(oldPath)) {
          try {
            fs.unlinkSync(oldPath);
          } catch {
            // ignore cleanup failure
          }
        }
      }

      await prisma.systemSetting.upsert({
        where: { key: settingKey },
        update: {
          value: storedFilename,
          updatedById: req.user!.userId,
        },
        create: {
          key: settingKey,
          value: storedFilename,
          category: 'BRAND',
          isPublic: assetType === 'logo',
          updatedById: req.user!.userId,
        },
      });

      await logAudit(req, 'UPLOAD_BRAND_ASSET', 'BRAND_ASSET', assetType, null, {
        assetType,
        originalName: req.file.originalname,
        size: req.file.size,
      });

      res.json({
        success: true,
        message: `${assetType.charAt(0).toUpperCase() + assetType.slice(1)} uploaded successfully`,
        data: {
          assetType,
          filename: storedFilename,
          url: `/api/settings/brand-assets/${assetType}?v=${Date.now()}`,
        },
      });
    } catch (error: any) {
      console.error('Upload brand asset error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to upload brand asset' });
    }
  }

  /**
   * Serve uploaded brand asset or default logo fallback
   */
  static async getBrandAsset(req: Request, res: Response): Promise<void> {
    try {
      const assetType = String(req.params.assetType || '').toLowerCase() as BrandAssetType;
      if (!['logo', 'signature', 'stamp'].includes(assetType)) {
        res.status(400).json({ success: false, message: 'Invalid brand asset type' });
        return;
      }

      const settingKey = BRAND_ASSET_SETTING_KEY[assetType];
      const setting = await prisma.systemSetting.findUnique({ where: { key: settingKey } });
      const diskPath = resolveBrandAssetDiskPath(setting?.value);

      if (diskPath && fs.existsSync(diskPath)) {
        res.setHeader('Cache-Control', 'no-store');
        res.sendFile(diskPath);
        return;
      }

      if (assetType === 'logo') {
        const fallbackPaths = [
          path.resolve(__dirname, '../../../brand-assets/codesseven-logo.jpg'),
          path.resolve(__dirname, '../../brand-assets/codesseven-logo.jpg'),
        ];
        for (const p of fallbackPaths) {
          if (fs.existsSync(p)) {
            res.sendFile(p);
            return;
          }
        }
      }

      res.status(404).json({ success: false, message: `No custom ${assetType} uploaded` });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to serve brand asset' });
    }
  }

  /**
   * Remove custom uploaded brand asset
   */
  static async deleteBrandAsset(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const assetType = String(req.params.assetType || '').toLowerCase() as BrandAssetType;
      if (!['logo', 'signature', 'stamp'].includes(assetType)) {
        res.status(400).json({ success: false, message: 'Invalid brand asset type' });
        return;
      }

      const settingKey = BRAND_ASSET_SETTING_KEY[assetType];
      const existing = await prisma.systemSetting.findUnique({ where: { key: settingKey } });

      if (existing?.value) {
        const oldPath = resolveBrandAssetDiskPath(existing.value);
        if (oldPath && fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
        await prisma.systemSetting.update({
          where: { key: settingKey },
          data: { value: '', updatedById: req.user!.userId },
        });
      }

      await logAudit(req, 'DELETE_BRAND_ASSET', 'BRAND_ASSET', assetType, null, { assetType });

      res.json({ success: true, message: `${assetType} removed` });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to remove brand asset' });
    }
  }

  /**
   * Test WhatsApp Cloud API Connection (Super Admin Only)
   */
  static async testWhatsAppConnection(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const result = await WhatsAppService.testConnection();
      await logAudit(req, 'TEST_WHATSAPP_CONNECTION', 'SYSTEM_SETTINGS', undefined, null, {
        status: result.status,
        success: result.success,
      });

      res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
      res.status(500).json({ success: false, status: 'ERROR', message: error.message || 'Connection test failed' });
    }
  }

  /**
   * Test SMTP Email Configuration (Super Admin Only)
   */
  static async testEmailConnection(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const to = String(req.body?.to || '').trim();
      if (!to) {
        res.status(400).json({ success: false, message: 'Test recipient email address is required.' });
        return;
      }

      const result = await EmailService.testSmtpConnection(to, req.user!.userId);
      await logAudit(req, 'TEST_SMTP_EMAIL', 'SYSTEM_SETTINGS', undefined, null, {
        recipient: to,
        success: result.success,
      });

      res.status(result.success ? 200 : 400).json(result);
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'SMTP test failed' });
    }
  }

  // ─── Backup & Recovery Endpoints (Super Admin Only) ─────────────────────────

  static async listBackups(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const [backups, logs, config] = await Promise.all([
        BackupService.listBackups(),
        BackupService.listOperationLogs(60),
        SettingsService.getBackupConfig(),
      ]);

      res.json({
        success: true,
        data: backups,
        logs,
        config,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to list backups' });
    }
  }

  static async createBackup(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const backupType = (req.body?.backupType === 'WEEKLY_AUTO' || req.body?.backupType === 'DAILY_AUTO')
        ? req.body.backupType
        : 'MANUAL';

      const result = await BackupService.createBackup({
        backupType,
        createdById: req.user?.userId,
        ipAddress: extractClientIp(req),
      });

      await logAudit(req, 'CREATE_BACKUP', 'DATABASE_BACKUP', result.filename, null, {
        filename: result.filename,
        sizeBytes: result.sizeBytes,
        checksum: result.checksum,
        verificationStatus: result.verificationStatus,
      });

      res.json({
        success: true,
        message: `Database backup created (${result.filename})`,
        data: result,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Backup failed' });
    }
  }

  static async verifyBackup(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { filename } = req.params;
      const result = await BackupService.verifyBackup(
        filename,
        req.user?.userId,
        extractClientIp(req)
      );

      await logAudit(req, 'VERIFY_BACKUP', 'DATABASE_BACKUP', filename, null, {
        verified: result.verified,
        verificationStatus: result.verificationStatus,
        error: result.error || null,
      });

      res.status(result.verified ? 200 : 400).json({
        success: result.verified,
        message: result.verified
          ? `Backup ${filename} passed SHA-256 and relational integrity verification.`
          : `Integrity check failed: ${result.error}`,
        data: result,
      });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message || 'Verification failed' });
    }
  }

  static async downloadBackup(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { filename } = req.params;
      const fullPath = resolveSafeBackupPath(filename);
      if (!fs.existsSync(fullPath)) {
        res.status(404).json({ success: false, message: 'Backup file not found' });
        return;
      }

      await BackupService.logDownload(filename, req.user?.userId, extractClientIp(req));
      await logAudit(req, 'DOWNLOAD_BACKUP', 'DATABASE_BACKUP', path.basename(filename));

      res.download(fullPath, path.basename(filename));
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message || 'Download failed' });
    }
  }

  static async restoreBackup(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { filename } = req.params;
      const { confirmPhrase, createPreRestoreBackup = true } = req.body || {};

      if (String(confirmPhrase || '').trim().toUpperCase() !== 'RESTORE') {
        res.status(400).json({
          success: false,
          message: 'Confirmation phrase "RESTORE" is required before restoring the database.',
        });
        return;
      }

      const result = await BackupService.restoreBackup(filename, {
        createPreRestoreBackup: Boolean(createPreRestoreBackup),
        performedById: req.user?.userId,
        ipAddress: extractClientIp(req),
      });

      await logAudit(req, 'RESTORE_BACKUP', 'DATABASE_BACKUP', filename, null, {
        restoredFilename: result.restoredFilename,
        preRestoreBackup: result.preRestoreBackup,
      });

      res.json({
        success: true,
        message: `Database restored successfully from ${result.restoredFilename}`,
        data: result,
      });
    } catch (error: any) {
      console.error('Restore backup error:', error);
      res.status(400).json({ success: false, message: error.message || 'Restore failed' });
    }
  }

  static async deleteBackup(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { filename } = req.params;
      const result = await BackupService.deleteBackup(
        filename,
        req.user?.userId,
        extractClientIp(req)
      );

      await logAudit(req, 'DELETE_BACKUP', 'DATABASE_BACKUP', filename);

      res.json({
        success: true,
        message: `Backup ${result.filename} deleted.`,
        data: result,
      });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message || 'Delete failed' });
    }
  }

  static async pruneBackups(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const cfg = await SettingsService.getBackupConfig();
      const prunedCount = await BackupService.pruneExpiredBackups(cfg.retentionDays, cfg.maxCount);
      await logAudit(req, 'PRUNE_BACKUPS', 'DATABASE_BACKUP', undefined, null, { prunedCount });
      res.json({
        success: true,
        message: `Pruned ${prunedCount} expired backup(s) per retention policy.`,
        data: { prunedCount },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to prune backups' });
    }
  }
}
