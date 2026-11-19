import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { getRecordScopeFilter } from '../middleware/rbacMiddleware';
import { logAudit } from '../middleware/auditMiddleware';
import { FollowUpStatus, FollowUpType, Role } from '@prisma/client';

export class FollowUpController {
  static async listFollowUps(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { status, type, leadId, clientId, assignedToId, upcoming, overdue } = req.query;
      const scopeFilter = getRecordScopeFilter(req);

      const where: any = {
        ...scopeFilter,
      };

      if (status) where.status = status as FollowUpStatus;
      if (type) where.type = type as FollowUpType;
      if (leadId) where.leadId = String(leadId);
      if (clientId) where.clientId = String(clientId);
      if (assignedToId) where.assignedToId = String(assignedToId);

      const now = new Date();
      if (upcoming === 'true') {
        where.scheduledAt = { gte: now };
        where.status = FollowUpStatus.PENDING;
      }

      if (overdue === 'true') {
        where.scheduledAt = { lt: now };
        where.status = FollowUpStatus.PENDING;
      }

      const followups = await prisma.followUp.findMany({
        where,
        include: {
          lead: { select: { id: true, leadId: true, companyName: true, contactPerson: true, phone: true, email: true } },
          client: { select: { id: true, clientId: true, companyName: true, contactPerson: true, phone: true, email: true } },
          assignedTo: { select: { id: true, name: true, employeeId: true } },
        },
        orderBy: { scheduledAt: 'asc' },
      });

      res.json({ success: true, data: followups });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve follow-ups' });
    }
  }

  static async getReminders(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      const scopeFilter = getRecordScopeFilter(req);

      const [todayPending, overdue] = await Promise.all([
        prisma.followUp.findMany({
          where: {
            ...scopeFilter,
            status: FollowUpStatus.PENDING,
            scheduledAt: { gte: startOfToday, lte: endOfToday },
          },
          include: {
            lead: { select: { id: true, leadId: true, companyName: true, phone: true } },
            client: { select: { id: true, clientId: true, companyName: true, phone: true } },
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
            lead: { select: { id: true, leadId: true, companyName: true, phone: true } },
            client: { select: { id: true, clientId: true, companyName: true, phone: true } },
          },
          orderBy: { scheduledAt: 'asc' },
        }),
      ]);

      res.json({
        success: true,
        data: {
          todayCount: todayPending.length,
          overdueCount: overdue.length,
          todayPending,
          overdue,
        },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve reminders' });
    }
  }

  static async createFollowUp(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { leadId, clientId, type, scheduledAt, remarks, assignedToId } = req.body;

      if (!scheduledAt || (!leadId && !clientId)) {
        res.status(400).json({ success: false, message: 'Scheduled date and lead or client ID are required' });
        return;
      }

      const followupId = await generateEntityId('FOLLOWUP');

      const followup = await prisma.followUp.create({
        data: {
          followupId,
          leadId: leadId || null,
          clientId: clientId || null,
          type: type ? (type as FollowUpType) : FollowUpType.CALL,
          scheduledAt: new Date(scheduledAt),
          remarks,
          status: FollowUpStatus.PENDING,
          assignedToId: assignedToId || req.user!.userId,
          createdById: req.user!.userId,
        },
      });

      // Also create an activity entry
      const activityId = await generateEntityId('ACTIVITY');
      await prisma.activity.create({
        data: {
          activityId,
          leadId: leadId || null,
          clientId: clientId || null,
          type: type || 'FOLLOW_UP',
          summary: `Follow-up scheduled (${type || 'CALL'}) for ${new Date(scheduledAt).toLocaleString('en-IN')}`,
          details: remarks || null,
          userId: req.user!.userId,
        },
      });

      // Update lead's nextFollowUpDate
      if (leadId) {
        await prisma.lead.update({
          where: { id: leadId },
          data: { nextFollowUpDate: new Date(scheduledAt) },
        });
      }

      await logAudit(req, 'CREATE', 'FOLLOWUP', followup.id, null, followup);

      res.status(201).json({
        success: true,
        message: `Follow-up created (${followupId})`,
        data: followup,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to create follow-up' });
    }
  }

  static async updateFollowUp(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { status, outcome, remarks, nextFollowUpDate, rescheduledTo } = req.body;

      const existing = await prisma.followUp.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ success: false, message: 'Follow-up not found' });
        return;
      }

      const updated = await prisma.followUp.update({
        where: { id },
        data: {
          status: status !== undefined ? (status as FollowUpStatus) : existing.status,
          outcome: outcome !== undefined ? outcome : existing.outcome,
          remarks: remarks !== undefined ? remarks : existing.remarks,
          scheduledAt: rescheduledTo ? new Date(rescheduledTo) : existing.scheduledAt,
          completedAt: status === FollowUpStatus.COMPLETED ? new Date() : existing.completedAt,
          nextFollowUpDate: nextFollowUpDate ? new Date(nextFollowUpDate) : existing.nextFollowUpDate,
        },
      });

      // If status is completed and nextFollowUpDate is given, create next follow-up
      if (status === FollowUpStatus.COMPLETED && nextFollowUpDate) {
        const nextId = await generateEntityId('FOLLOWUP');
        await prisma.followUp.create({
          data: {
            followupId: nextId,
            leadId: existing.leadId,
            clientId: existing.clientId,
            type: existing.type,
            scheduledAt: new Date(nextFollowUpDate),
            assignedToId: existing.assignedToId,
            createdById: req.user!.userId,
            remarks: `Next follow-up following ${existing.followupId}`,
          },
        });
      }

      res.json({ success: true, message: 'Follow-up updated', data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update follow-up' });
    }
  }
}
