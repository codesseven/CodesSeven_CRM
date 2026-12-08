import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { prisma } from '../config/prisma';
import { AutoDatabaseManager } from './autoDatabaseManager';
import { RbacService } from './rbacService';

export const BACKUP_DIR = path.resolve(__dirname, '../../backups');
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

export type BackupType = 'MANUAL' | 'DAILY_AUTO' | 'WEEKLY_AUTO' | 'PRE_RESTORE';

const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9_.-]+\.(json|sql)$/;
const REQUIRED_SNAPSHOT_KEYS = [
  'users',
  'industries',
  'services',
  'leads',
  'clients',
  'invoices',
  'payments',
  'projects',
  'settings',
] as const;

export function resolveSafeBackupPath(filename: string): string {
  const base = path.basename(String(filename || '').trim());
  if (!base || !SAFE_FILENAME_REGEX.test(base)) {
    throw new Error('Invalid backup filename');
  }
  const fullPath = path.resolve(BACKUP_DIR, base);
  if (!fullPath.startsWith(BACKUP_DIR + path.sep)) {
    throw new Error('Access denied: invalid backup path');
  }
  return fullPath;
}

export class BackupService {
  private static async recordOperationLog(params: {
    action: string;
    filename?: string;
    status?: 'SUCCESS' | 'FAILED';
    details?: string;
    performedById?: string;
    ipAddress?: string;
  }): Promise<void> {
    try {
      await prisma.backupOperationLog.create({
        data: {
          action: params.action,
          filename: params.filename || null,
          status: params.status || 'SUCCESS',
          details: params.details || null,
          performedById: params.performedById || null,
          ipAddress: params.ipAddress || null,
        },
      });
    } catch (err) {
      console.warn('[BackupService] Failed to write backup operation log:', err);
    }
  }

