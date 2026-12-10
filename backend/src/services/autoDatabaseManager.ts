import { prisma } from '../config/prisma';
import { BackupService } from './backupService';
import { SettingsService } from './settingsService';
import { RbacService } from './rbacService';
import { ClientRbacService } from './clientRbacService';
import { EmployeeDocumentService } from './employeeDocumentService';
import { runRealDataSeed } from '../seed/seedRealData';
import { runRemainingModulesSeed } from '../seed/seedRemainingModules';
import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';

export const SYSTEM_INDUSTRIES = [
  'Hotel', 'Resort', 'Restaurant', 'Cafe', 'School', 'College', 'University',
  'Coaching Institute', 'Hospital', 'Clinic', 'Medical Store', 'Pharmacy',
  'Diagnostic Lab', 'Architecture', 'Interior Design', 'Construction', 'Real Estate',
  'Manufacturing', 'Retail', 'Wholesale', 'IT', 'Software', 'Digital Marketing',
  'Finance', 'Banking', 'Insurance', 'Travel', 'Tourism', 'Transport', 'Logistics',
  'Agriculture', 'Dairy', 'Food Processing', 'Salon', 'Spa', 'Gym', 'Automobile',
  'NGO', 'Government', 'Event Management', 'Security Services', 'Professional Services', 'Other'
];

export class AutoDatabaseManager {
  private static backupIntervalTimer: NodeJS.Timeout | null = null;
  private static isInitialized = false;

  /**
   * Master Entrypoint: Completely automated database lifecycle.
   * Runs on application boot:
   * 1. Auto-connection check with retry resilience
   * 2. Auto-schema creation (Prisma DB Push) if tables are missing
   * 3. Auto-seed authentic production data if DB is unpopulated
   * 4. Auto-sequence synchronization to eliminate ID conflicts
   * 5. Auto-scheduled daily backups with 30-day retention pruning
   */
  static async initialize(): Promise<void> {
    if (this.isInitialized) return;

    console.log('\n====================================================');
    console.log('⚡ CodesSeven Technologies — Auto-Database Supervisor');
    console.log('====================================================');

    // 1. Connection check with retry
    await this.ensureDatabaseConnection();

    // 2. Schema verification & Auto-Push
    await this.ensureDatabaseSchema();

    // 3. Auto-seed if database is empty
    await this.ensureInitialData();

    // 3b. Ensure 43+ master industry categories exist without duplicates
    await this.ensureSystemIndustries();

    // 4. Synchronize atomic sequence trackers
    await this.syncAllSequences();

    // 4b. Ensure default SystemSettings & RBAC policies exist in PostgreSQL
    await SettingsService.ensureDefaultSettings();
    await RbacService.ensureDefaultPolicies();
    await ClientRbacService.ensureDefaultClientPolicies();
    await EmployeeDocumentService.ensureDefaultTemplates();

    // 5. Schedule automated daily & weekly database backups
    await this.startAutoBackupScheduler();

    this.isInitialized = true;
    console.log('🛡️  CodesSeven Auto-Database Supervisor: ACTIVE & HEALTHY\n');
  }

