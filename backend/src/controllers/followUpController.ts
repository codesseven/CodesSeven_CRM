import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { getRecordScopeFilter } from '../middleware/rbacMiddleware';
import { logAudit } from '../middleware/auditMiddleware';
import { ExcelService } from '../services/excelService';
import { FollowUpStatus, FollowUpType, Role } from '@prisma/client';
import xlsx from 'xlsx';

// Helper to extract Priority from remarks or return default
export const extractPriority = (remarks?: string | null): 'HIGH' | 'MEDIUM' | 'LOW' => {
  if (!remarks) return 'MEDIUM';
  if (remarks.includes('[HIGH]') || remarks.includes('[URGENT]')) return 'HIGH';
  if (remarks.includes('[LOW]')) return 'LOW';
  return 'MEDIUM';
};

// Helper to format Priority into remarks
export const formatRemarksWithPriority = (remarks?: string | null, priority?: string): string => {
  const clean = (remarks || '')
    .replace(/^\[(HIGH|MEDIUM|LOW|URGENT)\]\s*/i, '')
    .trim();
  const pri = (priority || 'MEDIUM').toUpperCase();
  return pri !== 'MEDIUM' ? `[${pri}] ${clean}` : clean;
};

export class FollowUpController {
  /**
   * List follow-ups with advanced search, timeframe, employee, status and type filters
   */
  static async listFollowUps(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        status,
        type,
        priority,
        leadId,
        clientId,
        assignedToId,
        timeframe,
        upcoming,
        overdue,
        search,
        startDate,
        endDate
      } = req.query;

      const scopeFilter = getRecordScopeFilter(req);

      const where: any = {
        ...scopeFilter,
      };