  /**
   * Create complete relational PostgreSQL JSON snapshot with SHA-256 integrity manifest,
   * then automatically run integrity verification before marking Verified.
   */
  static async createBackup(options: {
    backupType?: BackupType;
    createdById?: string;
    ipAddress?: string;
  } = {}): Promise<{
    success: boolean;
    filename: string;
    sizeBytes: number;
    checksum: string;
    verificationStatus: string;
    recordCounts: Record<string, number>;
    createdAt: Date;
  }> {
    const backupType: BackupType = options.backupType || 'MANUAL';
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const prefix =
      backupType === 'DAILY_AUTO'
        ? 'codesseven_daily'
        : backupType === 'WEEKLY_AUTO'
        ? 'codesseven_weekly'
        : backupType === 'PRE_RESTORE'
        ? 'codesseven_prerestore'
        : 'codesseven_backup';
    const filename = `${prefix}_${timestamp}.json`;
    const filepath = resolveSafeBackupPath(filename);

    try {
      const [
        sequenceTrackers,
        users,
        employeeProfiles,
        industries,
        services,
        dropdowns,
        templates,
        leads,
        leadActivities,
        marketResearches,
        clients,
        followUps,
        tasks,
        taskAssignments,
        taskActivities,
        proposals,
        quotations,
        quotationItems,
        quotationRevisions,
        approvalLogs,
        invoices,
        invoiceItems,
        invoiceAdjustments,
        payments,
        paymentReminders,
        recurringInvoices,
        bankTransactions,
        projects,
        projectMembers,
        projectMilestones,
        projectMilestoneAssignees,
        projectExpenses,
        documents,
        supportTickets,
        communicationLogs,
        notifications,
        settings,
      ] = await Promise.all([
        prisma.sequenceTracker.findMany(),
        prisma.user.findMany(),
        prisma.employeeProfile.findMany(),
        prisma.industry.findMany(),
        prisma.serviceCatalog.findMany(),
        prisma.dropdownOption.findMany(),
        prisma.documentTemplate.findMany(),
        prisma.lead.findMany(),
        prisma.leadActivity.findMany(),
        prisma.marketResearch.findMany(),
        prisma.client.findMany(),
        prisma.followUp.findMany(),
        prisma.task.findMany(),
        prisma.taskAssignment.findMany(),
        prisma.taskActivity.findMany(),
        prisma.proposal.findMany(),
        prisma.quotation.findMany(),
        prisma.quotationItem.findMany(),
        prisma.quotationRevision.findMany(),
        prisma.approvalLog.findMany(),
        prisma.invoice.findMany(),
        prisma.invoiceItem.findMany(),
        prisma.invoiceAdjustment.findMany(),
        prisma.payment.findMany(),
        prisma.paymentReminder.findMany(),
        prisma.recurringInvoice.findMany(),
        prisma.bankTransaction.findMany(),
        prisma.project.findMany(),
        prisma.projectMember.findMany(),
        prisma.projectMilestone.findMany(),
        prisma.projectMilestoneAssignee.findMany(),
        prisma.projectExpense.findMany(),
        prisma.document.findMany(),
        prisma.supportTicket.findMany(),
        prisma.communicationLog.findMany(),
        prisma.notification.findMany(),
        prisma.systemSetting.findMany(),
      ]);

      const data = {
        sequenceTrackers,
        users,
        employeeProfiles,
        industries,
        services,
        dropdowns,
        templates,
        leads,
        leadActivities,
        marketResearches,
        clients,
        followUps,
        tasks,
        taskAssignments,
        taskActivities,
        proposals,
        quotations,
        quotationItems,
        quotationRevisions,
        approvalLogs,
        invoices,
        invoiceItems,
        invoiceAdjustments,
        payments,
        paymentReminders,
        recurringInvoices,
        bankTransactions,
        projects,
        projectMembers,
        projectMilestones,
        projectMilestoneAssignees,
        projectExpenses,
        documents,
        supportTickets,
        communicationLogs,
        notifications,
        settings,
      };

      const recordCounts: Record<string, number> = {};
      for (const [k, arr] of Object.entries(data)) {
        recordCounts[k] = Array.isArray(arr) ? arr.length : 0;
      }

      const serializedData = JSON.stringify(data);
      const sha256 = crypto.createHash('sha256').update(serializedData).digest('hex');

      const snapshotEnvelope = {
        _meta: {
          version: '2.0.0',
          backupType,
          createdAt: new Date().toISOString(),
          tables: Object.keys(data),
          recordCounts,
          sha256,
        },
        data,
      };

      fs.writeFileSync(filepath, JSON.stringify(snapshotEnvelope, null, 2), 'utf-8');
      const stats = fs.statSync(filepath);

      await prisma.backupRecord.create({
        data: {
          filename,
          backupType,
          sizeBytes: stats.size,
          checksum: sha256,
          verificationStatus: 'UNVERIFIED',
          recordCounts,
          schemaVersion: '2.0.0',
          createdById: options.createdById || null,
        },
      });

      await this.recordOperationLog({
        action: 'CREATE',
        filename,
        status: 'SUCCESS',
        details: `Created ${backupType} snapshot (${(stats.size / 1024).toFixed(1)} KB, ${Object.values(recordCounts).reduce((a, b) => a + b, 0)} records)`,
        performedById: options.createdById,
        ipAddress: options.ipAddress,
      });

      // Perform real integrity verification before returning Verified status
      const verifyResult = await this.verifyBackup(filename, options.createdById, options.ipAddress);

      return {
        success: true,
        filename,
        sizeBytes: stats.size,
        checksum: sha256,
        verificationStatus: verifyResult.verificationStatus,
        recordCounts,
        createdAt: stats.mtime,
      };
    } catch (error: any) {
      await this.recordOperationLog({
        action: 'CREATE',
        filename,
        status: 'FAILED',
        details: error?.message || 'Backup creation failed',
        performedById: options.createdById,
        ipAddress: options.ipAddress,
      });
      throw error;
    }
  }

