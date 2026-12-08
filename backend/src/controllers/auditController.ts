import { Response } from 'express';
import ExcelJS from 'exceljs';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { logAudit, sanitizeStoredJsonString } from '../middleware/auditMiddleware';
import { PDFService } from '../services/pdfService';
import { SettingsService } from '../services/settingsService';
import { Role } from '@prisma/client';

const MODULE_ENTITY_MAP: Record<string, string[]> = {
  LEADS: ['LEAD'],
  CLIENTS: ['CLIENT', 'CLIENT_PORTAL'],
  INVOICES: ['INVOICE', 'PAYMENT', 'CREDIT_NOTE', 'DEBIT_NOTE', 'RECURRING_INVOICE'],
  QUOTATIONS: ['QUOTATION', 'PROPOSAL'],
  PROJECTS: ['PROJECT', 'PROJECT_TEAM', 'PROJECT_MILESTONE'],
  TASKS: ['TASK'],
  EMPLOYEES: ['EMPLOYEE', 'USER'],
  SETTINGS: ['SETTINGS', 'INDUSTRY', 'INDUSTRY_STATUS', 'SERVICE', 'SERVICE_STATUS', 'DOCUMENT_TEMPLATE'],
  AUDIT: ['AUDIT_LOG', 'AUDIT'],
};

const SECURITY_ACTIONS = [
  'LOGIN_FAILED',
  'LOGIN_BLOCKED',
  'RESET_PASSWORD',
  'PASSWORD_RESET',
  'CHANGE_PASSWORD',
  'CHANGE_PASSWORD_FAILED',
  'AUDIT_TAMPER_ATTEMPT',
  'SOFT_DELETE',
  'DEACTIVATE',
];

export function parseUserAgentSummary(ua?: string | null): {
  browser: string;
  os: string;
  device: string;
  summary: string;
} {
  const raw = String(ua || '');
  if (!raw || raw === 'Unknown') {
    return { browser: 'Unknown', os: 'Unknown', device: 'API / Script', summary: 'API / Unknown' };
  }

  let browser = 'Other Browser';
  if (raw.includes('Edg/')) browser = 'Microsoft Edge';
  else if (raw.includes('OPR/') || raw.includes('Opera')) browser = 'Opera';
  else if (raw.includes('Chrome/') && !raw.includes('Chromium')) browser = 'Google Chrome';
  else if (raw.includes('Firefox/')) browser = 'Mozilla Firefox';
  else if (raw.includes('Safari/') && !raw.includes('Chrome')) browser = 'Apple Safari';
  else if (raw.includes('node') || raw.includes('axios') || raw.includes('curl')) browser = 'HTTP Client';

  let os = 'Unknown OS';
  if (raw.includes('Windows')) os = 'Windows';
  else if (raw.includes('Mac OS X') || raw.includes('Macintosh')) os = 'macOS';
  else if (raw.includes('Android')) os = 'Android';
  else if (raw.includes('iPhone') || raw.includes('iPad')) os = 'iOS';
  else if (raw.includes('Linux')) os = 'Linux';

  const device =
    raw.includes('Mobile') || raw.includes('Android') || raw.includes('iPhone')
      ? 'Mobile'
      : raw.includes('iPad') || raw.includes('Tablet')
      ? 'Tablet'
      : browser === 'HTTP Client'
      ? 'Automated Client'
      : 'Desktop';

  return {
    browser,
    os,
    device,
    summary: `${browser} on ${os} (${device})`,
  };
}

