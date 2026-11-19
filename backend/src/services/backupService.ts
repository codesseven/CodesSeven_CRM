import { exec } from 'child_process';
import path from 'path';
import fs from 'fs';
import { prisma } from '../config/prisma';

const BACKUP_DIR = path.resolve(__dirname, '../../backups');
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

export class BackupService {
  /**
   * Create database dump or JSON snapshot backup
   */
  static async createBackup(): Promise<{ success: boolean; filename: string; sizeBytes: number; createdAt: Date }> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `codesseven_backup_${timestamp}.json`;
    const filepath = path.join(BACKUP_DIR, filename);

    // Export complete relational snapshot in JSON format for safe cross-platform recovery
    const snapshot = {
      timestamp: new Date(),
      version: '1.0.0',
      users: await prisma.user.findMany({ select: { id: true, employeeId: true, email: true, name: true, role: true, phone: true, isActive: true, createdAt: true } }),
      industries: await prisma.industry.findMany(),
      services: await prisma.serviceCatalog.findMany(),
      dropdowns: await prisma.dropdownOption.findMany(),
      leads: await prisma.lead.findMany(),
      clients: await prisma.client.findMany(),
      followUps: await prisma.followUp.findMany(),
      tasks: await prisma.task.findMany(),
      proposals: await prisma.proposal.findMany({ include: { quotations: true } }),
      quotations: await prisma.quotation.findMany({ include: { items: true } }),
      invoices: await prisma.invoice.findMany({ include: { items: true } }),
      payments: await prisma.payment.findMany(),
      projects: await prisma.project.findMany({ include: { milestones: true } }),
      templates: await prisma.documentTemplate.findMany(),
      settings: await prisma.systemSetting.findMany(),
    };

    fs.writeFileSync(filepath, JSON.stringify(snapshot, null, 2), 'utf-8');
    const stats = fs.statSync(filepath);

    return {
      success: true,
      filename,
      sizeBytes: stats.size,
      createdAt: new Date(),
    };
  }

  /**
   * List available backups
   */
  static listBackups(): Array<{ filename: string; sizeBytes: number; createdAt: Date }> {
    if (!fs.existsSync(BACKUP_DIR)) return [];
    const files = fs.readdirSync(BACKUP_DIR);
    return files
      .filter((f) => f.endsWith('.json') || f.endsWith('.sql'))
      .map((f) => {
        const stats = fs.statSync(path.join(BACKUP_DIR, f));
        return {
          filename: f,
          sizeBytes: stats.size,
          createdAt: stats.mtime,
        };
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
}
