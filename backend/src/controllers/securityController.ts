import { Response } from 'express';
import { Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { logAudit, sanitizeStoredJsonString } from '../middleware/auditMiddleware';
import { parseUserAgentSummary } from './auditController';
import { AutoDatabaseManager } from '../services/autoDatabaseManager';
import { BackupService } from '../services/backupService';
import { SettingsService } from '../services/settingsService';
import { AuthService } from '../services/authService';
import {
  buildOtpAuthUri,
  decryptSecret,
  encryptSecret,
  generateBackupCodes,
  generateBase32Secret,
  verifyTotpToken,
} from '../utils/cryptoUtil';

export class SecurityController {
  /**
   * Comprehensive Security & System Monitoring Overview (Super Admin Only)
   */
  static async getSecurityOverview(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

      let dbDiagnostics: any = null;
      let dbConnected = false;
      let pgVersion = 'PostgreSQL';
      let activeDbConnections = 0;

      try {
        dbDiagnostics = await AutoDatabaseManager.getDatabaseDiagnostics();
        dbConnected = true;

        const [verRows, connRows] = (await Promise.all([
          prisma.$queryRaw`SELECT version() as version`,
          prisma.$queryRaw`SELECT COUNT(*)::int as active_connections FROM pg_stat_activity WHERE datname = current_database()`,
        ])) as [any[], any[]];
        pgVersion = verRows?.[0]?.version?.split(' ').slice(0, 2).join(' ') || 'PostgreSQL 18';
        activeDbConnections = Number(connRows?.[0]?.active_connections || 0);
      } catch (dbErr: any) {
        dbDiagnostics = { status: 'error', error: dbErr.message };
      }

      const [
        backups,
        activeTokens,
        failedLogins,
        configChanges,
        adminLogs,
        adminUsers2fa,
        currentUser,
        securityPolicy,
      ] = await Promise.all([
        BackupService.listBackups(),
        prisma.refreshToken.findMany({
          where: { revoked: false, expiresAt: { gt: new Date() } },
          include: {
            user: {
              select: { id: true, employeeId: true, name: true, email: true, role: true, isActive: true },
            },
          },
          orderBy: { lastUsedAt: 'desc' },
          take: 100,
        }),
        prisma.auditLog.findMany({
          where: {
            createdAt: { gte: since7d },
            action: { in: ['LOGIN_FAILED', 'LOGIN_BLOCKED'] },
          },
          include: {
            user: { select: { id: true, name: true, email: true, role: true, employeeId: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
        prisma.auditLog.findMany({
          where: {
            entity: {
              in: ['SYSTEM_SETTINGS', 'SETTINGS', 'BRAND_ASSET', 'DATABASE_BACKUP', 'DATABASE', 'SECURITY_POLICY', 'TWO_FACTOR'],
            },
          },
          include: {
            user: { select: { id: true, name: true, email: true, role: true, employeeId: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
        prisma.auditLog.findMany({
          where: {
            user: { is: { role: { in: [Role.SUPER_ADMIN, Role.ADMIN] } } },
          },
          include: {
            user: { select: { id: true, name: true, email: true, role: true, employeeId: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
        prisma.user.findMany({
          where: { role: { in: [Role.SUPER_ADMIN, Role.ADMIN] }, isActive: true },
          select: { id: true, employeeId: true, name: true, email: true, role: true, twoFactorEnabled: true, twoFactorMethod: true },
          orderBy: { role: 'asc' },
        }),
        prisma.user.findUnique({
          where: { id: req.user!.userId },
          select: { id: true, email: true, name: true, twoFactorEnabled: true, twoFactorMethod: true },
        }),
        SettingsService.getSecurityPolicy(),
      ]);

      const failedLast24h = failedLogins.filter((l) => new Date(l.createdAt) >= since24h);
      const memUsage = process.memoryUsage();
      const latestBackup = backups[0] || null;

      res.json({
        success: true,
        data: {
          apiHealth: {
            status: 'healthy',
            uptimeSeconds: Math.floor(process.uptime()),
            memoryRssMb: Math.round((memUsage.rss / (1024 * 1024)) * 10) / 10,
            heapUsedMb: Math.round((memUsage.heapUsed / (1024 * 1024)) * 10) / 10,
            nodeVersion: process.version,
            environment: process.env.NODE_ENV || 'development',
            timestamp: new Date().toISOString(),
          },
          databaseHealth: {
            connected: dbConnected,
            status: dbConnected ? 'connected' : 'disconnected',
            engine: pgVersion,
            latencyMs: dbDiagnostics?.latencyMs || null,
            activeConnections: activeDbConnections,
            totalRecords: dbDiagnostics?.totalRecords || null,
          },
          lastBackupStatus: latestBackup
            ? {
                filename: latestBackup.filename,
                createdAt: latestBackup.createdAt,
                sizeBytes: latestBackup.sizeBytes,
                backupType: latestBackup.backupType,
                verificationStatus: latestBackup.verificationStatus,
                verifiedAt: latestBackup.verifiedAt,
                totalBackups: backups.length,
              }
            : null,
          activeSessions: activeTokens.map((t) => ({
            id: t.id,
            userId: t.userId,
            user: t.user,
            ipAddress: t.ipAddress || 'Unknown',
            userAgent: t.userAgent || 'Unknown',
            device: parseUserAgentSummary(t.userAgent),
            createdAt: t.createdAt,
            lastUsedAt: t.lastUsedAt,
            expiresAt: t.expiresAt,
          })),
          twoFactor: {
            currentUser: currentUser || null,
            policy: securityPolicy,
            adminUsers: adminUsers2fa,
          },
          failedLogins: {
            count24h: failedLast24h.length,
            count7d: failedLogins.length,
            events: failedLogins.map((l) => ({
              ...l,
              oldValues: sanitizeStoredJsonString(l.oldValues),
              newValues: sanitizeStoredJsonString(l.newValues),
              device: parseUserAgentSummary(l.userAgent),
            })),
          },
          configChangeHistory: configChanges.map((l) => ({
            ...l,
            oldValues: sanitizeStoredJsonString(l.oldValues),
            newValues: sanitizeStoredJsonString(l.newValues),
            device: parseUserAgentSummary(l.userAgent),
          })),
          adminActivityLogs: adminLogs.map((l) => ({
            ...l,
            oldValues: sanitizeStoredJsonString(l.oldValues),
            newValues: sanitizeStoredJsonString(l.newValues),
            device: parseUserAgentSummary(l.userAgent),
          })),
        },
      });
    } catch (error: any) {
      console.error('Security overview error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve security monitoring overview' });
    }
  }

  /**
   * Revoke a specific active refresh token session
   */
  static async revokeSession(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { sessionId } = req.params;
      const existing = await prisma.refreshToken.findUnique({
        where: { id: sessionId },
        include: { user: { select: { email: true, name: true } } },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Session not found' });
        return;
      }

      await prisma.refreshToken.update({
        where: { id: sessionId },
        data: { revoked: true },
      });

      await logAudit(req, 'REVOKE_SESSION', 'SECURITY_POLICY', sessionId, null, {
        targetUserId: existing.userId,
        targetEmail: existing.user.email,
        ipAddress: existing.ipAddress,
      });

      res.json({ success: true, message: `Session for ${existing.user.name} revoked successfully.` });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to revoke session' });
    }
  }

  /**
   * Revoke all active sessions (optionally keeping the caller's current refresh token)
   */
  static async revokeAllSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { keepRefreshToken, targetUserId } = req.body || {};

      const where: any = { revoked: false };
      if (targetUserId) {
        where.userId = String(targetUserId);
      }
      if (keepRefreshToken) {
        where.token = { not: String(keepRefreshToken) };
      }

      const result = await prisma.refreshToken.updateMany({
        where,
        data: { revoked: true },
      });

      await logAudit(req, 'REVOKE_ALL_SESSIONS', 'SECURITY_POLICY', targetUserId || undefined, null, {
        revokedCount: result.count,
      });

      res.json({ success: true, message: `Revoked ${result.count} active session(s).`, revokedCount: result.count });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to revoke sessions' });
    }
  }

  /**
   * Initialize TOTP 2FA setup for current Super Admin
   */
  static async setupTwoFactor(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
      if (!user) {
        res.status(404).json({ success: false, message: 'User not found' });
        return;
      }

      const secret = generateBase32Secret(20);
      const encryptedSecret = encryptSecret(secret);
      const otpauthUri = buildOtpAuthUri(user.email, secret, 'CodesSeven CRM');

      await prisma.user.update({
        where: { id: user.id },
        data: {
          twoFactorSecret: encryptedSecret,
          twoFactorMethod: 'TOTP',
        },
      });

      res.json({
        success: true,
        data: {
          secret,
          otpauthUri,
          issuer: 'CodesSeven CRM',
          accountEmail: user.email,
        },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to initialize 2FA setup' });
    }
  }

  /**
   * Verify 6-digit TOTP token and activate 2FA + generate one-time backup codes
   */
  static async verifyAndEnableTwoFactor(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { code } = req.body;
      if (!code) {
        res.status(400).json({ success: false, message: '6-digit verification code is required.' });
        return;
      }

      const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
      if (!user || !user.twoFactorSecret) {
        res.status(400).json({ success: false, message: '2FA setup has not been initialized yet.' });
        return;
      }

      const plainSecret = decryptSecret(user.twoFactorSecret);
      if (!verifyTotpToken(plainSecret, String(code))) {
        res.status(400).json({ success: false, message: 'Invalid verification code. Please check your authenticator app time and try again.' });
        return;
      }

      const backup = generateBackupCodes(8);

      await prisma.user.update({
        where: { id: user.id },
        data: {
          twoFactorEnabled: true,
          twoFactorMethod: 'TOTP',
          twoFactorBackupCodes: JSON.stringify(backup.hashed),
        },
      });

      await logAudit(req, 'ENABLE_2FA', 'TWO_FACTOR', user.id, null, {
        email: user.email,
        method: 'TOTP',
      });

      res.json({
        success: true,
        message: 'Two-Factor Authentication enabled successfully.',
        data: {
          twoFactorEnabled: true,
          backupCodes: backup.plain,
        },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to enable 2FA' });
    }
  }

  /**
   * Disable 2FA after confirming current password
   */
  static async disableTwoFactor(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { password } = req.body;
      if (!password) {
        res.status(400).json({ success: false, message: 'Current password is required to disable 2FA.' });
        return;
      }

      const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
      if (!user) {
        res.status(404).json({ success: false, message: 'User not found' });
        return;
      }

      const match = await AuthService.verifyPassword(String(password), user.passwordHash);
      if (!match) {
        res.status(401).json({ success: false, message: 'Incorrect password.' });
        return;
      }

      await prisma.user.update({
        where: { id: user.id },
        data: {
          twoFactorEnabled: false,
          twoFactorSecret: null,
          twoFactorBackupCodes: null,
        },
      });

      await logAudit(req, 'DISABLE_2FA', 'TWO_FACTOR', user.id, null, {
        email: user.email,
      });

      res.json({ success: true, message: 'Two-Factor Authentication has been disabled.' });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to disable 2FA' });
    }
  }
}
