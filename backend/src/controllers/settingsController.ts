import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { BackupService } from '../services/backupService';
import { logAudit } from '../middleware/auditMiddleware';

export class SettingsController {
  static async getSettings(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const isSuperOrAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';

      const settings = await prisma.systemSetting.findMany({
        where: isSuperOrAdmin ? {} : { isPublic: true },
        orderBy: { key: 'asc' },
      });

      const settingsMap: Record<string, string> = {};
      settings.forEach((s) => {
        settingsMap[s.key] = s.value;
      });

      res.json({ success: true, data: settingsMap, raw: settings });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve settings' });
    }
  }

  static async updateSettings(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const updates: Record<string, string> = req.body;

      for (const [key, value] of Object.entries(updates)) {
        await prisma.systemSetting.upsert({
          where: { key },
          update: { value: String(value) },
          create: { key, value: String(value) },
        });
      }

      await logAudit(req, 'UPDATE', 'SYSTEM_SETTINGS', undefined, null, updates);

      res.json({ success: true, message: 'Settings updated successfully' });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update settings' });
    }
  }

  static async listBackups(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const backups = BackupService.listBackups();
      res.json({ success: true, data: backups });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to list backups' });
    }
  }

  static async createBackup(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const result = await BackupService.createBackup();
      await logAudit(req, 'CREATE_BACKUP', 'DATABASE', undefined, null, result);
      res.json({
        success: true,
        message: `Database backup created (${result.filename})`,
        data: result,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Backup failed' });
    }
  }
}
