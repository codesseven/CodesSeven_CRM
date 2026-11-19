import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { LeadStatus, FollowUpStatus, InvoiceStatus, Role } from '@prisma/client';

export class DashboardController {
  static async getAdminDashboard(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { startDate, endDate } = req.query;

      const dateFilter: any = {};
      if (startDate || endDate) {
        dateFilter.createdAt = {};
        if (startDate) dateFilter.createdAt.gte = new Date(String(startDate));
        if (endDate) dateFilter.createdAt.lte = new Date(String(endDate));
      }

      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

      const [
        totalLeads,
        newLeads,
        wonLeads,
        lostLeads,
        totalClients,
        activeProjects,
        pendingFollowUps,
        overdueFollowUps,
        proposalsCount,
        quotationsCount,
        invoices,
        employees,
        industryDistribution,
        recentLeads,
        recentTeamActivity,
      ] = await Promise.all([
        prisma.lead.count({ where: dateFilter }),
        prisma.lead.count({ where: { ...dateFilter, status: LeadStatus.NEW } }),
        prisma.lead.count({ where: { ...dateFilter, status: LeadStatus.WON } }),
        prisma.lead.count({ where: { ...dateFilter, status: LeadStatus.LOST } }),
        prisma.client.count(),
        prisma.project.count({ where: { status: { in: ['PLANNING', 'IN_PROGRESS', 'TESTING'] } } }),
        prisma.followUp.count({ where: { status: FollowUpStatus.PENDING } }),
        prisma.followUp.count({ where: { status: FollowUpStatus.PENDING, scheduledAt: { lt: startOfToday } } }),
        prisma.proposal.count({ where: dateFilter }),
        prisma.quotation.count({ where: dateFilter }),
        prisma.invoice.findMany({ select: { totalAmount: true, paidAmount: true, balanceAmount: true, status: true } }),
        prisma.user.findMany({
          where: { role: { not: Role.CLIENT } },
          select: {
            id: true,
            employeeId: true,
            name: true,
            email: true,
            role: true,
            phone: true,
            isActive: true,
            employeeProfile: { select: { designation: true, department: true } },
            _count: {
              select: {
                assignedLeads: true,
                assignedClients: true,
                createdFollowUps: true,
                assignedTasks: true,
              },
            },
            auditLogs: {
              take: 1,
              orderBy: { createdAt: 'desc' },
              select: { action: true, entity: true, createdAt: true },
            },
          },
        }),
        prisma.lead.groupBy({
          by: ['industryName'],
          _count: { id: true },
          orderBy: { _count: { id: 'desc' } },
          take: 8,
        }),
        prisma.lead.findMany({
          take: 6,
          orderBy: { createdAt: 'desc' },
          select: { id: true, leadId: true, companyName: true, contactPerson: true, phone: true, industryName: true, status: true, budget: true, createdAt: true },
        }),
        prisma.auditLog.findMany({
          take: 15,
          orderBy: { createdAt: 'desc' },
          include: {
            user: { select: { id: true, name: true, employeeId: true, role: true } },
          },
        }),
      ]);

      const totalRevenue = invoices.reduce((acc, inv) => acc + inv.paidAmount, 0);
      const outstandingPayments = invoices.reduce((acc, inv) => acc + inv.balanceAmount, 0);
      const totalBilled = invoices.reduce((acc, inv) => acc + inv.totalAmount, 0);
      const conversionRate = totalLeads > 0 ? ((wonLeads / totalLeads) * 100).toFixed(1) : '0';

      res.json({
        success: true,
        data: {
          metrics: {
            totalLeads,
            newLeads,
            qualifiedLeads: totalLeads - (newLeads + lostLeads),
            wonLeads,
            lostLeads,
            conversionRate: `${conversionRate}%`,
            totalClients,
            activeProjects,
            pendingFollowUps,
            overdueFollowUps,
            proposalsCount,
            quotationsCount,
            totalRevenue,
            outstandingPayments,
            totalBilled,
          },
          employeePerformance: employees.map((emp) => ({
            id: emp.id,
            employeeId: emp.employeeId,
            name: emp.name,
            role: emp.role,
            designation: emp.employeeProfile?.designation || 'Staff',
            department: emp.employeeProfile?.department || 'Operations',
            totalLeads: emp._count.assignedLeads,
            totalClients: emp._count.assignedClients,
            totalFollowUps: emp._count.createdFollowUps,
            totalTasks: emp._count.assignedTasks,
            lastActivity: emp.auditLogs[0] || null,
          })),
          industryDistribution: industryDistribution.map((i) => ({
            industry: i.industryName || 'Other',
            count: i._count.id,
          })),
          recentLeads,
          recentTeamActivity,
        },
      });
    } catch (error: any) {
      console.error('Admin dashboard error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve admin dashboard stats' });
    }
  }

  static async getEmployeeDashboard(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user!.userId;
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      const [
        myLeadsCount,
        myClientsCount,
        myWonLeadsCount,
        myProposalsCount,
        myQuotationsCount,
        todayFollowups,
        overdueFollowups,
        todayTasks,
        overdueTasks,
        recentLeads,
      ] = await Promise.all([
        prisma.lead.count({ where: { assignedToId: userId } }),
        prisma.client.count({ where: { assignedToId: userId } }),
        prisma.lead.count({ where: { assignedToId: userId, status: LeadStatus.WON } }),
        prisma.proposal.count({ where: { createdById: userId } }),
        prisma.quotation.count({ where: { createdById: userId } }),
        prisma.followUp.findMany({
          where: { assignedToId: userId, status: FollowUpStatus.PENDING, scheduledAt: { gte: startOfToday, lte: endOfToday } },
          include: { lead: { select: { companyName: true, phone: true } }, client: { select: { companyName: true, phone: true } } },
        }),
        prisma.followUp.findMany({
          where: { assignedToId: userId, status: FollowUpStatus.PENDING, scheduledAt: { lt: startOfToday } },
          include: { lead: { select: { companyName: true, phone: true } }, client: { select: { companyName: true, phone: true } } },
        }),
        prisma.task.findMany({
          where: { assignedToId: userId, status: { not: 'COMPLETED' }, dueDate: { gte: startOfToday, lte: endOfToday } },
        }),
        prisma.task.findMany({
          where: { assignedToId: userId, status: { not: 'COMPLETED' }, dueDate: { lt: startOfToday } },
        }),
        prisma.lead.findMany({
          where: { assignedToId: userId },
          take: 5,
          orderBy: { createdAt: 'desc' },
          select: { id: true, leadId: true, companyName: true, contactPerson: true, phone: true, industryName: true, status: true },
        }),
      ]);

      const conversionRate = myLeadsCount > 0 ? ((myWonLeadsCount / myLeadsCount) * 100).toFixed(1) : '0';

      res.json({
        success: true,
        data: {
          metrics: {
            myLeadsCount,
            myClientsCount,
            myWonLeadsCount,
            myProposalsCount,
            myQuotationsCount,
            conversionRate: `${conversionRate}%`,
            pendingFollowupsCount: todayFollowups.length,
            overdueFollowupsCount: overdueFollowups.length,
            todayTasksCount: todayTasks.length,
            overdueTasksCount: overdueTasks.length,
          },
          todayFollowups,
          overdueFollowups,
          todayTasks,
          overdueTasks,
          recentLeads,
        },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve employee dashboard' });
    }
  }
}