  /**
   * Resilience: Retries connecting to PostgreSQL if DB container is still booting
   */
  static async ensureDatabaseConnection(maxRetries = 15, delayMs = 2000): Promise<void> {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await prisma.$queryRaw`SELECT 1`;
        console.log(`[AutoDB] ✅ PostgreSQL connection established successfully.`);
        return;
      } catch (err: any) {
        console.warn(`[AutoDB] ⏳ Waiting for PostgreSQL (Attempt ${attempt}/${maxRetries})...`);
        if (attempt === maxRetries) {
          console.error(`[AutoDB] ❌ Could not connect to PostgreSQL after ${maxRetries} attempts:`, err.message);
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  /**
   * Auto-Schema: Checks if tables exist; if missing, automatically runs schema push
   */
  static async ensureDatabaseSchema(): Promise<void> {
    try {
      const result: any[] = await prisma.$queryRaw`
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
          AND (LOWER(table_name) = 'user' OR LOWER(table_name) = 'users');
      `;

      if (!result || result.length === 0) {
        console.log('[AutoDB] 🚀 Fresh database detected! Auto-deploying Prisma schema...');
        const cwd = path.resolve(__dirname, '../../');
        execSync('npx prisma db push --skip-generate --accept-data-loss', {
          cwd,
          stdio: 'inherit',
          env: process.env,
        });
        console.log('[AutoDB] ✅ Database schema & relations successfully deployed.');
      } else {
        console.log('[AutoDB] ✅ Database schema verified.');
      }
    } catch (err: any) {
      console.warn('[AutoDB] Note during schema check:', err.message);
    }
  }

  /**
   * Auto-Seed: Checks if Super Admin exists; if clean DB, populates all real production data
   */
  static async ensureInitialData(): Promise<void> {
    try {
      const userCount = await prisma.user.count();
      if (userCount === 0) {
        console.log('[AutoDB] 📦 Database is empty. Running automatic seed of authentic company data...');
        await runRealDataSeed();
        await runRemainingModulesSeed();
        console.log('[AutoDB] ✅ Production data seeded automatically.');
      } else {
        console.log(`[AutoDB] ✅ Database contains ${userCount} existing users. Seed check skipped.`);
      }
    } catch (err: any) {
      console.error('[AutoDB] Error during auto-seed verification:', err);
    }
  }

  /**
   * Ensure the master 43+ industry categories (plus any active lead industries) exist in PostgreSQL.
   */
  static async ensureSystemIndustries(): Promise<void> {
    try {
      const existingCount = await prisma.industry.count();
      if (existingCount > 0) return;

      const leadIndustries = await prisma.lead.findMany({
        where: { industryName: { not: null } },
        select: { industryName: true },
        distinct: ['industryName'],
      });

      const allNames = new Set<string>(SYSTEM_INDUSTRIES);
      for (const l of leadIndustries) {
        const trimmed = l.industryName?.trim();
        if (trimmed) allNames.add(trimmed);
      }

      for (const name of allNames) {
        await prisma.industry.upsert({
          where: { name },
          update: {},
          create: {
            name,
            code: name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8),
            isSystem: SYSTEM_INDUSTRIES.includes(name),
          },
        });
      }
      console.log(`[AutoDB] ✅ Seeded ${allNames.size} Industry categories into PostgreSQL.`);
    } catch (err: any) {
      console.warn('[AutoDB] Warning seeding industries:', err.message);
    }
  }

  /**
   * Auto-Sequence Sync: Computes highest existing IDs and sets SequenceTrackers
   */
  static async syncAllSequences(): Promise<void> {
    try {
      const currentYear = new Date().getFullYear();

      const getMaxSeq = (items: { idStr: string | null }[], regex: RegExp): number => {
        let max = 0;
        for (const it of items) {
          if (!it.idStr) continue;
          const match = it.idStr.match(regex);
          if (match && match[1]) {
            const val = parseInt(match[1], 10);
            if (val > max) max = val;
          }
        }
        return max;
      };

      // Leads
      const leads = await prisma.lead.findMany({ select: { leadId: true } });
      const maxLead = getMaxSeq(leads.map((l) => ({ idStr: l.leadId })), /CS-LD-\d{4}-(\d+)/);
      await prisma.sequenceTracker.upsert({
        where: { entityType_year: { entityType: 'LEAD', year: currentYear } },
        update: { currentValue: maxLead },
        create: { entityType: 'LEAD', prefix: 'CS-LD', year: currentYear, currentValue: maxLead },
      });

      // Clients
      const clients = await prisma.client.findMany({ select: { clientId: true } });
      const maxClient = getMaxSeq(clients.map((c) => ({ idStr: c.clientId })), /CS-CL-(\d+)/);
      await prisma.sequenceTracker.upsert({
        where: { entityType_year: { entityType: 'CLIENT', year: 0 } },
        update: { currentValue: maxClient },
        create: { entityType: 'CLIENT', prefix: 'CS-CL', year: 0, currentValue: maxClient },
      });

      // Quotations
      const quotes = await prisma.quotation.findMany({ select: { quotationId: true } });
      const maxQuote = getMaxSeq(quotes.map((q) => ({ idStr: q.quotationId })), /CS-QUO-\d{4}-(\d+)/);
      await prisma.sequenceTracker.upsert({
        where: { entityType_year: { entityType: 'QUOTATION', year: currentYear } },
        update: { currentValue: maxQuote },
        create: { entityType: 'QUOTATION', prefix: 'CS-QUO', year: currentYear, currentValue: maxQuote },
      });

      // Invoices
      const invoices = await prisma.invoice.findMany({ select: { invoiceId: true } });
      const maxInv = getMaxSeq(invoices.map((i) => ({ idStr: i.invoiceId })), /CS-INV-\d{4}-(\d+)/);
      await prisma.sequenceTracker.upsert({
        where: { entityType_year: { entityType: 'INVOICE', year: currentYear } },
        update: { currentValue: maxInv },
        create: { entityType: 'INVOICE', prefix: 'CS-INV', year: currentYear, currentValue: maxInv },
      });

      // Payments
      const payments = await prisma.payment.findMany({ select: { paymentId: true } });
      const maxPay = getMaxSeq(payments.map((p) => ({ idStr: p.paymentId })), /CS-PAY-\d{4}-(\d+)/);
      await prisma.sequenceTracker.upsert({
        where: { entityType_year: { entityType: 'PAYMENT', year: currentYear } },
        update: { currentValue: maxPay },
        create: { entityType: 'PAYMENT', prefix: 'CS-PAY', year: currentYear, currentValue: maxPay },
      });

      // Proposals
      const proposals = await prisma.proposal.findMany({ select: { proposalId: true } });
      const maxProp = getMaxSeq(proposals.map((p) => ({ idStr: p.proposalId })), /CS-PRO-\d{4}-(\d+)/);
      await prisma.sequenceTracker.upsert({
        where: { entityType_year: { entityType: 'PROPOSAL', year: currentYear } },
        update: { currentValue: maxProp },
        create: { entityType: 'PROPOSAL', prefix: 'CS-PRO', year: currentYear, currentValue: maxProp },
      });

      // Projects
      const projects = await prisma.project.findMany({ select: { projectId: true } });
      const maxPrj = getMaxSeq(projects.map((p) => ({ idStr: p.projectId })), /CS-PRJ-(\d+)/);
      await prisma.sequenceTracker.upsert({
        where: { entityType_year: { entityType: 'PROJECT', year: 0 } },
        update: { currentValue: maxPrj },
        create: { entityType: 'PROJECT', prefix: 'CS-PRJ', year: 0, currentValue: maxPrj },
      });

      // Follow-ups
      const followups = await prisma.followUp.findMany({ select: { followupId: true } });
      const maxFup = getMaxSeq(followups.map((f) => ({ idStr: f.followupId })), /CS-FUP-(\d+)/);
      await prisma.sequenceTracker.upsert({
        where: { entityType_year: { entityType: 'FOLLOWUP', year: 0 } },
        update: { currentValue: maxFup },
        create: { entityType: 'FOLLOWUP', prefix: 'CS-FUP', year: 0, currentValue: maxFup },
      });

      // Tasks
      const tasks = await prisma.task.findMany({ select: { taskId: true } });
      const maxTsk = getMaxSeq(tasks.map((t) => ({ idStr: t.taskId })), /CS-TSK-(\d+)/);
      await prisma.sequenceTracker.upsert({
        where: { entityType_year: { entityType: 'TASK', year: 0 } },
        update: { currentValue: maxTsk },
        create: { entityType: 'TASK', prefix: 'CS-TSK', year: 0, currentValue: maxTsk },
      });

      // Employees
      const users = await prisma.user.findMany({ select: { employeeId: true } });
      const maxEmp = getMaxSeq(users.map((u) => ({ idStr: u.employeeId })), /CS-EMP-(\d+)/);
      await prisma.sequenceTracker.upsert({
        where: { entityType_year: { entityType: 'EMPLOYEE', year: 0 } },
        update: { currentValue: maxEmp },
        create: { entityType: 'EMPLOYEE', prefix: 'CS-EMP', year: 0, currentValue: maxEmp },
      });

      console.log(`[AutoDB] ✅ Sequence Trackers synchronized (Lead: ${maxLead}, Client: ${maxClient}, Invoice: ${maxInv}, Payment: ${maxPay})`);
    } catch (err: any) {
      console.warn('[AutoDB] Warning syncing sequences:', err.message);
    }
  }

  /**
   * Automated Daily & Weekly Backup Scheduler:
   * Checks every minute against persisted BACKUP_DAILY_* and BACKUP_WEEKLY_* settings,
   * creates a baseline snapshot if none exists, and prunes expired backups per retention policy.
   */
  private static lastDailyRunDate: string | null = null;
  private static lastWeeklyRunDate: string | null = null;

  static async startAutoBackupScheduler(): Promise<void> {
    if (this.backupIntervalTimer) return;

    const runRoutine = async (backupType: 'DAILY_AUTO' | 'WEEKLY_AUTO') => {
      try {
        console.log(`[AutoDB] 💾 Running automated ${backupType} database backup...`);
        const backupResult = await BackupService.createBackup({ backupType });
        console.log(
          `[AutoDB] ✅ Automated backup created: ${backupResult.filename} (${(backupResult.sizeBytes / 1024).toFixed(1)} KB, status: ${backupResult.verificationStatus})`
        );

        const cfg = await SettingsService.getBackupConfig();
        await BackupService.pruneExpiredBackups(cfg.retentionDays, cfg.maxCount);
      } catch (err: any) {
        console.error(`[AutoDB] ❌ Automated ${backupType} backup failed:`, err.message);
      }
    };

    // Baseline check: create one verified snapshot if none exists
    const existingBackups = await BackupService.listBackups();
    if (existingBackups.length === 0) {
      await runRoutine('DAILY_AUTO');
    }

    const checkSchedule = async () => {
      try {
        const cfg = await SettingsService.getBackupConfig();
        const now = new Date();
        const todayKey = now.toISOString().slice(0, 10);
        const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const dayOfWeek = now.getDay();

        if (cfg.dailyEnabled && hhmm === cfg.dailyTime && this.lastDailyRunDate !== todayKey) {
          this.lastDailyRunDate = todayKey;
          await runRoutine('DAILY_AUTO');
        }

        if (
          cfg.weeklyEnabled &&
          dayOfWeek === cfg.weeklyDay &&
          hhmm === cfg.weeklyTime &&
          this.lastWeeklyRunDate !== todayKey
        ) {
          this.lastWeeklyRunDate = todayKey;
          await runRoutine('WEEKLY_AUTO');
        }
      } catch (err: any) {
        console.warn('[AutoDB] Schedule check error:', err.message);
      }
    };

    this.backupIntervalTimer = setInterval(checkSchedule, 60 * 1000);
    if (typeof this.backupIntervalTimer.unref === 'function') {
      this.backupIntervalTimer.unref();
    }
    console.log('[AutoDB] ⏰ Automated daily & weekly backup scheduler initialized.');
  }

  /**
   * Health Diagnostics for /api/health and /api/health/db
   */
  static async getDatabaseDiagnostics(): Promise<any> {
    const startTime = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    const latencyMs = Date.now() - startTime;

    const [userCount, clientCount, leadCount, projectCount, invoiceCount, paymentCount, backups] = await Promise.all([
      prisma.user.count(),
      prisma.client.count(),
      prisma.lead.count(),
      prisma.project.count(),
      prisma.invoice.count(),
      prisma.payment.count(),
      BackupService.listBackups(),
    ]);

    return {
      status: 'healthy',
      engine: 'PostgreSQL 18',
      latencyMs: `${latencyMs}ms`,
      totalRecords: {
        users: userCount,
        clients: clientCount,
        leads: leadCount,
        projects: projectCount,
        invoices: invoiceCount,
        payments: paymentCount,
      },
      automatedBackups: {
        totalSnapshots: backups.length,
        latestBackup: backups[0]?.filename || null,
        lastBackupAt: backups[0]?.createdAt || null,
        latestVerificationStatus: backups[0]?.verificationStatus || null,
      },
    };
  }
}