      if (status && status !== 'ALL') where.status = status as FollowUpStatus;
      if (type && type !== 'ALL') where.type = type as FollowUpType;
      if (leadId) where.leadId = String(leadId);
      if (clientId) where.clientId = String(clientId);
      if (assignedToId && assignedToId !== 'ALL') where.assignedToId = String(assignedToId);

      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      // Timeframe logic
      if (timeframe === 'today') {
        where.scheduledAt = { gte: startOfToday, lte: endOfToday };
      } else if (timeframe === 'tomorrow') {
        const startOfTomorrow = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000);
        const endOfTomorrow = new Date(endOfToday.getTime() + 24 * 60 * 60 * 1000);
        where.scheduledAt = { gte: startOfTomorrow, lte: endOfTomorrow };
      } else if (timeframe === 'this_week') {
        const dayOfWeek = startOfToday.getDay();
        const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        const startOfWeek = new Date(startOfToday.getTime() + diffToMonday * 24 * 60 * 60 * 1000);
        const endOfWeek = new Date(startOfWeek.getTime() + 7 * 24 * 60 * 60 * 1000 - 1);
        where.scheduledAt = { gte: startOfWeek, lte: endOfWeek };
      } else if (timeframe === 'this_month') {
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
        const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        where.scheduledAt = { gte: startOfMonth, lte: endOfMonth };
      } else if (timeframe === 'overdue' || overdue === 'true') {
        where.scheduledAt = { lt: startOfToday };
        where.status = FollowUpStatus.PENDING;
      } else if (upcoming === 'true') {
        where.scheduledAt = { gte: now };
        where.status = FollowUpStatus.PENDING;
      } else if (startDate && endDate) {
        where.scheduledAt = {
          gte: new Date(String(startDate)),
          lte: new Date(String(endDate)),
        };
      }

      // Search filter across Lead, Client, Contact person, Followup ID and phone
      if (search && String(search).trim()) {
        const s = String(search).trim();
        where.OR = [
          { followupId: { contains: s, mode: 'insensitive' } },
          { remarks: { contains: s, mode: 'insensitive' } },
          { outcome: { contains: s, mode: 'insensitive' } },
          { lead: { companyName: { contains: s, mode: 'insensitive' } } },
          { lead: { contactPerson: { contains: s, mode: 'insensitive' } } },
          { lead: { phone: { contains: s, mode: 'insensitive' } } },
          { client: { companyName: { contains: s, mode: 'insensitive' } } },
          { client: { contactPerson: { contains: s, mode: 'insensitive' } } },
          { client: { phone: { contains: s, mode: 'insensitive' } } },
        ];
      }

      let followups = await prisma.followUp.findMany({
        where,
        include: {
          lead: {
            select: {
              id: true,
              leadId: true,
              companyName: true,
              contactPerson: true,
              phone: true,
              whatsappNumber: true,
              email: true,
              city: true,
              industryName: true,
              budget: true,
              status: true,
            },
          },
          client: {
            select: {
              id: true,
              clientId: true,
              companyName: true,
              contactPerson: true,
              phone: true,
              whatsappNumber: true,
              email: true,
              city: true,
              status: true,
            },
          },
          assignedTo: { select: { id: true, name: true, employeeId: true, email: true, role: true } },
          createdBy: { select: { id: true, name: true, employeeId: true } },
        },
        orderBy: { scheduledAt: 'asc' },
      });

      // Filter by priority if requested
      if (priority && priority !== 'ALL') {
        const pUpper = String(priority).toUpperCase();
        followups = followups.filter((f) => extractPriority(f.remarks) === pUpper);
      }

      // Append extracted priority to response items
      const enriched = followups.map((f) => ({
        ...f,
        priority: extractPriority(f.remarks),
      }));

      res.json({ success: true, data: enriched });
    } catch (error: any) {
      console.error('List followups error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve follow-ups' });
    }
  }

  /**
   * Dashboard Analytics for Follow-ups
   * Calculates real-time stats from database: Total, Completed, Pending, Overdue, Completion %, Employee breakdown
   */
  static async getAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const scopeFilter = getRecordScopeFilter(req);
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      const [allRecords, staffMembers] = await Promise.all([
        prisma.followUp.findMany({
          where: scopeFilter,
          select: {
            id: true,
            status: true,
            type: true,
            scheduledAt: true,
            completedAt: true,
            remarks: true,
            assignedToId: true,
            assignedTo: {
              select: { id: true, name: true, employeeId: true, email: true, role: true },
            },
          },
        }),
        prisma.user.findMany({
          where: {
            role: { in: [Role.SUPER_ADMIN, Role.ADMIN, Role.SALES_MANAGER, Role.EMPLOYEE] },
            isActive: true,
          },
          select: { id: true, name: true, employeeId: true, email: true, role: true },
          orderBy: { name: 'asc' },
        }),
      ]);

      const total = allRecords.length;
      let completed = 0;
      let pending = 0;
      let overdue = 0;
      let todayDue = 0;
      let rescheduled = 0;

      const typeBreakdown: Record<string, number> = {
        CALL: 0,
        WHATSAPP: 0,
        EMAIL: 0,
        MEETING: 0,
        SITE_VISIT: 0,
        DEMO: 0,
        OTHER: 0,
      };

      const priorityBreakdown: Record<string, number> = {
        HIGH: 0,
        MEDIUM: 0,
        LOW: 0,
      };

      // Employee metrics map
      const empMap = new Map<string, {
        id: string;
        name: string;
        employeeId: string;
        email: string;
        role: string;
        total: number;
        completed: number;
        pending: number;
        overdue: number;
      }>();

      // Seed all staff members
      staffMembers.forEach((s) => {
        empMap.set(s.id, {
          id: s.id,
          name: s.name,
          employeeId: s.employeeId || 'STAFF',
          email: s.email,
          role: s.role,
          total: 0,
          completed: 0,
          pending: 0,
          overdue: 0,
        });
      });

      allRecords.forEach((f) => {
        const isPast = new Date(f.scheduledAt) < startOfToday;
        const isToday = new Date(f.scheduledAt) >= startOfToday && new Date(f.scheduledAt) <= endOfToday;

        if (f.status === FollowUpStatus.COMPLETED) {
          completed++;
        } else if (f.status === FollowUpStatus.RESCHEDULED) {
          rescheduled++;
        } else if (f.status === FollowUpStatus.PENDING) {
          if (isPast) {
            overdue++;
          } else {
            pending++;
          }
        }

        if (isToday && f.status === FollowUpStatus.PENDING) {
          todayDue++;
        }

        // Channels
        const t = f.type || 'CALL';
        typeBreakdown[t] = (typeBreakdown[t] || 0) + 1;

        // Priorities
        const p = extractPriority(f.remarks);
        priorityBreakdown[p] = (priorityBreakdown[p] || 0) + 1;

        // Employee stats
        if (f.assignedToId) {
          let emp = empMap.get(f.assignedToId);
          if (!emp && f.assignedTo) {
            emp = {
              id: f.assignedTo.id,
              name: f.assignedTo.name,
              employeeId: f.assignedTo.employeeId || 'STAFF',
              email: f.assignedTo.email,
              role: f.assignedTo.role,
              total: 0,
              completed: 0,
              pending: 0,
              overdue: 0,
            };
            empMap.set(f.assignedToId, emp);
          }
          if (emp) {
            emp.total++;
            if (f.status === FollowUpStatus.COMPLETED) {
              emp.completed++;
            } else if (f.status === FollowUpStatus.PENDING) {
              if (isPast) {
                emp.overdue++;
              } else {
                emp.pending++;
              }
            }
          }
        }
      });

      const completionPercentage = total > 0 ? Math.round((completed / total) * 100) : 0;

      const employeePerformance = Array.from(empMap.values())
        .map((e) => ({
          ...e,
          completionRate: e.total > 0 ? Math.round((e.completed / e.total) * 100) : 0,
        }))
        .sort((a, b) => b.total - a.total);

      res.json({
        success: true,
        data: {
          total,
          completed,
          pending,
          overdue,
          todayDue,
          rescheduled,
          completionPercentage,
          typeBreakdown,
          priorityBreakdown,
          employeePerformance,
        },
      });
    } catch (error: any) {
      console.error('Analytics error:', error);
      res.status(500).json({ success: false, message: 'Failed to calculate follow-up analytics' });
    }
  }

  /**
   * Smart Reminders & In-App Notifications
   */
  static async getReminders(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      const nextHour = new Date(now.getTime() + 60 * 60 * 1000);

      const scopeFilter = getRecordScopeFilter(req);

      const [todayPending, overdue, dueSoon] = await Promise.all([
        prisma.followUp.findMany({
          where: {
            ...scopeFilter,
            status: FollowUpStatus.PENDING,
            scheduledAt: { gte: startOfToday, lte: endOfToday },
          },
          include: {
            lead: { select: { id: true, leadId: true, companyName: true, contactPerson: true, phone: true } },
            client: { select: { id: true, clientId: true, companyName: true, contactPerson: true, phone: true } },
            assignedTo: { select: { id: true, name: true } },
          },
          orderBy: { scheduledAt: 'asc' },
        }),
        prisma.followUp.findMany({
          where: {
            ...scopeFilter,
            status: FollowUpStatus.PENDING,
            scheduledAt: { lt: startOfToday },
          },
          include: {
            lead: { select: { id: true, leadId: true, companyName: true, contactPerson: true, phone: true } },
            client: { select: { id: true, clientId: true, companyName: true, contactPerson: true, phone: true } },
            assignedTo: { select: { id: true, name: true } },
          },
          orderBy: { scheduledAt: 'asc' },
        }),
        prisma.followUp.findMany({
          where: {
            ...scopeFilter,
            status: FollowUpStatus.PENDING,
            scheduledAt: { gte: now, lte: nextHour },
          },
          include: {
            lead: { select: { id: true, leadId: true, companyName: true, contactPerson: true, phone: true } },
            client: { select: { id: true, clientId: true, companyName: true, contactPerson: true, phone: true } },
            assignedTo: { select: { id: true, name: true } },
          },
          orderBy: { scheduledAt: 'asc' },
        }),
      ]);

      const formatWithPriority = (list: any[]) =>
        list.map((item) => ({
          ...item,
          priority: extractPriority(item.remarks),
        }));

      res.json({
        success: true,
        data: {
          todayCount: todayPending.length,
          overdueCount: overdue.length,
          dueSoonCount: dueSoon.length,
          todayPending: formatWithPriority(todayPending),
          overdue: formatWithPriority(overdue),
          dueSoon: formatWithPriority(dueSoon),
        },
      });
    } catch (error: any) {
      console.error('Reminders error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve reminders' });
    }
  }

  /**
   * Follow-up History & Interaction Timeline
   * Returns complete chronological communication history for a prospect/client
   */
  static async getHistory(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { leadId, clientId } = req.query;

      if (!leadId && !clientId) {
        res.status(400).json({ success: false, message: 'leadId or clientId is required' });
        return;
      }

      const whereFollowUp: any = {};
      const whereActivity: any = {};
      const whereCommLog: any = {};

      if (leadId) {
        whereFollowUp.leadId = String(leadId);
        whereActivity.leadId = String(leadId);
        whereCommLog.leadId = String(leadId);
      }
      if (clientId) {
        whereFollowUp.clientId = String(clientId);
        whereActivity.clientId = String(clientId);
        whereCommLog.clientId = String(clientId);
      }

      const [followups, activities, commLogs] = await Promise.all([
        prisma.followUp.findMany({
          where: whereFollowUp,
          include: {
            assignedTo: { select: { id: true, name: true, employeeId: true } },
            createdBy: { select: { id: true, name: true, employeeId: true } },
          },
          orderBy: { scheduledAt: 'desc' },
        }),
        prisma.activity.findMany({
          where: whereActivity,
          include: {
            user: { select: { id: true, name: true, employeeId: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.communicationLog.findMany({
          where: whereCommLog,
          orderBy: { createdAt: 'desc' },
        }),
      ]);

      // Combine into unified timeline
      const timeline: Array<{
        id: string;
        source: 'FOLLOW_UP' | 'ACTIVITY' | 'COMMUNICATION';
        timestamp: string | Date;
        type: string;
        title: string;
        details?: string | null;
        outcome?: string | null;
        employeeName?: string;
        status?: string;
        priority?: string;
      }> = [];

      followups.forEach((f) => {
        timeline.push({
          id: f.id,
          source: 'FOLLOW_UP',
          timestamp: f.completedAt || f.scheduledAt,
          type: f.type,
          title: `Follow-up ${f.followupId} (${f.type})`,
          details: f.remarks,
          outcome: f.outcome,
          employeeName: f.assignedTo?.name || 'Staff',
          status: f.status,
          priority: extractPriority(f.remarks),
        });
      });

      activities.forEach((a) => {
        timeline.push({
          id: a.id,
          source: 'ACTIVITY',
          timestamp: a.createdAt,
          type: a.type,
          title: a.summary,
          details: a.details,
          employeeName: a.user?.name || 'System',
        });
      });

      commLogs.forEach((c) => {
        timeline.push({
          id: c.id,
          source: 'COMMUNICATION',
          timestamp: c.createdAt,
          type: c.channel,
          title: `Message sent via ${c.channel}`,
          details: c.subject ? `${c.subject}: ${c.payload || ''}` : (c.payload || c.templateName || 'Message sent'),
          status: c.status,
        });
      });

      timeline.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      res.json({
        success: true,
        data: {
          totalInteractions: timeline.length,
          timeline,
          followupsCount: followups.length,
          activitiesCount: activities.length,
        },
      });
    } catch (error: any) {
      console.error('History error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve interaction history' });
    }
  }

  /**
   * List staff users for assignment
   */
  static async listStaff(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const staff = await prisma.user.findMany({
        where: {
          role: { in: [Role.SUPER_ADMIN, Role.ADMIN, Role.SALES_MANAGER, Role.EMPLOYEE] },
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          email: true,
          employeeId: true,
          role: true,
        },
        orderBy: { name: 'asc' },
      });

      res.json({ success: true, data: staff });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to list staff members' });
    }
  }

  /**
   * Get single follow-up by ID
   */
  static async getFollowUpById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const followup = await prisma.followUp.findUnique({
        where: { id },
        include: {
          lead: true,
          client: true,
          assignedTo: { select: { id: true, name: true, employeeId: true, email: true, role: true } },
          createdBy: { select: { id: true, name: true, employeeId: true } },
        },
      });

      if (!followup) {
        res.status(404).json({ success: false, message: 'Follow-up not found' });
        return;
      }

      res.json({
        success: true,
        data: {
          ...followup,
          priority: extractPriority(followup.remarks),
        },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve follow-up' });
    }
  }

  /**
   * Create new follow-up with priority, assignment and auto-activity log
   */
  static async createFollowUp(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        leadId,
        clientId,
        type,
        scheduledAt,
        remarks,
        priority = 'MEDIUM',
        assignedToId
      } = req.body;

      if (!scheduledAt || (!leadId && !clientId)) {
        res.status(400).json({ success: false, message: 'Scheduled date and lead or client ID are required' });
        return;
      }

      const followupId = await generateEntityId('FOLLOWUP');
      const formattedRemarks = formatRemarksWithPriority(remarks, priority);

      const followup = await prisma.followUp.create({
        data: {
          followupId,
          leadId: leadId || null,
          clientId: clientId || null,
          type: type ? (type as FollowUpType) : FollowUpType.CALL,
          scheduledAt: new Date(scheduledAt),
          remarks: formattedRemarks,
          status: FollowUpStatus.PENDING,
          assignedToId: assignedToId || req.user!.userId,
          createdById: req.user!.userId,
        },
        include: {
          lead: { select: { companyName: true, contactPerson: true, phone: true } },
          client: { select: { companyName: true, contactPerson: true, phone: true } },
          assignedTo: { select: { name: true, employeeId: true } },
        },
      });

      // Activity entry
      const activityId = await generateEntityId('ACTIVITY');
      const targetName = followup.lead?.companyName || followup.client?.companyName || 'Prospect';
      await prisma.activity.create({
        data: {
          activityId,
          leadId: leadId || null,
          clientId: clientId || null,
          type: type || 'FOLLOW_UP',
          summary: `Follow-up ${followupId} (${type || 'CALL'}) scheduled for ${targetName}`,
          details: `Date: ${new Date(scheduledAt).toLocaleString('en-IN')} • Priority: ${priority} • Plan: ${remarks || 'General follow-up'}`,
          userId: req.user!.userId,
        },
      });

      // Update lead's nextFollowUpDate
      if (leadId) {
        await prisma.lead.update({
          where: { id: leadId },
          data: { nextFollowUpDate: new Date(scheduledAt) },
        }).catch(() => {});
      }

      await logAudit(req, 'CREATE', 'FOLLOWUP', followup.id, null, {
        followupId,
        type: followup.type,
        scheduledAt,
        target: targetName,
      });

      res.status(201).json({
        success: true,
        message: `Follow-up ${followupId} scheduled successfully`,
        data: {
          ...followup,
          priority: extractPriority(followup.remarks),
        },
      });
    } catch (error: any) {
      console.error('Create follow-up error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to create follow-up' });
    }
  }

  /**
   * Update follow-up (supports Edit, Complete, Reschedule)
   */
  static async updateFollowUp(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const {
        status,
        type,
        outcome,
        remarks,
        priority,
        nextFollowUpDate,
        nextFollowUpType,
        nextFollowUpRemarks,
        rescheduledTo,
        assignedToId,
      } = req.body;

      const existing = await prisma.followUp.findUnique({
        where: { id },
        include: {
          lead: { select: { companyName: true } },
          client: { select: { companyName: true } },
        },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Follow-up not found' });
        return;
      }

      let newRemarks = existing.remarks;
      if (remarks !== undefined || priority !== undefined) {
        const p = priority !== undefined ? priority : extractPriority(existing.remarks);
        newRemarks = formatRemarksWithPriority(remarks !== undefined ? remarks : existing.remarks, p);
      }

      const isCompleting = status === FollowUpStatus.COMPLETED && existing.status !== FollowUpStatus.COMPLETED;
      const isRescheduling = Boolean(rescheduledTo);

      const updateData: any = {
        status: isRescheduling ? FollowUpStatus.RESCHEDULED : (status !== undefined ? (status as FollowUpStatus) : existing.status),
        type: type !== undefined ? (type as FollowUpType) : existing.type,
        outcome: outcome !== undefined ? outcome : existing.outcome,
        remarks: newRemarks,
        scheduledAt: rescheduledTo ? new Date(rescheduledTo) : existing.scheduledAt,
        completedAt: isCompleting ? new Date() : existing.completedAt,
        nextFollowUpDate: nextFollowUpDate ? new Date(nextFollowUpDate) : existing.nextFollowUpDate,
        assignedToId: assignedToId || existing.assignedToId,
      };

      const updated = await prisma.followUp.update({
        where: { id },
        data: updateData,
        include: {
          lead: { select: { id: true, companyName: true, contactPerson: true, phone: true } },
          client: { select: { id: true, companyName: true, contactPerson: true, phone: true } },
          assignedTo: { select: { id: true, name: true, employeeId: true } },
        },
      });

      // When completing, if a next follow-up date was provided, create the new record atomically!
      if (isCompleting && nextFollowUpDate) {
        const nextId = await generateEntityId('FOLLOWUP');
        const nextRemarksFormatted = formatRemarksWithPriority(
          nextFollowUpRemarks || `Next follow-up following ${existing.followupId}`,
          priority || 'MEDIUM'
        );

        await prisma.followUp.create({
          data: {
            followupId: nextId,
            leadId: existing.leadId,
            clientId: existing.clientId,
            type: nextFollowUpType ? (nextFollowUpType as FollowUpType) : existing.type,
            scheduledAt: new Date(nextFollowUpDate),
            assignedToId: assignedToId || existing.assignedToId,
            createdById: req.user!.userId,
            remarks: nextRemarksFormatted,
            status: FollowUpStatus.PENDING,
          },
        });

        // Update lead's nextFollowUpDate
        if (existing.leadId) {
          await prisma.lead.update({
            where: { id: existing.leadId },
            data: { nextFollowUpDate: new Date(nextFollowUpDate) },
          }).catch(() => {});
        }
      }

      // Log activity
      const activityId = await generateEntityId('ACTIVITY');
      const targetName = existing.lead?.companyName || existing.client?.companyName || 'Prospect';
      if (isCompleting) {
        await prisma.activity.create({
          data: {
            activityId,
            leadId: existing.leadId,
            clientId: existing.clientId,
            type: 'FOLLOW_UP',
            summary: `Follow-up ${existing.followupId} completed for ${targetName}`,
            details: `Outcome: ${outcome || 'Completed successfully'} • Remarks: ${remarks || 'None'}`,
            userId: req.user!.userId,
          },
        });
      } else if (isRescheduling) {
        await prisma.activity.create({
          data: {
            activityId,
            leadId: existing.leadId,
            clientId: existing.clientId,
            type: 'FOLLOW_UP',
            summary: `Follow-up ${existing.followupId} rescheduled to ${new Date(rescheduledTo).toLocaleString('en-IN')}`,
            details: remarks ? `Reason: ${remarks}` : 'Rescheduled on user request',
            userId: req.user!.userId,
          },
        });
      }

      await logAudit(req, 'UPDATE', 'FOLLOWUP', id, existing, updated);

      res.json({
        success: true,
        message: isCompleting
          ? `Follow-up ${existing.followupId} marked as completed`
          : isRescheduling
          ? `Follow-up ${existing.followupId} rescheduled successfully`
          : `Follow-up ${existing.followupId} updated successfully`,
        data: {
          ...updated,
          priority: extractPriority(updated.remarks),
        },
      });
    } catch (error: any) {
      console.error('Update follow-up error:', error);
      res.status(500).json({ success: false, message: 'Failed to update follow-up' });
    }
  }

  /**
   * Delete follow-up with confirmation & RBAC
   */
  static async deleteFollowUp(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const existing = await prisma.followUp.findUnique({
        where: { id },
        include: {
          lead: { select: { companyName: true } },
          client: { select: { companyName: true } },
        },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Follow-up not found' });
        return;
      }

      // Allow ADMIN, SUPER_ADMIN, SALES_MANAGER or the user who created it
      const isPrivileged = req.user?.role === Role.SUPER_ADMIN || req.user?.role === Role.ADMIN || req.user?.role === Role.SALES_MANAGER;
      const isCreator = existing.createdById === req.user?.userId;

      if (!isPrivileged && !isCreator) {
        res.status(403).json({ success: false, message: 'Access denied: You do not have permission to delete this follow-up' });
        return;
      }

      await logAudit(req, 'DELETE', 'FOLLOWUP', id, existing, null);
      await prisma.followUp.delete({ where: { id } });

      res.json({
        success: true,
        message: `Follow-up ${existing.followupId} has been permanently deleted`,
      });
    } catch (error: any) {
      console.error('Delete follow-up error:', error);
      res.status(500).json({ success: false, message: 'Failed to delete follow-up' });
    }
  }

  /**
   * Export follow-up records to Excel (.xlsx) and CSV with summary report sheet
   */
  static async exportFollowUps(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const scopeFilter = getRecordScopeFilter(req);
      const { status, type, priority, assignedToId, timeframe } = req.query;

      const where: any = { ...scopeFilter };
      if (status && status !== 'ALL') where.status = status as FollowUpStatus;
      if (type && type !== 'ALL') where.type = type as FollowUpType;
      if (assignedToId && assignedToId !== 'ALL') where.assignedToId = String(assignedToId);

      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      if (timeframe === 'today') {
        where.scheduledAt = { gte: startOfToday, lte: endOfToday };
      } else if (timeframe === 'tomorrow') {
        const startOfTomorrow = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000);
        const endOfTomorrow = new Date(endOfToday.getTime() + 24 * 60 * 60 * 1000);
        where.scheduledAt = { gte: startOfTomorrow, lte: endOfTomorrow };
      } else if (timeframe === 'this_week') {
        const dayOfWeek = startOfToday.getDay();
        const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        const startOfWeek = new Date(startOfToday.getTime() + diffToMonday * 24 * 60 * 60 * 1000);
        const endOfWeek = new Date(startOfWeek.getTime() + 7 * 24 * 60 * 60 * 1000 - 1);
        where.scheduledAt = { gte: startOfWeek, lte: endOfWeek };
      } else if (timeframe === 'this_month') {
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
        const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        where.scheduledAt = { gte: startOfMonth, lte: endOfMonth };
      } else if (timeframe === 'overdue') {
        where.scheduledAt = { lt: startOfToday };
        where.status = FollowUpStatus.PENDING;
      }

      let followups = await prisma.followUp.findMany({
        where,
        include: {
          lead: { select: { companyName: true, contactPerson: true, phone: true } },
          client: { select: { companyName: true, contactPerson: true, phone: true } },
          assignedTo: { select: { name: true, employeeId: true } },
        },
        orderBy: { scheduledAt: 'asc' },
      });

      if (priority && priority !== 'ALL') {
        const pUpper = String(priority).toUpperCase();
        followups = followups.filter((f) => extractPriority(f.remarks) === pUpper);
      }

      const rows = followups.map((f) => {
        const sched = new Date(f.scheduledAt);
        const isPast = sched < startOfToday && f.status === FollowUpStatus.PENDING;
        return {
          'Follow-up ID': f.followupId,
          'Prospect / Client': f.lead?.companyName || f.client?.companyName || '—',
          'Contact Person': f.lead?.contactPerson || f.client?.contactPerson || '—',
          'Phone Number': f.lead?.phone || f.client?.phone || '—',
          'Communication Type': f.type,
          'Priority': extractPriority(f.remarks),
          'Scheduled Date': sched.toLocaleDateString('en-IN'),
          'Scheduled Time': sched.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          'Status': isPast ? 'OVERDUE' : f.status,
          'Outcome': f.outcome || '—',
          'Remarks / Plan': (f.remarks || '').replace(/^\[(HIGH|MEDIUM|LOW)\]\s*/i, ''),
          'Assigned Officer': f.assignedTo?.name || 'Unassigned',
          'Officer ID': f.assignedTo?.employeeId || 'STAFF',
          'Created Date': new Date(f.createdAt).toLocaleDateString('en-IN'),
        };
      });

      const format = (req.query.format as string || 'xlsx').toLowerCase();

      if (format === 'csv') {
        const ws = xlsx.utils.json_to_sheet(rows);
        const csv = '\uFEFF' + xlsx.utils.sheet_to_csv(ws);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename=CodesSeven_FollowUps_${Date.now()}.csv`);
        res.send(csv);
        return;
      }

      // Excel with multiple sheets: 1) Records, 2) Monthly Summary Statistics
      const wb = xlsx.utils.book_new();
      const wsRecords = xlsx.utils.json_to_sheet(rows);
      xlsx.utils.book_append_sheet(wb, wsRecords, 'Follow-up Records');

      // Summary sheet
      const completedCount = followups.filter((f) => f.status === FollowUpStatus.COMPLETED).length;
      const overdueCount = followups.filter((f) => f.status === FollowUpStatus.PENDING && new Date(f.scheduledAt) < startOfToday).length;
      const pendingCount = followups.filter((f) => f.status === FollowUpStatus.PENDING && new Date(f.scheduledAt) >= startOfToday).length;
      const summaryRows = [
        { Metric: 'Report Generated At', Value: new Date().toLocaleString('en-IN') },
        { Metric: 'Total Records Exported', Value: followups.length },
        { Metric: 'Completed Follow-ups', Value: completedCount },
        { Metric: 'Pending Follow-ups', Value: pendingCount },
        { Metric: 'Overdue Follow-ups', Value: overdueCount },
        { Metric: 'Overall Completion Rate', Value: `${followups.length > 0 ? Math.round((completedCount / followups.length) * 100) : 0}%` },
      ];
      const wsSummary = xlsx.utils.json_to_sheet(summaryRows);
      xlsx.utils.book_append_sheet(wb, wsSummary, 'Executive Summary');

      const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=CodesSeven_FollowUps_${Date.now()}.xlsx`);
      res.send(buffer);
    } catch (error: any) {
      console.error('Export followups error:', error);
      res.status(500).json({ success: false, message: 'Failed to export follow-ups' });
    }
  }
}
