import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import {
  LeadStatus,
  FollowUpStatus,
  InvoiceStatus,
  PaymentStatus,
  TaskStatus,
  ProjectStatus,
  Role,
} from '@prisma/client';

export class DashboardController {
  /**
   * Shared helper: Strictly fetch personal tasks, projects, follow-ups, and notifications
   * scoped ONLY to the authenticated user's userId (supports multi-assignee tasks).
   */
  private static async getPersonalWorkspaceData(userId: string) {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const [tasks, projects, todayFollowups, overdueFollowups, totalPendingFollowups, notifications, unreadNotifications] =
      await Promise.all([
        prisma.task.findMany({
          where: {
            OR: [
              { assignedToId: userId },
              { assignments: { some: { userId } } },
            ],
          },
          include: {
            project: { select: { id: true, projectId: true, title: true } },
            assignments: {
              where: { userId },
              select: { status: true, progressPercent: true },
            },
          },
          orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
        }),
        prisma.project.findMany({
          where: {
            OR: [
              { managerId: userId },
              { members: { some: { userId } } },
            ],
          },
          include: {
            client: { select: { id: true, companyName: true } },
            members: { where: { userId }, select: { role: true } },
          },
          orderBy: { updatedAt: 'desc' },
          take: 10,
        }),
        prisma.followUp.findMany({
          where: {
            assignedToId: userId,
            status: FollowUpStatus.PENDING,
            scheduledAt: { gte: startOfToday, lte: endOfToday },
          },
          include: {
            lead: { select: { companyName: true, phone: true } },
            client: { select: { companyName: true, phone: true } },
          },
          orderBy: { scheduledAt: 'asc' },
          take: 10,
        }),
        prisma.followUp.findMany({
          where: {
            assignedToId: userId,
            status: FollowUpStatus.PENDING,
            scheduledAt: { lt: startOfToday },
          },
          include: {
            lead: { select: { companyName: true, phone: true } },
            client: { select: { companyName: true, phone: true } },
          },
          orderBy: { scheduledAt: 'asc' },
          take: 10,
        }),
        prisma.followUp.count({
          where: { assignedToId: userId, status: FollowUpStatus.PENDING },
        }),
        prisma.notification.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take: 12,
        }),
        prisma.notification.count({
          where: { userId, isRead: false },
        }),
      ]);

    const enrichedTasks = tasks.map((t) => {
      const myAssign = t.assignments?.[0];
      const effectiveStatus = myAssign?.status || t.status;
      const effectiveProgress = myAssign?.progressPercent ?? t.progressPercent ?? 0;
      const isCompleted = effectiveStatus === TaskStatus.COMPLETED;
      const isCancelled = effectiveStatus === TaskStatus.CANCELLED;
      const isOverdue = Boolean(t.dueDate && new Date(t.dueDate) < now && !isCompleted && !isCancelled);
      return {
        id: t.id,
        taskId: t.taskId,
        title: t.title,
        priority: t.priority,
        status: effectiveStatus,
        progressPercent: effectiveProgress,
        dueDate: t.dueDate,
        project: t.project,
        isOverdue,
      };
    });

    const totalAssignedTasks = enrichedTasks.length;
    const completedTasksCount = enrichedTasks.filter((t) => t.status === TaskStatus.COMPLETED).length;
    const pendingTasksCount = enrichedTasks.filter(
      (t) => t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED
    ).length;
    const overdueTasksList = enrichedTasks.filter((t) => t.isOverdue);

    const enrichedProjects = projects.map((p) => ({
      id: p.id,
      projectId: p.projectId,
      title: p.title,
      status: p.status,
      priority: p.priority,
      progressPercent: p.progressPercent,
      targetEndDate: p.targetEndDate,
      client: p.client,
      myRole: p.managerId === userId ? 'Project Manager' : p.members?.[0]?.role || 'Team Member',
      isOverdue: Boolean(
        p.targetEndDate &&
          new Date(p.targetEndDate) < now &&
          p.status !== ProjectStatus.COMPLETED &&
          p.status !== ProjectStatus.CANCELLED
      ),
    }));

    return {
      personalMetrics: {
        assignedTasksCount: totalAssignedTasks,
        completedTasksCount,
        pendingTasksCount,
        overdueTasksCount: overdueTasksList.length,
        assignedProjectsCount: enrichedProjects.length,
        activeProjectsCount: enrichedProjects.filter(
          (p) => p.status !== ProjectStatus.COMPLETED && p.status !== ProjectStatus.CANCELLED
        ).length,
        todayFollowupsCount: todayFollowups.length,
        overdueFollowupsCount: overdueFollowups.length,
        totalPendingFollowupsCount: totalPendingFollowups,
        unreadNotificationsCount: unreadNotifications,
      },
      myTasks: enrichedTasks.slice(0, 10),
      overdueTasks: overdueTasksList.slice(0, 8),
      myProjects: enrichedProjects,
      todayFollowups,
      overdueFollowups,
      myNotifications: notifications,
    };
  }

  /**
   * 1. UNIFIED ROLE-SCOPED DASHBOARD ENDPOINT
   * Enforces role-specific widgets and data isolation purely from authenticated req.user.
   */
  static async getRoleDashboard(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const role = req.user.role;
      const userId = req.user.userId;

      if (role === Role.CLIENT) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Client accounts must use the Client Portal dashboard.',
        });
        return;
      }

      const personal = await DashboardController.getPersonalWorkspaceData(userId);

      // A. SUPER_ADMIN & ADMIN: Organization-wide / Administrative Command Center
      if (role === Role.SUPER_ADMIN || role === Role.ADMIN) {
        const isSuperAdmin = role === Role.SUPER_ADMIN;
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
          prisma.project.count({
            where: { status: { in: [ProjectStatus.PLANNING, ProjectStatus.IN_PROGRESS, ProjectStatus.TESTING, ProjectStatus.IN_REVIEW] } },
          }),
          prisma.followUp.count({ where: { status: FollowUpStatus.PENDING } }),
          prisma.followUp.count({ where: { status: FollowUpStatus.PENDING, scheduledAt: { lt: startOfToday } } }),
          prisma.proposal.count({ where: dateFilter }),
          prisma.quotation.count({ where: dateFilter }),
          prisma.invoice.findMany({
            where: { status: { not: InvoiceStatus.CANCELLED } },
            select: { totalAmount: true, paidAmount: true, balanceAmount: true, status: true },
          }),
          prisma.user.findMany({
            where: { role: { not: Role.CLIENT }, deletedAt: null },
            select: {
              id: true,
              employeeId: true,
              name: true,
              email: true,
              role: true,
              isActive: true,
              employeeProfile: { select: { designation: true, department: true } },
              _count: {
                select: {
                  assignedLeads: true,
                  assignedClients: true,
                  createdFollowUps: true,
                  assignedTasks: true,
                  taskAssignments: true,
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
            select: {
              id: true,
              leadId: true,
              companyName: true,
              contactPerson: true,
              phone: true,
              industryName: true,
              status: true,
              budget: true,
              createdAt: true,
            },
          }),
          prisma.auditLog.findMany({
            where: isSuperAdmin
              ? {}
              : { action: { notIn: ['RESET_PASSWORD', 'SOFT_DELETE', 'DELETE'] } },
            take: 15,
            orderBy: { createdAt: 'desc' },
            include: {
              user: { select: { id: true, name: true, employeeId: true, role: true } },
            },
          }),
        ]);

        const totalRevenue = invoices.reduce((acc, inv) => acc + inv.paidAmount, 0);
        const outstandingPayments = invoices.reduce((acc, inv) => acc + Math.max(0, inv.balanceAmount), 0);
        const totalBilled = invoices.reduce((acc, inv) => acc + inv.totalAmount, 0);
        const conversionRate = totalLeads > 0 ? ((wonLeads / totalLeads) * 100).toFixed(1) : '0';

        res.json({
          success: true,
          data: {
            roleScope: role,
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
              ...personal.personalMetrics,
            },
            ...personal,
            employeePerformance: employees.map((emp) => ({
              id: emp.id,
              employeeId: emp.employeeId,
              name: emp.name,
              email: emp.email,
              role: emp.role,
              designation: emp.employeeProfile?.designation || 'Staff',
              department: emp.employeeProfile?.department || 'Operations',
              totalLeads: emp._count.assignedLeads,
              totalClients: emp._count.assignedClients,
              totalFollowUps: emp._count.createdFollowUps,
              totalTasks: Math.max(emp._count.assignedTasks, emp._count.taskAssignments),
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
        return;
      }

      // B. SALES_MANAGER: Team Sales & Lead Performance (No financial revenue totals or system audit IP logs)
      if (role === Role.SALES_MANAGER) {
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        const [
          totalLeads,
          newLeads,
          wonLeads,
          lostLeads,
          proposalsCount,
          quotationsCount,
          pendingFollowUps,
          overdueFollowUps,
          industryDistribution,
          recentLeads,
          salesStaff,
        ] = await Promise.all([
          prisma.lead.count(),
          prisma.lead.count({ where: { status: LeadStatus.NEW } }),
          prisma.lead.count({ where: { status: LeadStatus.WON } }),
          prisma.lead.count({ where: { status: LeadStatus.LOST } }),
          prisma.proposal.count(),
          prisma.quotation.count(),
          prisma.followUp.count({ where: { status: FollowUpStatus.PENDING } }),
          prisma.followUp.count({ where: { status: FollowUpStatus.PENDING, scheduledAt: { lt: startOfToday } } }),
          prisma.lead.groupBy({
            by: ['industryName'],
            _count: { id: true },
            orderBy: { _count: { id: 'desc' } },
            take: 8,
          }),
          prisma.lead.findMany({
            take: 8,
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              leadId: true,
              companyName: true,
              contactPerson: true,
              phone: true,
              industryName: true,
              status: true,
              budget: true,
              createdAt: true,
            },
          }),
          prisma.user.findMany({
            where: {
              role: { in: [Role.SALES_MANAGER, Role.EMPLOYEE] },
              isActive: true,
              deletedAt: null,
            },
            select: {
              id: true,
              employeeId: true,
              name: true,
              email: true,
              role: true,
              employeeProfile: { select: { designation: true, department: true } },
              _count: {
                select: {
                  assignedLeads: true,
                  assignedClients: true,
                  createdFollowUps: true,
                  taskAssignments: true,
                },
              },
            },
          }),
        ]);

        const conversionRate = totalLeads > 0 ? ((wonLeads / totalLeads) * 100).toFixed(1) : '0';

        res.json({
          success: true,
          data: {
            roleScope: 'SALES_MANAGER',
            metrics: {
              totalLeads,
              newLeads,
              wonLeads,
              lostLeads,
              conversionRate: `${conversionRate}%`,
              proposalsCount,
              quotationsCount,
              pendingFollowUps,
              overdueFollowUps,
              ...personal.personalMetrics,
            },
            ...personal,
            employeePerformance: salesStaff.map((emp) => ({
              id: emp.id,
              employeeId: emp.employeeId,
              name: emp.name,
              email: emp.email,
              role: emp.role,
              designation: emp.employeeProfile?.designation || 'Sales Team',
              department: emp.employeeProfile?.department || 'Sales',
              totalLeads: emp._count.assignedLeads,
              totalClients: emp._count.assignedClients,
              totalFollowUps: emp._count.createdFollowUps,
              totalTasks: emp._count.taskAssignments,
              lastActivity: null,
            })),
            industryDistribution: industryDistribution.map((i) => ({
              industry: i.industryName || 'Other',
              count: i._count.id,
            })),
            recentLeads,
          },
        });
        return;
      }

      // C. ACCOUNTS: Authorized Financial & Billing Statistics ONLY
      if (role === Role.ACCOUNTS) {
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        const [invoices, validPayments, pendingReconciliationCount, recentInvoices, recentPayments] =
          await Promise.all([
            prisma.invoice.findMany({
              where: { status: { not: InvoiceStatus.CANCELLED } },
              select: {
                id: true,
                totalAmount: true,
                paidAmount: true,
                balanceAmount: true,
                status: true,
                dueDate: true,
              },
            }),
            prisma.payment.findMany({
              where: { status: { notIn: [PaymentStatus.REJECTED, PaymentStatus.FAILED] } },
              select: { amount: true, paymentDate: true, status: true },
            }),
            prisma.payment.count({
              where: { status: PaymentStatus.PENDING_VERIFICATION },
            }),
            prisma.invoice.findMany({
              where: { status: { not: InvoiceStatus.CANCELLED } },
              take: 6,
              orderBy: { invoiceDate: 'desc' },
              include: {
                client: { select: { companyName: true, gstin: true } },
              },
            }),
            prisma.payment.findMany({
              where: { status: { notIn: [PaymentStatus.REJECTED, PaymentStatus.FAILED] } },
              take: 6,
              orderBy: { paymentDate: 'desc' },
              include: {
                invoice: { select: { invoiceId: true, client: { select: { companyName: true } } } },
              },
            }),
          ]);

        const totalBilled = invoices.reduce((sum, i) => sum + Number(i.totalAmount || 0), 0);
        const totalRevenue = invoices.reduce((sum, i) => sum + Number(i.paidAmount || 0), 0);
        const outstandingPayments = invoices.reduce(
          (sum, i) => sum + Math.max(0, Number(i.balanceAmount || 0)),
          0
        );
        const overdueInvoicesCount = invoices.filter(
          (i) =>
            i.balanceAmount > 0 &&
            i.dueDate &&
            new Date(i.dueDate) < now &&
            i.status !== InvoiceStatus.PAID
        ).length;
        const monthlyCollection = validPayments
          .filter((p) => p.paymentDate && new Date(p.paymentDate) >= startOfMonth)
          .reduce((sum, p) => sum + Number(p.amount || 0), 0);

        res.json({
          success: true,
          data: {
            roleScope: 'ACCOUNTS',
            metrics: {
              totalBilled,
              totalRevenue,
              outstandingPayments,
              monthlyCollection,
              totalInvoicesCount: invoices.length,
              overdueInvoicesCount,
              pendingReconciliationCount,
              ...personal.personalMetrics,
            },
            ...personal,
            financeSummary: {
              recentInvoices,
              recentPayments,
            },
          },
        });
        return;
      }

      // D. EMPLOYEE (default strictly personal scope — NO other employees' private records!)
      const payload = await DashboardController.buildEmployeeDashboardPayload(userId);
      res.json({ success: true, data: payload });
    } catch (error: any) {
      console.error('Role dashboard error:', error);
      res.status(500).json({ success: false, message: 'Failed to load dashboard data' });
    }
  }

  private static async buildEmployeeDashboardPayload(userId: string) {
    const personal = await DashboardController.getPersonalWorkspaceData(userId);
    const [myLeadsCount, myClientsCount, myWonLeadsCount, myProposalsCount, myQuotationsCount, recentLeads] =
      await Promise.all([
        prisma.lead.count({ where: { assignedToId: userId } }),
        prisma.client.count({ where: { assignedToId: userId } }),
        prisma.lead.count({ where: { assignedToId: userId, status: LeadStatus.WON } }),
        prisma.proposal.count({ where: { createdById: userId } }),
        prisma.quotation.count({ where: { createdById: userId } }),
        prisma.lead.findMany({
          where: { assignedToId: userId },
          take: 5,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            leadId: true,
            companyName: true,
            contactPerson: true,
            phone: true,
            industryName: true,
            status: true,
            budget: true,
          },
        }),
      ]);

    const conversionRate = myLeadsCount > 0 ? ((myWonLeadsCount / myLeadsCount) * 100).toFixed(1) : '0';

    return {
      roleScope: 'EMPLOYEE',
      metrics: {
        ...personal.personalMetrics,
        myLeadsCount,
        myClientsCount,
        myWonLeadsCount,
        myProposalsCount,
        myQuotationsCount,
        conversionRate: `${conversionRate}%`,
        pendingFollowupsCount: personal.todayFollowups.length,
        todayTasksCount: personal.myTasks.filter((t) => t.status !== TaskStatus.COMPLETED).length,
      },
      ...personal,
      recentLeads,
    };
  }

  // Preserved backward-compatible handlers delegating cleanly to strict role scoping
  static async getAdminDashboard(req: AuthenticatedRequest, res: Response): Promise<void> {
    if (!req.user || (req.user.role !== Role.SUPER_ADMIN && req.user.role !== Role.ADMIN)) {
      res.status(403).json({
        success: false,
        message: 'Forbidden: Administrative dashboard access requires Super Admin or Admin role.',
      });
      return;
    }
    return DashboardController.getRoleDashboard(req, res);
  }

  static async getEmployeeDashboard(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user || req.user.role === Role.CLIENT) {
        res.status(403).json({ success: false, message: 'Forbidden' });
        return;
      }
      const payload = await DashboardController.buildEmployeeDashboardPayload(req.user.userId);
      res.json({ success: true, data: payload });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve employee dashboard' });
    }
  }
}