  /**
   * Perform actual cryptographic SHA-256 + structural + referential integrity check on a backup file.
   * Never marks a backup as VERIFIED unless every check succeeds.
   */
  static async verifyBackup(
    filename: string,
    performedById?: string,
    ipAddress?: string
  ): Promise<{
    verified: boolean;
    verificationStatus: 'VERIFIED' | 'FAILED';
    checksum?: string;
    error?: string;
    recordCounts?: Record<string, number>;
    verifiedAt?: Date;
  }> {
    const safeFilename = path.basename(String(filename || ''));
    let filepath: string;

    try {
      filepath = resolveSafeBackupPath(safeFilename);
    } catch (err: any) {
      return { verified: false, verificationStatus: 'FAILED', error: err.message };
    }

    if (!fs.existsSync(filepath)) {
      await prisma.backupRecord.updateMany({
        where: { filename: safeFilename },
        data: { verificationStatus: 'FAILED', verificationError: 'Backup file missing from disk' },
      });
      await this.recordOperationLog({
        action: 'VERIFY',
        filename: safeFilename,
        status: 'FAILED',
        details: 'Backup file missing from disk',
        performedById,
        ipAddress,
      });
      return { verified: false, verificationStatus: 'FAILED', error: 'Backup file not found on disk.' };
    }

    try {
      const raw = fs.readFileSync(filepath, 'utf-8');
      if (!raw.trim()) {
        throw new Error('Backup file is empty.');
      }

      const parsed = JSON.parse(raw);

      if (!parsed._meta || !parsed.data || typeof parsed._meta.sha256 !== 'string') {
        throw new Error('Snapshot lacks v2.0.0 cryptographic _meta.sha256 integrity manifest.');
      }

      const expectedHash = String(parsed._meta.sha256).trim().toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(expectedHash)) {
        throw new Error('Invalid SHA-256 digest format in backup metadata.');
      }

      const computedHash = crypto
        .createHash('sha256')
        .update(JSON.stringify(parsed.data))
        .digest('hex');

      const hashMatches = crypto.timingSafeEqual(
        Buffer.from(expectedHash, 'hex'),
        Buffer.from(computedHash, 'hex')
      );

      if (!hashMatches) {
        throw new Error('SHA-256 checksum mismatch: backup file may be corrupted or tampered with.');
      }

      // Structural validation of required relational arrays
      for (const reqKey of REQUIRED_SNAPSHOT_KEYS) {
        if (!Array.isArray(parsed.data[reqKey])) {
          throw new Error(`Missing or invalid required table "${reqKey}" in snapshot.`);
        }
      }

      // Referential integrity checks inside snapshot
      const clientIds = new Set((parsed.data.clients || []).map((c: any) => c.id));
      const quotationIds = new Set((parsed.data.quotations || []).map((q: any) => q.id));
      const invoiceIds = new Set((parsed.data.invoices || []).map((i: any) => i.id));

      for (const inv of parsed.data.invoices || []) {
        if (!clientIds.has(inv.clientId)) {
          throw new Error(`Referential check failed: Invoice ${inv.invoiceId || inv.id} references missing client ${inv.clientId}.`);
        }
      }
      for (const item of parsed.data.quotationItems || []) {
        if (!quotationIds.has(item.quotationId)) {
          throw new Error(`Referential check failed: QuotationItem ${item.id} references missing quotation ${item.quotationId}.`);
        }
      }
      for (const item of parsed.data.invoiceItems || []) {
        if (!invoiceIds.has(item.invoiceId)) {
          throw new Error(`Referential check failed: InvoiceItem ${item.id} references missing invoice ${item.invoiceId}.`);
        }
      }
      for (const pay of parsed.data.payments || []) {
        if (!invoiceIds.has(pay.invoiceId) || !clientIds.has(pay.clientId)) {
          throw new Error(`Referential check failed: Payment ${pay.paymentId || pay.id} references missing invoice/client.`);
        }
      }

      const recordCounts: Record<string, number> = {};
      for (const [k, arr] of Object.entries(parsed.data)) {
        recordCounts[k] = Array.isArray(arr) ? arr.length : 0;
      }

      const verifiedAt = new Date();
      const stats = fs.statSync(filepath);

      await prisma.backupRecord.upsert({
        where: { filename: safeFilename },
        update: {
          sizeBytes: stats.size,
          checksum: computedHash,
          verificationStatus: 'VERIFIED',
          verificationError: null,
          verifiedAt,
          recordCounts,
        },
        create: {
          filename: safeFilename,
          backupType: parsed._meta.backupType || 'MANUAL',
          sizeBytes: stats.size,
          checksum: computedHash,
          verificationStatus: 'VERIFIED',
          verificationError: null,
          verifiedAt,
          recordCounts,
          schemaVersion: parsed._meta.version || '2.0.0',
        },
      });

      await this.recordOperationLog({
        action: 'VERIFY',
        filename: safeFilename,
        status: 'SUCCESS',
        details: `SHA-256 (${computedHash.slice(0, 12)}...) and relational integrity verified.`,
        performedById,
        ipAddress,
      });

      return {
        verified: true,
        verificationStatus: 'VERIFIED',
        checksum: computedHash,
        recordCounts,
        verifiedAt,
      };
    } catch (error: any) {
      const msg = error?.message || 'Backup verification failed';
      await prisma.backupRecord.upsert({
        where: { filename: safeFilename },
        update: {
          verificationStatus: 'FAILED',
          verificationError: msg,
        },
        create: {
          filename: safeFilename,
          backupType: 'MANUAL',
          sizeBytes: fs.existsSync(filepath) ? fs.statSync(filepath).size : 0,
          verificationStatus: 'FAILED',
          verificationError: msg,
        },
      });

      await this.recordOperationLog({
        action: 'VERIFY',
        filename: safeFilename,
        status: 'FAILED',
        details: msg,
        performedById,
        ipAddress,
      });

      return {
        verified: false,
        verificationStatus: 'FAILED',
        error: msg,
      };
    }
  }

  /**
   * List available backups merged with persisted verification metadata.
   */
  static async listBackups(): Promise<
    Array<{
      filename: string;
      sizeBytes: number;
      createdAt: Date;
      backupType: string;
      verificationStatus: string;
      verificationError: string | null;
      verifiedAt: Date | null;
      checksum: string | null;
      recordCounts: Record<string, number> | null;
    }>
  > {
    if (!fs.existsSync(BACKUP_DIR)) return [];

    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.endsWith('.json') || f.endsWith('.sql'));

    const dbRecords = await prisma.backupRecord.findMany({
      where: { filename: { in: files } },
    });
    const dbMap = new Map(dbRecords.map((r) => [r.filename, r]));

    return files
      .map((f) => {
        const stats = fs.statSync(path.join(BACKUP_DIR, f));
        const rec = dbMap.get(f);
        return {
          filename: f,
          sizeBytes: stats.size,
          createdAt: rec?.createdAt || stats.mtime,
          backupType: rec?.backupType || 'MANUAL',
          verificationStatus: rec?.verificationStatus || 'UNVERIFIED',
          verificationError: rec?.verificationError || null,
          verifiedAt: rec?.verifiedAt || null,
          checksum: rec?.checksum || null,
          recordCounts: (rec?.recordCounts as Record<string, number> | null) || null,
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  /**
   * Restore relational database safely from a verified snapshot inside a transaction.
   */
  static async restoreBackup(
    filename: string,
    options: { createPreRestoreBackup?: boolean; performedById?: string; ipAddress?: string } = {}
  ): Promise<{
    success: boolean;
    restoredFilename: string;
    preRestoreBackup?: string;
    restoredCounts: Record<string, number>;
  }> {
    const safeFilename = path.basename(String(filename || ''));
    const filepath = resolveSafeBackupPath(safeFilename);

    // 1. Always verify integrity first
    const verification = await this.verifyBackup(safeFilename, options.performedById, options.ipAddress);
    if (!verification.verified) {
      throw new Error(
        `Restore aborted: Backup integrity check failed (${verification.error || 'Unverified snapshot'}).`
      );
    }

    // 2. Create pre-restore safety snapshot
    let preRestoreBackup: string | undefined;
    if (options.createPreRestoreBackup !== false) {
      const safety = await this.createBackup({
        backupType: 'PRE_RESTORE',
        createdById: options.performedById,
        ipAddress: options.ipAddress,
      });
      preRestoreBackup = safety.filename;
    }

    const parsed = JSON.parse(fs.readFileSync(filepath, 'utf-8'));
    const d = parsed.data;

    try {
      await prisma.$transaction(
        async (tx) => {
          // Delete child business tables in reverse FK dependency order (keep AuditLog, BackupRecord, BackupOperationLog, RefreshToken intact)
          await tx.notification.deleteMany();
          await tx.communicationLog.deleteMany();
          await tx.supportTicket.deleteMany();
          await tx.document.deleteMany();
          await tx.payment.deleteMany();
          await tx.paymentReminder.deleteMany();
          await tx.invoiceAdjustment.deleteMany();
          await tx.invoiceItem.deleteMany();
          await tx.approvalLog.deleteMany();
          await tx.activity.deleteMany();
          await tx.taskActivity.deleteMany();
          await tx.taskAttachment.deleteMany();
          await tx.taskAssignment.deleteMany();
          await tx.task.deleteMany();
          await tx.projectMilestoneAssignee.deleteMany();
          await tx.projectExpense.deleteMany();
          await tx.projectMilestone.deleteMany();
          await tx.projectMember.deleteMany();
          await tx.invoice.deleteMany();
          await tx.quotationRevision.deleteMany();
          await tx.quotationItem.deleteMany();
          await tx.quotation.deleteMany();
          await tx.proposal.deleteMany();
          await tx.project.deleteMany();
          await tx.followUp.deleteMany();
          await tx.leadActivity.deleteMany();
          await tx.recurringInvoice.deleteMany();
          await tx.lead.deleteMany();
          await tx.marketResearch.deleteMany();
          await tx.client.deleteMany();
          await tx.employeeProfile.deleteMany();
          await tx.serviceCatalog.deleteMany();
          await tx.industry.deleteMany();
          await tx.dropdownOption.deleteMany();
          await tx.documentTemplate.deleteMany();
          await tx.bankTransaction.deleteMany();
          await tx.systemSetting.deleteMany();
          await tx.sequenceTracker.deleteMany();

          // Upsert Users first so existing active sessions & AuditLog FKs remain unbroken
          for (const u of d.users || []) {
            await tx.user.upsert({
              where: { id: u.id },
              update: {
                employeeId: u.employeeId ?? null,
                email: u.email,
                passwordHash: u.passwordHash,
                name: u.name,
                role: u.role,
                phone: u.phone ?? null,
                avatarUrl: u.avatarUrl ?? null,
                isActive: u.isActive ?? true,
                isEmailVerified: u.isEmailVerified ?? false,
                twoFactorEnabled: u.twoFactorEnabled ?? false,
                twoFactorSecret: u.twoFactorSecret ?? null,
                twoFactorMethod: u.twoFactorMethod ?? 'TOTP',
                twoFactorBackupCodes: u.twoFactorBackupCodes ?? null,
                deletedAt: u.deletedAt ? new Date(u.deletedAt) : null,
              },
              create: {
                ...u,
                deletedAt: u.deletedAt ? new Date(u.deletedAt) : null,
                createdAt: u.createdAt ? new Date(u.createdAt) : new Date(),
                updatedAt: u.updatedAt ? new Date(u.updatedAt) : new Date(),
              },
            });
          }

          if (d.sequenceTrackers?.length) await tx.sequenceTracker.createMany({ data: d.sequenceTrackers, skipDuplicates: true });
          if (d.industries?.length) await tx.industry.createMany({ data: d.industries, skipDuplicates: true });
          if (d.services?.length) await tx.serviceCatalog.createMany({ data: d.services, skipDuplicates: true });
          if (d.dropdowns?.length) await tx.dropdownOption.createMany({ data: d.dropdowns, skipDuplicates: true });
          if (d.templates?.length) await tx.documentTemplate.createMany({ data: d.templates, skipDuplicates: true });
          if (d.bankTransactions?.length) await tx.bankTransaction.createMany({ data: d.bankTransactions, skipDuplicates: true });
          if (d.settings?.length) await tx.systemSetting.createMany({ data: d.settings, skipDuplicates: true });
          if (d.employeeProfiles?.length) await tx.employeeProfile.createMany({ data: d.employeeProfiles, skipDuplicates: true });
          if (d.marketResearches?.length) await tx.marketResearch.createMany({ data: d.marketResearches, skipDuplicates: true });
          if (d.leads?.length) await tx.lead.createMany({ data: d.leads, skipDuplicates: true });
          if (d.clients?.length) await tx.client.createMany({ data: d.clients, skipDuplicates: true });
          if (d.recurringInvoices?.length) await tx.recurringInvoice.createMany({ data: d.recurringInvoices, skipDuplicates: true });
          if (d.leadActivities?.length) await tx.leadActivity.createMany({ data: d.leadActivities, skipDuplicates: true });
          if (d.followUps?.length) await tx.followUp.createMany({ data: d.followUps, skipDuplicates: true });
          if (d.projects?.length) await tx.project.createMany({ data: d.projects, skipDuplicates: true });
          if (d.proposals?.length) await tx.proposal.createMany({ data: d.proposals, skipDuplicates: true });
          if (d.projectMembers?.length) await tx.projectMember.createMany({ data: d.projectMembers, skipDuplicates: true });
          if (d.projectMilestones?.length) await tx.projectMilestone.createMany({ data: d.projectMilestones, skipDuplicates: true });
          if (d.projectExpenses?.length) await tx.projectExpense.createMany({ data: d.projectExpenses, skipDuplicates: true });
          if (d.quotations?.length) await tx.quotation.createMany({ data: d.quotations, skipDuplicates: true });
          if (d.quotationItems?.length) await tx.quotationItem.createMany({ data: d.quotationItems, skipDuplicates: true });
          if (d.quotationRevisions?.length) await tx.quotationRevision.createMany({ data: d.quotationRevisions, skipDuplicates: true });
          if (d.projectMilestoneAssignees?.length) await tx.projectMilestoneAssignee.createMany({ data: d.projectMilestoneAssignees, skipDuplicates: true });
          if (d.tasks?.length) await tx.task.createMany({ data: d.tasks, skipDuplicates: true });
          if (d.taskAssignments?.length) await tx.taskAssignment.createMany({ data: d.taskAssignments, skipDuplicates: true });
          if (d.taskActivities?.length) await tx.taskActivity.createMany({ data: d.taskActivities, skipDuplicates: true });
          if (d.invoices?.length) await tx.invoice.createMany({ data: d.invoices, skipDuplicates: true });
          if (d.invoiceItems?.length) await tx.invoiceItem.createMany({ data: d.invoiceItems, skipDuplicates: true });
          if (d.invoiceAdjustments?.length) await tx.invoiceAdjustment.createMany({ data: d.invoiceAdjustments, skipDuplicates: true });
          if (d.paymentReminders?.length) await tx.paymentReminder.createMany({ data: d.paymentReminders, skipDuplicates: true });
          if (d.payments?.length) await tx.payment.createMany({ data: d.payments, skipDuplicates: true });
          if (d.approvalLogs?.length) await tx.approvalLog.createMany({ data: d.approvalLogs, skipDuplicates: true });
          if (d.activities?.length) await tx.activity.createMany({ data: d.activities, skipDuplicates: true });
          if (d.documents?.length) await tx.document.createMany({ data: d.documents, skipDuplicates: true });
          if (d.supportTickets?.length) await tx.supportTicket.createMany({ data: d.supportTickets, skipDuplicates: true });
          if (d.communicationLogs?.length) await tx.communicationLog.createMany({ data: d.communicationLogs, skipDuplicates: true });
          if (d.notifications?.length) await tx.notification.createMany({ data: d.notifications, skipDuplicates: true });
        },
        { timeout: 60000 }
      );

      await AutoDatabaseManager.syncAllSequences();
      RbacService.invalidateCache();

      await this.recordOperationLog({
        action: 'RESTORE',
        filename: safeFilename,
        status: 'SUCCESS',
        details: `Database restored from ${safeFilename}${preRestoreBackup ? ` (Pre-restore snapshot: ${preRestoreBackup})` : ''}`,
        performedById: options.performedById,
        ipAddress: options.ipAddress,
      });

      return {
        success: true,
        restoredFilename: safeFilename,
        preRestoreBackup,
        restoredCounts: verification.recordCounts || {},
      };
    } catch (error: any) {
      await this.recordOperationLog({
        action: 'RESTORE',
        filename: safeFilename,
        status: 'FAILED',
        details: error?.message || 'Restore transaction failed',
        performedById: options.performedById,
        ipAddress: options.ipAddress,
      });
      throw error;
    }
  }

  /**
   * Delete a backup archive from disk and database metadata.
   */
  static async deleteBackup(
    filename: string,
    performedById?: string,
    ipAddress?: string
  ): Promise<{ success: boolean; filename: string }> {
    const safeFilename = path.basename(String(filename || ''));
    const filepath = resolveSafeBackupPath(safeFilename);

    if (!fs.existsSync(filepath)) {
      throw new Error('Backup file not found.');
    }

    fs.unlinkSync(filepath);
    await prisma.backupRecord.deleteMany({ where: { filename: safeFilename } });

    await this.recordOperationLog({
      action: 'DELETE',
      filename: safeFilename,
      status: 'SUCCESS',
      details: `Deleted backup archive ${safeFilename}`,
      performedById,
      ipAddress,
    });

    return { success: true, filename: safeFilename };
  }

  static async logDownload(filename: string, performedById?: string, ipAddress?: string): Promise<void> {
    await this.recordOperationLog({
      action: 'DOWNLOAD',
      filename: path.basename(filename),
      status: 'SUCCESS',
      details: `Downloaded backup archive ${path.basename(filename)}`,
      performedById,
      ipAddress,
    });
  }

  /**
   * Prune backups exceeding retention days or max count policy.
   */
  static async pruneExpiredBackups(retentionDays = 30, maxCount = 50): Promise<number> {
    if (!fs.existsSync(BACKUP_DIR)) return 0;

    const now = Date.now();
    const maxAgeMs = Math.max(1, retentionDays) * 24 * 60 * 60 * 1000;
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.endsWith('.json') || f.endsWith('.sql'))
      .map((f) => {
        const fullPath = path.join(BACKUP_DIR, f);
        return { filename: f, fullPath, mtimeMs: fs.statSync(fullPath).mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    let pruned = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const expiredByAge = now - file.mtimeMs > maxAgeMs;
      const expiredByCount = i >= Math.max(1, maxCount);

      if (expiredByAge || expiredByCount) {
        try {
          fs.unlinkSync(file.fullPath);
          await prisma.backupRecord.deleteMany({ where: { filename: file.filename } });
          await this.recordOperationLog({
            action: 'PRUNE',
            filename: file.filename,
            status: 'SUCCESS',
            details: expiredByAge
              ? `Pruned backup older than ${retentionDays} days`
              : `Pruned backup exceeding max count (${maxCount})`,
          });
          pruned++;
        } catch (err) {
          console.warn(`[BackupService] Failed to prune ${file.filename}:`, err);
        }
      }
    }

    return pruned;
  }

  static async listOperationLogs(limit = 50) {
    return prisma.backupOperationLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(200, Math.max(1, limit)),
    });
  }
}