function buildAuditFilterWhere(query: any) {
  const { fromDate, toDate, userId, role, action, module, entity, search } = query;
  const andConditions: any[] = [];

  if (fromDate || toDate) {
    const createdAtFilter: any = {};
    if (fromDate) {
      const start = new Date(String(fromDate));
      if (!isNaN(start.getTime())) createdAtFilter.gte = start;
    }
    if (toDate) {
      const end = new Date(String(toDate));
      if (!isNaN(end.getTime())) {
        end.setHours(23, 59, 59, 999);
        createdAtFilter.lte = end;
      }
    }
    if (Object.keys(createdAtFilter).length > 0) {
      andConditions.push({ createdAt: createdAtFilter });
    }
  }

  if (userId && userId !== 'ALL') {
    if (userId === 'SYSTEM') {
      andConditions.push({ userId: null });
    } else {
      andConditions.push({
        OR: [
          { userId: String(userId) },
          { user: { employeeId: { equals: String(userId), mode: 'insensitive' } } },
        ],
      });
    }
  }

  if (role && role !== 'ALL') {
    andConditions.push({ user: { is: { role: role as Role } } });
  }

  if (action && action !== 'ALL') {
    const act = String(action).trim().toUpperCase();
    if (act === 'LOGIN') {
      andConditions.push({ action: 'LOGIN' });
    } else if (act === 'LOGIN_FAILED') {
      andConditions.push({ action: { in: ['LOGIN_FAILED', 'LOGIN_BLOCKED'] } });
    } else if (act === 'PASSWORD' || act === 'SECURITY') {
      andConditions.push({ action: { in: SECURITY_ACTIONS } });
    } else if (act === 'DELETE') {
      andConditions.push({ action: { in: ['DELETE', 'SOFT_DELETE'] } });
    } else if (act === 'UPDATE') {
      andConditions.push({
        OR: [{ action: { startsWith: 'UPDATE' } }, { action: 'ACTIVATE' }, { action: 'DEACTIVATE' }],
      });
    } else if (act === 'CREATE') {
      andConditions.push({ action: { startsWith: 'CREATE' } });
    } else if (act === 'EXPORT') {
      andConditions.push({ action: { startsWith: 'EXPORT' } });
    } else {
      andConditions.push({ action: { contains: act, mode: 'insensitive' } });
    }
  }

  const targetMod = String(module || entity || '').trim().toUpperCase();
  if (targetMod && targetMod !== 'ALL') {
    const mapped = MODULE_ENTITY_MAP[targetMod];
    if (mapped) {
      andConditions.push({ entity: { in: mapped } });
    } else {
      andConditions.push({ entity: { contains: targetMod, mode: 'insensitive' } });
    }
  }

  if (search && String(search).trim()) {
    const q = String(search).trim();
    andConditions.push({
      OR: [
        { action: { contains: q, mode: 'insensitive' } },
        { entity: { contains: q, mode: 'insensitive' } },
        { entityId: { contains: q, mode: 'insensitive' } },
        { ipAddress: { contains: q, mode: 'insensitive' } },
        { newValues: { contains: q, mode: 'insensitive' } },
        { user: { name: { contains: q, mode: 'insensitive' } } },
        { user: { employeeId: { contains: q, mode: 'insensitive' } } },
        { user: { email: { contains: q, mode: 'insensitive' } } },
      ],
    });
  }

  return andConditions.length > 0 ? { AND: andConditions } : {};
}

function serializeAuditRecord(log: any) {
  return {
    ...log,
    oldValues: sanitizeStoredJsonString(log.oldValues),
    newValues: sanitizeStoredJsonString(log.newValues),
    deviceInfo: parseUserAgentSummary(log.userAgent),
  };
}

function describeFilters(query: any) {
  const parts: string[] = [];
  if (query.userId && query.userId !== 'ALL') parts.push(`Employee: ${query.userId}`);
  if (query.role && query.role !== 'ALL') parts.push(`Role: ${query.role}`);
  if (query.action && query.action !== 'ALL') parts.push(`Action: ${query.action}`);
  if ((query.module || query.entity) && query.module !== 'ALL' && query.entity !== 'ALL') {
    parts.push(`Module: ${query.module || query.entity}`);
  }
  if (query.search) parts.push(`Search: "${query.search}"`);
  const filterSummary = parts.length > 0 ? parts.join(' | ') : 'All Modules & Actions';

  const fromLbl = query.fromDate ? String(query.fromDate) : 'Beginning';
  const toLbl = query.toDate ? String(query.toDate) : 'Present';
  const dateRangeLabel = query.fromDate || query.toDate ? `${fromLbl} to ${toLbl}` : 'All Dates';

  return { filterSummary, dateRangeLabel };
}

