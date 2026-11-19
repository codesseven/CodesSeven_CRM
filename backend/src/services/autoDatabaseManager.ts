import { prisma } from '../config/prisma';
import { BackupService } from './backupService';
import { runRealDataSeed } from '../seed/seedRealData';
import { runRemainingModulesSeed } from '../seed/seedRemainingModules';
import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';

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

    // 4. Synchronize atomic sequence trackers
    await this.syncAllSequences();

    // 5. Schedule automated daily database backups
    this.startAutoBackupScheduler();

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
   * Automated Daily Backup Scheduler:
   * Takes a baseline snapshot immediately if none exists,
   * then auto-schedules snapshot creation every 24 hours.
   * Auto-prunes snapshots older than 30 days.
   */
  static startAutoBackupScheduler(): void {
    if (this.backupIntervalTimer) return;

    const runBackupRoutine = async () => {
      try {
        console.log('[AutoDB] 💾 Running automated database backup...');
        const backupResult = await BackupService.createBackup();
        console.log(`[AutoDB] ✅ Automated backup created: ${backupResult.filename} (${(backupResult.sizeBytes / 1024).toFixed(1)} KB)`);

        // Prune backups older than 30 days
        const backupDir = path.resolve(__dirname, '../../backups');
        if (fs.existsSync(backupDir)) {
          const files = fs.readdirSync(backupDir);
          const now = Date.now();
          const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

          for (const f of files) {
            const filePath = path.join(backupDir, f);
            const stats = fs.statSync(filePath);
            if (now - stats.mtimeMs > thirtyDaysMs) {
              fs.unlinkSync(filePath);
              console.log(`[AutoDB] 🗑️ Pruned expired backup: ${f}`);
            }
          }
        }
      } catch (err: any) {
        console.error('[AutoDB] ❌ Automated backup failed:', err.message);
      }
    };

    // Baseline check: create one snapshot immediately if none exists
    const existingBackups = BackupService.listBackups();
    if (existingBackups.length === 0) {
      runBackupRoutine();
    }

    // Schedule every 24 hours (86,400,000 milliseconds)
    const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
    this.backupIntervalTimer = setInterval(runBackupRoutine, TWENTY_FOUR_HOURS);
    console.log('[AutoDB] ⏰ Automated 24-hour backup schedule initialized.');
  }

  /**
   * Health Diagnostics for /api/health and /api/health/db
   */
  static async getDatabaseDiagnostics(): Promise<any> {
    const startTime = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    const latencyMs = Date.now() - startTime;

    const [userCount, clientCount, leadCount, projectCount, invoiceCount, paymentCount] = await Promise.all([
      prisma.user.count(),
      prisma.client.count(),
      prisma.lead.count(),
      prisma.project.count(),
      prisma.invoice.count(),
      prisma.payment.count(),
    ]);

    const backups = BackupService.listBackups();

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
      },
    };
  }
}