export class AuditController {
  /**
   * 1. LIST AUDIT LOGS WITH ADVANCED FILTERS & LIVE SECURITY MONITORING
   */
  static async listAuditLogs(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const where = buildAuditFilterWhere(req.query);
      const { page = '1', limit = '50' } = req.query;

      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const take = Math.min(200, Math.max(1, parseInt(String(limit), 10) || 50));
      const skip = (pageNum - 1) * take;

      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const [logs, total, recentSecurityLogs, employees] = await Promise.all([
        prisma.auditLog.findMany({
          where,
          include: {
            user: { select: { id: true, name: true, employeeId: true, email: true, role: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take,
        }),
        prisma.auditLog.count({ where }),
        prisma.auditLog.findMany({
          where: {
            createdAt: { gte: since24h },
            action: { in: SECURITY_ACTIONS },
          },
          include: {
            user: { select: { id: true, name: true, employeeId: true, role: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
        prisma.user.findMany({
          where: { role: { not: Role.CLIENT } },
          select: { id: true, employeeId: true, name: true, role: true },
          orderBy: { name: 'asc' },
        }),
      ]);

      // Security alert detection for repeated failed login attempts (>= 3 in last 24h)
      const failTracker = new Map<string, { target: string; ipAddress: string; attempts: number; lastAttemptAt: Date }>();
      let failedLoginCount24h = 0;
      let passwordAndPermissionChanges24h = 0;

      for (const sec of recentSecurityLogs) {
        if (sec.action === 'LOGIN_FAILED' || sec.action === 'LOGIN_BLOCKED') {
          failedLoginCount24h += 1;
          let targetEmail = 'unknown';
          if (sec.newValues) {
            try {
              const parsed = JSON.parse(sec.newValues);
              if (parsed?.email) targetEmail = String(parsed.email).toLowerCase();
            } catch {
              // ignore malformed payload
            }
          }
          const ip = sec.ipAddress || '127.0.0.1';
          const key = `${targetEmail}|${ip}`;
          const prev = failTracker.get(key);
          if (prev) {
            prev.attempts += 1;
            if (new Date(sec.createdAt) > prev.lastAttemptAt) {
              prev.lastAttemptAt = new Date(sec.createdAt);
            }
          } else {
            failTracker.set(key, {
              target: targetEmail,
              ipAddress: ip,
              attempts: 1,
              lastAttemptAt: new Date(sec.createdAt),
            });
          }
        } else {
          passwordAndPermissionChanges24h += 1;
        }
      }

      const repeatedFailedAlerts = Array.from(failTracker.values())
        .filter((item) => item.attempts >= 3)
        .sort((a, b) => b.attempts - a.attempts)
        .map((item) => ({
          ...item,
          severity: item.attempts >= 5 ? 'CRITICAL' : 'WARNING',
          message: `${item.attempts} failed login attempts for "${item.target}" from IP ${item.ipAddress} in the last 24h.`,
        }));

      res.json({
        success: true,
        data: logs.map(serializeAuditRecord),
        pagination: {
          total,
          page: pageNum,
          limit: take,
          totalPages: Math.ceil(total / take),
        },
        employees,
        securitySummary: {
          failedLoginCount24h,
          passwordAndPermissionChanges24h,
          repeatedFailedAlerts,
          recentSecurityEvents: recentSecurityLogs.slice(0, 12).map(serializeAuditRecord),
          retentionPolicy: {
            immutable: true,
            retentionDays: 365,
            note: 'Logs are append-only and protected from modification or deletion.',
          },
        },
      });
    } catch (error: any) {
      console.error('List audit logs error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve audit logs' });
    }
  }

  /**
   * 2. EMPLOYEE ACTIVITY TIMELINE (Date-wise chronological history for selected employee)
   */
  static async getEmployeeTimeline(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { employeeId } = req.params;
      const cleanId = String(employeeId || '').trim();

      const employee = await prisma.user.findFirst({
        where: {
          OR: [
            { id: cleanId },
            { employeeId: { equals: cleanId, mode: 'insensitive' } },
          ],
        },
        select: {
          id: true,
          employeeId: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          employeeProfile: { select: { designation: true, department: true } },
        },
      });

      if (!employee) {
        res.status(404).json({ success: false, message: 'Employee record not found' });
        return;
      }

      const logs = await prisma.auditLog.findMany({
        where: {
          OR: [
            { userId: employee.id },
            { entityId: employee.id, entity: { in: ['AUTH', 'USER', 'EMPLOYEE'] } },
          ],
        },
        include: {
          user: { select: { id: true, name: true, employeeId: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 150,
      });

      const serialized = logs.map(serializeAuditRecord);

      // Group date-wise for clean chronological timeline rendering
      const groupedByDate: Array<{ date: string; events: any[] }> = [];
      const dateMap = new Map<string, any[]>();
      for (const item of serialized) {
        const dayKey = new Date(item.createdAt).toLocaleDateString('en-IN', {
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
        const list = dateMap.get(dayKey) || [];
        list.push(item);
        dateMap.set(dayKey, list);
      }
      for (const [date, events] of dateMap.entries()) {
        groupedByDate.push({ date, events });
      }

      res.json({
        success: true,
        data: {
          employee,
          summary: {
            totalEvents: serialized.length,
            logins: serialized.filter((l) => l.action === 'LOGIN').length,
            failedLogins: serialized.filter((l) => l.action === 'LOGIN_FAILED' || l.action === 'LOGIN_BLOCKED').length,
            changes: serialized.filter((l) => l.action.includes('CREATE') || l.action.includes('UPDATE')).length,
            approvals: serialized.filter((l) => l.action.includes('APPROVE')).length,
            deletions: serialized.filter((l) => l.action.includes('DELETE')).length,
          },
          groupedByDate,
          events: serialized,
        },
      });
    } catch (error: any) {
      console.error('Employee timeline error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve employee activity timeline' });
    }
  }

  /**
   * 3. EXPORT FILTERED AUDIT LOGS TO EXCEL, CSV OR PDF (Logs EXPORT audit event)
   */
  static async exportAuditLogs(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const format = String(req.query.format || 'csv').toLowerCase();
      if (!['excel', 'csv', 'pdf'].includes(format)) {
        res.status(400).json({ success: false, message: 'Unsupported export format. Use excel, csv, or pdf.' });
        return;
      }

      const where = buildAuditFilterWhere(req.query);
      const logs = await prisma.auditLog.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, employeeId: true, email: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 1000,
      });

      const serialized = logs.map(serializeAuditRecord);
      const { filterSummary, dateRangeLabel } = describeFilters(req.query);

      // Record EXPORT action server-side
      await logAudit(req, 'EXPORT', 'AUDIT_LOG', undefined, null, {
        format: format.toUpperCase(),
        dateRange: dateRangeLabel,
        filters: filterSummary,
        exportedCount: serialized.length,
      });

      const stamp = new Date().toISOString().slice(0, 10);

      if (format === 'csv') {
        const escapeCsv = (val: any) => {
          const s = String(val ?? '').replace(/\r?\n/g, ' ');
          if (s.includes(',') || s.includes('"')) {
            return `"${s.replace(/"/g, '""')}"`;
          }
          return s;
        };

        const lines = [
          `# CodesSeven Technologies CRM - Audit Logs Export`,
          `# Date Range: ${dateRangeLabel}`,
          `# Applied Filters: ${filterSummary}`,
          `# Exported By: ${req.user.name} (${req.user.role}) on ${new Date().toISOString()}`,
          ['Timestamp', 'Employee Name', 'Employee ID', 'Role', 'Action', 'Module', 'Record ID', 'IP Address', 'Browser & Device', 'Before Values', 'After Values']
            .map(escapeCsv)
            .join(','),
        ];

        for (const l of serialized) {
          lines.push(
            [
              new Date(l.createdAt).toISOString(),
              l.user?.name || 'System Gateway',
              l.user?.employeeId || '-',
              l.user?.role || 'SYSTEM',
              l.action,
              l.entity,
              l.entityId || '-',
              l.ipAddress || '127.0.0.1',
              l.deviceInfo.summary,
              l.oldValues || '',
              l.newValues || '',
            ]
              .map(escapeCsv)
              .join(',')
          );
        }

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="CodesSeven-Audit-Logs-${stamp}.csv"`);
        res.setHeader('Cache-Control', 'no-store');
        res.send(lines.join('\n'));
        return;
      }

      if (format === 'excel') {
        const wb = new ExcelJS.Workbook();
        wb.creator = 'CodesSeven Technologies CRM';
        wb.created = new Date();

        const sheet = wb.addWorksheet('System Audit Logs');
        sheet.addRow(['CodesSeven Technologies CRM — System Audit Logs Export']);
        sheet.addRow(['Date Range', dateRangeLabel]);
        sheet.addRow(['Applied Filters', filterSummary]);
        sheet.addRow(['Exported By', `${req.user.name} (${req.user.role})`]);
        sheet.addRow([]);

        const headerRow = sheet.addRow([
          'Timestamp',
          'Employee Name',
          'Employee ID',
          'Role',
          'Action',
          'Module',
          'Record ID',
          'IP Address',
          'Browser & Device',
          'Before Values (JSON)',
          'After Values (JSON)',
        ]);
        headerRow.font = { bold: true };

        sheet.columns = [
          { width: 24 },
          { width: 22 },
          { width: 16 },
          { width: 15 },
          { width: 18 },
          { width: 16 },
          { width: 22 },
          { width: 16 },
          { width: 28 },
          { width: 42 },
          { width: 42 },
        ];

        for (const l of serialized) {
          sheet.addRow([
            new Date(l.createdAt).toLocaleString('en-IN'),
            l.user?.name || 'System Gateway',
            l.user?.employeeId || '-',
            l.user?.role || 'SYSTEM',
            l.action,
            l.entity,
            l.entityId || '-',
            l.ipAddress || '127.0.0.1',
            l.deviceInfo.summary,
            l.oldValues || '',
            l.newValues || '',
          ]);
        }

        const buffer = await wb.xlsx.writeBuffer();
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="CodesSeven-Audit-Logs-${stamp}.xlsx"`);
        res.setHeader('Cache-Control', 'no-store');
        res.send(Buffer.from(buffer));
        return;
      }

      // PDF export
      const brand = await SettingsService.getBrandInfo();
      const pdfBuffer = await PDFService.generateAuditLogsReportPDF({
        logs: serialized.slice(0, 400).map((l) => ({
          createdAt: l.createdAt,
          operator: l.user?.name || 'System Gateway',
          employeeId: l.user?.employeeId,
          role: l.user?.role || 'SYSTEM',
          action: l.action,
          entity: l.entity,
          entityId: l.entityId,
          ipAddress: l.ipAddress,
          deviceSummary: l.deviceInfo.summary,
          snapshotSummary: l.newValues || l.oldValues || '—',
        })),
        filterSummary,
        dateRangeLabel,
        generatedBy: `${req.user.name} (${req.user.role})`,
      }, brand);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="CodesSeven-Audit-Logs-${stamp}.pdf"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(pdfBuffer);
    } catch (error: any) {
      console.error('Export audit logs error:', error);
      res.status(500).json({ success: false, message: 'Failed to export audit logs' });
    }
  }

  /**
   * 4. EXPLICIT IMMUTABILITY GUARD
   * Prevents any modification or deletion of audit logs via API and records tamper attempts.
   */
  static async rejectImmutableMutation(req: AuthenticatedRequest, res: Response): Promise<void> {
    await logAudit(req, 'AUDIT_TAMPER_ATTEMPT', 'AUDIT_LOG', req.params.id || undefined, null, {
      attemptedMethod: req.method,
      path: req.originalUrl,
    });
    res.status(403).json({
      success: false,
      message: 'Forbidden: Audit logs are immutable and cannot be modified or deleted.',
    });
  }
}
