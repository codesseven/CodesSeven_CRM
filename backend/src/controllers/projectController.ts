import fs from 'fs';
import { Response } from 'express';
import ExcelJS from 'exceljs';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { logAudit } from '../middleware/auditMiddleware';
import { PDFService } from '../services/pdfService';
import { SettingsService } from '../services/settingsService';
import {
  PROJECT_PRIVATE_STORAGE_DIR,
  resolvePrivateProjectFilePath,
  savePrivateProjectFile,
} from '../middleware/projectUploadMiddleware';
import { ProjectStatus, Priority, Role, TaskStatus } from '@prisma/client';
import path from 'path';

interface NormalizedMemberInput {
  userId: string;
  role: string;
  responsibility?: string | null;
}

export class ProjectController {
  private static isAdminUser(userRole?: Role): boolean {
    return userRole === Role.SUPER_ADMIN || userRole === Role.ADMIN;
  }

  private static buildProjectVisibilityWhere(userId: string) {
    return {
      OR: [
        { managerId: userId },
        { members: { some: { userId } } },
        {
          tasks: {
            some: {
              OR: [
                { assignedToId: userId },
                { assignments: { some: { userId } } },
              ],
            },
          },
        },
      ],
    };
  }

  private static isProjectParticipant(
    userId: string,
    project: {
      managerId: string;
      members?: { userId: string }[];
      tasks?: { assignedToId: string | null; assignments?: { userId: string }[] }[];
    }
  ): boolean {
    if (project.managerId === userId) return true;
    if (project.members?.some((m) => m.userId === userId)) return true;
    if (
      project.tasks?.some(
        (t) =>
          t.assignedToId === userId ||
          Boolean(t.assignments?.some((a) => a.userId === userId))
      )
    ) {
      return true;
    }
    return false;
  }

  private static async findProjectWithAccess(
    idOrCode: string,
    user: { userId: string; role: Role }
  ): Promise<{ project: any | null; canView: boolean; canManage: boolean }> {
    const project = await prisma.project.findFirst({
      where: { OR: [{ id: idOrCode }, { projectId: idOrCode }] },
      include: {
        members: { select: { userId: true, role: true } },
        tasks: {
          select: {
            id: true,
            assignedToId: true,
            assignments: { select: { userId: true } },
          },
        },
      },
    });

    if (!project) {
      return { project: null, canView: false, canManage: false };
    }

    const isAdmin = ProjectController.isAdminUser(user.role);
    const isManager = project.managerId === user.userId;
    const canView = isAdmin || ProjectController.isProjectParticipant(user.userId, project);
    const canManage = isAdmin || isManager;

    return { project, canView, canManage };
  }

  private static async logProjectActivity(params: {
    projectId: string;
    userId: string;
    type: string;
    summary: string;
    details?: string | null;
  }) {
    const activityId = await generateEntityId('ACTIVITY');
    return prisma.activity.create({
      data: {
        activityId,
        type: params.type,
        summary: params.summary.slice(0, 240),
        details: params.details || null,
        projectId: params.projectId,
        userId: params.userId,
      },
    });
  }

  private static parseMembersPayload(
    membersInput: any,
    memberIdsInput: any
  ): NormalizedMemberInput[] | null {
    if (Array.isArray(membersInput)) {
      const seen = new Set<string>();
      const out: NormalizedMemberInput[] = [];
      for (const item of membersInput) {
        const uid = typeof item === 'string' ? item.trim() : String(item?.userId || '').trim();
        if (!uid || seen.has(uid)) continue;
        seen.add(uid);
        out.push({
          userId: uid,
          role: typeof item === 'object' && item?.role ? String(item.role).trim() : 'Developer',
          responsibility:
            typeof item === 'object' && item?.responsibility
              ? String(item.responsibility).trim()
              : null,
        });
      }
      return out;
    }

    if (Array.isArray(memberIdsInput)) {
      const seen = new Set<string>();
      const out: NormalizedMemberInput[] = [];
      for (const uidRaw of memberIdsInput) {
        const uid = String(uidRaw || '').trim();
        if (!uid || seen.has(uid)) continue;
        seen.add(uid);
        out.push({ userId: uid, role: 'Team Member', responsibility: null });
      }
      return out;
    }

    return null;
  }

  private static computeBudgetAndAnalytics(project: any, activeProjectCountMap: Map<string, number>) {
    const now = new Date();
    const milestones: any[] = Array.isArray(project.milestones) ? project.milestones : [];
    const tasks: any[] = Array.isArray(project.tasks) ? project.tasks : [];
    const invoices: any[] = Array.isArray(project.invoices) ? project.invoices : [];
    const expenses: any[] = Array.isArray(project.expenses) ? project.expenses : [];
    const members: any[] = Array.isArray(project.members) ? project.members : [];

    // Live Budget & Payments calculation from PostgreSQL records
    const estimatedBudget = Number(project.budget || 0);
    const expensesSum = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const actualExpenses = expenses.length > 0 ? expensesSum : Number(project.spent || 0);
    const validInvoices = invoices.filter(
      (inv) => inv.status !== 'CANCELLED' && inv.status !== 'VOID'
    );
    const totalInvoiced = validInvoices.reduce((sum, inv) => sum + Number(inv.totalAmount || 0), 0);
    const paymentsReceived = validInvoices.reduce((sum, inv) => {
      const validPayments = Array.isArray(inv.payments)
        ? inv.payments
            .filter((p: any) => p.status !== 'REJECTED' && p.status !== 'FAILED')
            .reduce((ps: number, p: any) => ps + Number(p.amount || 0), 0)
        : 0;
      // Prefer Invoice.paidAmount if synced, fallback to sum of valid payments
      return sum + Math.max(Number(inv.paidAmount || 0), validPayments);
    }, 0);
    const outstandingAmount = Math.max(0, totalInvoiced - paymentsReceived);
    const remainingBudget = estimatedBudget - actualExpenses;
    const budgetUtilizationPercent =
      estimatedBudget > 0 ? Math.round((actualExpenses / estimatedBudget) * 100) : 0;

    // Milestone & Task progress metrics
    const enrichedMilestones = milestones.map((m) => {
      const mProgress =
        m.status === 'COMPLETED' ? 100 : Math.min(100, Math.max(0, Number(m.progressPercent || 0)));
      const mOverdue = Boolean(
        m.dueDate && new Date(m.dueDate) < now && m.status !== 'COMPLETED'
      );
      return {
        ...m,
        progressPercent: mProgress,
        isOverdue: mOverdue,
      };
    });

    const milestonesTotal = enrichedMilestones.length;
    const milestonesCompleted = enrichedMilestones.filter((m) => m.status === 'COMPLETED').length;
    const milestonesOverdue = enrichedMilestones.filter((m) => m.isOverdue).length;

    const enrichedTasks = tasks.map((t) => {
      const isOverdue = Boolean(
        t.dueDate &&
          new Date(t.dueDate) < now &&
          t.status !== TaskStatus.COMPLETED &&
          t.status !== TaskStatus.CANCELLED
      );
      return { ...t, isOverdue };
    });

    const tasksTotal = enrichedTasks.length;
    const tasksCompleted = enrichedTasks.filter((t) => t.status === TaskStatus.COMPLETED).length;
    const tasksPending = enrichedTasks.filter(
      (t) => t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED
    ).length;
    const tasksOverdue = enrichedTasks.filter((t) => t.isOverdue).length;

    // Overall Progress: explicit progressPercent or derived from milestones/tasks if 0
    let computedProgress = Number(project.progressPercent || 0);
    if (project.status === ProjectStatus.COMPLETED) {
      computedProgress = 100;
    } else if (computedProgress === 0 && milestonesTotal > 0) {
      computedProgress = Math.round(
        enrichedMilestones.reduce((acc, m) => acc + m.progressPercent, 0) / milestonesTotal
      );
    } else if (computedProgress === 0 && tasksTotal > 0) {
      computedProgress = Math.round((tasksCompleted / tasksTotal) * 100);
    }

    // Employee-wise workload & performance across Manager + Project Members + Task Assignees
    const perfMap = new Map<
      string,
      {
        userId: string;
        name: string;
        employeeId?: string;
        email?: string;
        projectRole: string;
        responsibility?: string | null;
        assignedTasks: number;
        completedTasks: number;
        pendingTasks: number;
        overdueTasks: number;
        activeProjectsCount: number;
        completionRate: number;
      }
    >();

    if (project.manager) {
      perfMap.set(project.manager.id, {
        userId: project.manager.id,
        name: project.manager.name,
        employeeId: project.manager.employeeId,
        email: project.manager.email,
        projectRole: 'Project Manager',
        responsibility: 'Overall Delivery & Stakeholder Management',
        assignedTasks: 0,
        completedTasks: 0,
        pendingTasks: 0,
        overdueTasks: 0,
        activeProjectsCount: activeProjectCountMap.get(project.manager.id) || 1,
        completionRate: 0,
      });
    }

    for (const m of members) {
      if (!m.user) continue;
      if (perfMap.has(m.user.id)) {
        const existing = perfMap.get(m.user.id)!;
        if (m.role && m.role !== 'Team Member') {
          existing.projectRole = `Project Manager / ${m.role}`;
        }
        if (m.responsibility) existing.responsibility = m.responsibility;
      } else {
        perfMap.set(m.user.id, {
          userId: m.user.id,
          name: m.user.name,
          employeeId: m.user.employeeId,
          email: m.user.email,
          projectRole: m.role || 'Team Member',
          responsibility: m.responsibility || null,
          assignedTasks: 0,
          completedTasks: 0,
          pendingTasks: 0,
          overdueTasks: 0,
          activeProjectsCount: activeProjectCountMap.get(m.user.id) || 1,
          completionRate: 0,
        });
      }
    }

    for (const t of enrichedTasks) {
      const assigneesMap = new Map<string, { id: string; name: string; employeeId?: string; status: string }>();
      if (Array.isArray(t.assignments) && t.assignments.length > 0) {
        for (const a of t.assignments) {
          if (a.user) {
            assigneesMap.set(a.user.id, {
              id: a.user.id,
              name: a.user.name,
              employeeId: a.user.employeeId,
              status: a.status,
            });
          }
        }
      } else if (t.assignedTo) {
        assigneesMap.set(t.assignedTo.id, {
          id: t.assignedTo.id,
          name: t.assignedTo.name,
          employeeId: t.assignedTo.employeeId,
          status: t.status,
        });
      }

      for (const a of assigneesMap.values()) {
        if (!perfMap.has(a.id)) {
          perfMap.set(a.id, {
            userId: a.id,
            name: a.name,
            employeeId: a.employeeId,
            projectRole: 'Task Assignee',
            responsibility: null,
            assignedTasks: 0,
            completedTasks: 0,
            pendingTasks: 0,
            overdueTasks: 0,
            activeProjectsCount: activeProjectCountMap.get(a.id) || 1,
            completionRate: 0,
          });
        }
        const entry = perfMap.get(a.id)!;
        entry.assignedTasks += 1;
        const isDone = a.status === TaskStatus.COMPLETED || t.status === TaskStatus.COMPLETED;
        if (isDone) {
          entry.completedTasks += 1;
        } else if (t.status !== TaskStatus.CANCELLED) {
          entry.pendingTasks += 1;
          if (t.isOverdue) entry.overdueTasks += 1;
        }
      }
    }

    const employeePerformance = Array.from(perfMap.values()).map((emp) => ({
      ...emp,
      completionRate:
        emp.assignedTasks > 0 ? Math.round((emp.completedTasks / emp.assignedTasks) * 100) : 0,
    }));

    return {
      isOverdue: Boolean(
        project.targetEndDate &&
          new Date(project.targetEndDate) < now &&
          project.status !== ProjectStatus.COMPLETED &&
          project.status !== ProjectStatus.CANCELLED
      ),
      enrichedMilestones,
      enrichedTasks,
      budgetSummary: {
        estimatedBudget,
        actualExpenses,
        totalInvoiced,
        paymentsReceived,
        outstandingAmount,
        remainingBudget,
        budgetUtilizationPercent,
      },
      metrics: {
        overallProgress: computedProgress,
        milestonesTotal,
        milestonesCompleted,
        milestonesOverdue,
        tasksTotal,
        tasksCompleted,
        tasksPending,
        tasksOverdue,
        estimatedBudget,
        actualExpenses,
        paymentsReceived,
        outstandingAmount,
        remainingBudget,
        budgetUtilizationPercent,
      },
      employeePerformance,
    };
  }

  /**
   * 1. LIST PROJECTS with ROLE-BASED VISIBILITY
   */
  static async listProjects(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { status, priority, clientId, managerId, search } = req.query;
      const isAdmin = ProjectController.isAdminUser(req.user.role);
      const andConditions: any[] = [];

      if (!isAdmin) {
        andConditions.push(ProjectController.buildProjectVisibilityWhere(req.user.userId));
      } else if (managerId && managerId !== 'ALL') {
        andConditions.push({ managerId: String(managerId) });
      }

      if (status && status !== 'ALL') {
        if (status === 'IN_REVIEW' || status === 'TESTING') {
          andConditions.push({ status: { in: [ProjectStatus.IN_REVIEW, ProjectStatus.TESTING] } });
        } else {
          andConditions.push({ status: status as ProjectStatus });
        }
      }

      if (priority && priority !== 'ALL') {
        andConditions.push({ priority: priority as Priority });
      }

      if (clientId && clientId !== 'ALL') {
        andConditions.push({ clientId: String(clientId) });
      }

      if (search) {
        const queryStr = String(search).trim();
        andConditions.push({
          OR: [
            { title: { contains: queryStr, mode: 'insensitive' } },
            { projectId: { contains: queryStr, mode: 'insensitive' } },
            { client: { companyName: { contains: queryStr, mode: 'insensitive' } } },
          ],
        });
      }

      const where = andConditions.length > 0 ? { AND: andConditions } : {};

      const projects = await prisma.project.findMany({
        where,
        include: {
          client: { select: { id: true, clientId: true, companyName: true, contactPerson: true, phone: true } },
          manager: { select: { id: true, name: true, employeeId: true, email: true } },
          members: {
            include: {
              user: { select: { id: true, name: true, employeeId: true, role: true } },
            },
          },
          milestones: {
            include: {
              assignees: {
                include: { user: { select: { id: true, name: true, employeeId: true } } },
              },
            },
            orderBy: { order: 'asc' },
          },
          expenses: { select: { amount: true } },
          _count: {
            select: { tasks: true, milestones: true, invoices: true, documents: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      const now = new Date();
      const enriched = projects.map((p) => {
        const expensesSum = p.expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
        const spent = p.expenses.length > 0 ? expensesSum : Number(p.spent || 0);
        const isOverdue = Boolean(
          p.targetEndDate &&
            new Date(p.targetEndDate) < now &&
            p.status !== ProjectStatus.COMPLETED &&
            p.status !== ProjectStatus.CANCELLED
        );
        return {
          ...p,
          spent,
          isOverdue,
          canManage: isAdmin || p.managerId === req.user!.userId,
        };
      });

      res.json({ success: true, count: enriched.length, data: enriched });
    } catch (error: any) {
      console.error('List projects error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve projects' });
    }
  }

  /**
   * 2. GET FULL PROJECT WORKSPACE BY ID
   */
  static async getProjectById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;

      const project = await prisma.project.findFirst({
        where: { OR: [{ id }, { projectId: id }] },
        include: {
          client: true,
          manager: { select: { id: true, name: true, email: true, employeeId: true, role: true } },
          members: {
            include: {
              user: { select: { id: true, name: true, employeeId: true, role: true, email: true } },
            },
            orderBy: { createdAt: 'asc' },
          },
          milestones: {
            include: {
              assignees: {
                include: { user: { select: { id: true, name: true, employeeId: true } } },
              },
              tasks: {
                select: { id: true, taskId: true, title: true, status: true, progressPercent: true },
              },
            },
            orderBy: [{ order: 'asc' }, { dueDate: 'asc' }],
          },
          tasks: {
            include: {
              assignedTo: { select: { id: true, name: true, employeeId: true, email: true } },
              createdBy: { select: { id: true, name: true, employeeId: true } },
              milestone: { select: { id: true, title: true } },
              assignments: {
                include: {
                  user: { select: { id: true, name: true, employeeId: true, email: true, role: true } },
                },
              },
              taskAttachments: {
                select: {
                  id: true,
                  originalName: true,
                  mimeType: true,
                  fileSize: true,
                  createdAt: true,
                },
              },
            },
            orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
          },
          invoices: {
            include: {
              payments: {
                orderBy: { paymentDate: 'desc' },
              },
            },
            orderBy: { invoiceDate: 'desc' },
          },
          documents: {
            include: {
              uploadedBy: { select: { id: true, name: true, employeeId: true, role: true } },
            },
            orderBy: { createdAt: 'desc' },
          },
          expenses: {
            include: {
              recordedBy: { select: { id: true, name: true, employeeId: true } },
            },
            orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
          },
          activities: {
            include: {
              user: { select: { id: true, name: true, employeeId: true, role: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 100,
          },
        },
      });

      if (!project) {
        res.status(404).json({ success: false, message: 'Project not found' });
        return;
      }

      const isAdmin = ProjectController.isAdminUser(req.user.role);
      const isManager = project.managerId === req.user.userId;
      if (!isAdmin && !ProjectController.isProjectParticipant(req.user.userId, project)) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have access to this project workspace',
        });
        return;
      }

      // Compute active projects count per member/manager for workload indicators
      const teamUserIds = Array.from(
        new Set([project.managerId, ...project.members.map((m) => m.userId)])
      ).filter(Boolean);

      const activeProjectCountMap = new Map<string, number>();
      if (teamUserIds.length > 0) {
        const activeMemberships = await prisma.project.findMany({
          where: {
            status: { notIn: [ProjectStatus.COMPLETED, ProjectStatus.CANCELLED] },
            OR: [
              { managerId: { in: teamUserIds } },
              { members: { some: { userId: { in: teamUserIds } } } },
            ],
          },
          select: {
            id: true,
            managerId: true,
            members: { select: { userId: true } },
          },
        });

        for (const uid of teamUserIds) {
          const count = activeMemberships.filter(
            (ap) => ap.managerId === uid || ap.members.some((am) => am.userId === uid)
          ).length;
          activeProjectCountMap.set(uid, count);
        }
      }

      const computed = ProjectController.computeBudgetAndAnalytics(project, activeProjectCountMap);

      res.json({
        success: true,
        data: {
          ...project,
          spent: computed.budgetSummary.actualExpenses,
          isOverdue: computed.isOverdue,
          milestones: computed.enrichedMilestones,
          tasks: computed.enrichedTasks,
          budgetSummary: computed.budgetSummary,
          metrics: computed.metrics,
          employeePerformance: computed.employeePerformance,
          permissions: {
            isAdmin,
            isProjectManager: isManager,
            canManageProject: isAdmin || isManager,
            canManageTeam: isAdmin || isManager,
            canChangeManager: isAdmin,
            canManageBudget: isAdmin || isManager,
            canUploadDocuments: true,
          },
        },
      });
    } catch (error: any) {
      console.error('Get project error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve project workspace' });
    }
  }

  /**
   * 3. CREATE NEW PROJECT (Super Admin & Admin Only)
   */
  static async createProject(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const {
        title,
        description,
        clientId,
        leadId,
        managerId,
        startDate,
        targetEndDate,
        priority = Priority.MEDIUM,
        status = ProjectStatus.PLANNING,
        budget = 0,
        stagingUrl,
        liveUrl,
        internalNotes,
        memberIds = [],
        members,
        milestones = [],
      } = req.body;

      if (!title || !String(title).trim()) {
        res.status(400).json({ success: false, message: 'Project title is required' });
        return;
      }
      if (!clientId) {
        res.status(400).json({ success: false, message: 'Client / Company is required' });
        return;
      }

      const projectId = await generateEntityId('PROJECT');
      const createdActId = await generateEntityId('ACTIVITY');
      const normalizedMembers = ProjectController.parseMembersPayload(members, memberIds) || [];
      const assignedActId =
        normalizedMembers.length > 0 ? await generateEntityId('ACTIVITY') : null;

      const project = await prisma.$transaction(async (tx) => {
        const created = await tx.project.create({
          data: {
            projectId,
            title: String(title).trim(),
            description: description?.trim() || null,
            clientId,
            leadId: leadId || null,
            managerId: managerId || req.user!.userId,
            startDate: startDate ? new Date(startDate) : new Date(),
            targetEndDate: targetEndDate ? new Date(targetEndDate) : null,
            priority: (priority as Priority) || Priority.MEDIUM,
            status: (status as ProjectStatus) || ProjectStatus.PLANNING,
            budget: Number(budget) || 0,
            stagingUrl: stagingUrl || null,
            liveUrl: liveUrl || null,
            internalNotes: internalNotes || null,
            members: {
              create: normalizedMembers.map((m) => ({
                userId: m.userId,
                role: m.role || 'Developer',
                responsibility: m.responsibility || null,
              })),
            },
            milestones: {
              create: Array.isArray(milestones)
                ? milestones.map((m: any, idx: number) => ({
                    title: m.title,
                    description: m.description || null,
                    startDate: m.startDate ? new Date(m.startDate) : null,
                    dueDate: m.dueDate ? new Date(m.dueDate) : null,
                    status: m.status || 'PENDING',
                    progressPercent: Number(m.progressPercent || 0),
                    remarks: m.remarks || null,
                    order: idx + 1,
                  }))
                : [],
            },
          },
          include: {
            client: { select: { id: true, companyName: true } },
            manager: { select: { id: true, name: true } },
            members: { include: { user: { select: { id: true, name: true, employeeId: true } } } },
            milestones: true,
          },
        });

        await tx.activity.create({
          data: {
            activityId: createdActId,
            type: 'PROJECT_CREATED',
            summary: `Project ${projectId} created: ${created.title}`,
            details: `Managed by ${created.manager?.name || req.user!.name}`,
            projectId: created.id,
            clientId: created.clientId,
            userId: req.user!.userId,
          },
        });

        if (assignedActId && created.members.length > 0) {
          await tx.activity.create({
            data: {
              activityId: assignedActId,
              type: 'EMPLOYEE_ASSIGNED',
              summary: `Initial team assigned (${created.members.length} members)`,
              details: created.members.map((m) => `${m.user.name} (${m.role})`).join(', '),
              projectId: created.id,
              userId: req.user!.userId,
            },
          });
        }

        return created;
      });

      await logAudit(req, 'CREATE', 'PROJECT', project.id, null, { projectId, title });

      res.status(201).json({
        success: true,
        message: `Project ${projectId} created successfully`,
        data: project,
      });
    } catch (error: any) {
      console.error('Create project error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to create project' });
    }
  }

  /**
   * 4. UPDATE PROJECT (Super Admin, Admin, or assigned Project Manager)
   */
  static async updateProject(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const existingProject = await prisma.project.findUnique({ where: { id } });
      if (!existingProject) {
        res.status(404).json({ success: false, message: 'Project not found' });
        return;
      }

      const isAdmin = ProjectController.isAdminUser(req.user.role);
      const isManager = existingProject.managerId === req.user.userId;
      if (!isAdmin && !isManager) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin, Admin, or the assigned Project Manager can edit this project.',
        });
        return;
      }

      const {
        title,
        description,
        clientId,
        managerId,
        priority,
        status,
        startDate,
        targetEndDate,
        actualEndDate,
        progressPercent,
        budget,
        spent,
        stagingUrl,
        liveUrl,
        internalNotes,
        memberIds,
        members,
      } = req.body;

      // Only Super Admin / Admin can reassign Project Manager or change Client / Budget ceiling
      if (!isAdmin) {
        if (managerId !== undefined && managerId !== existingProject.managerId) {
          res.status(403).json({
            success: false,
            message: 'Forbidden: Only Super Admin or Admin can change the Project Manager.',
          });
          return;
        }
        if (clientId !== undefined && clientId !== existingProject.clientId) {
          res.status(403).json({
            success: false,
            message: 'Forbidden: Only Super Admin or Admin can reassign the project client.',
          });
          return;
        }
      }

      const updateData: any = {};
      if (title !== undefined) updateData.title = String(title).trim();
      if (description !== undefined) updateData.description = description;
      if (clientId !== undefined && isAdmin) updateData.clientId = clientId;
      if (managerId !== undefined && isAdmin) updateData.managerId = managerId;
      if (priority !== undefined) updateData.priority = priority as Priority;
      if (status !== undefined) updateData.status = status as ProjectStatus;
      if (startDate !== undefined) updateData.startDate = startDate ? new Date(startDate) : null;
      if (targetEndDate !== undefined) updateData.targetEndDate = targetEndDate ? new Date(targetEndDate) : null;
      if (actualEndDate !== undefined) updateData.actualEndDate = actualEndDate ? new Date(actualEndDate) : null;
      if (progressPercent !== undefined) {
        updateData.progressPercent = Math.min(100, Math.max(0, parseInt(progressPercent, 10) || 0));
      }
      if (budget !== undefined && isAdmin) updateData.budget = Number(budget);
      if (spent !== undefined) updateData.spent = Number(spent);
      if (stagingUrl !== undefined) updateData.stagingUrl = stagingUrl;
      if (liveUrl !== undefined) updateData.liveUrl = liveUrl;
      if (internalNotes !== undefined) updateData.internalNotes = internalNotes;

      if (status === ProjectStatus.COMPLETED && updateData.actualEndDate === undefined && !existingProject.actualEndDate) {
        updateData.actualEndDate = new Date();
      }
      if (status === ProjectStatus.COMPLETED && updateData.progressPercent === undefined) {
        updateData.progressPercent = 100;
      }

      const normalizedMembers = ProjectController.parseMembersPayload(members, memberIds);

      const statusActId =
        status !== undefined && status !== existingProject.status
          ? await generateEntityId('ACTIVITY')
          : null;
      const progressActId =
        progressPercent !== undefined && Number(progressPercent) !== existingProject.progressPercent
          ? await generateEntityId('ACTIVITY')
          : null;
      const teamActId = normalizedMembers ? await generateEntityId('ACTIVITY') : null;

      const updated = await prisma.$transaction(async (tx) => {
        if (normalizedMembers) {
          await tx.projectMember.deleteMany({ where: { projectId: id } });
          if (normalizedMembers.length > 0) {
            await tx.projectMember.createMany({
              data: normalizedMembers.map((m) => ({
                projectId: id,
                userId: m.userId,
                role: m.role || 'Developer',
                responsibility: m.responsibility || null,
              })),
              skipDuplicates: true,
            });
          }
        }

        const proj = await tx.project.update({
          where: { id },
          data: updateData,
          include: {
            client: { select: { id: true, companyName: true } },
            manager: { select: { id: true, name: true } },
            members: {
              include: { user: { select: { id: true, name: true, employeeId: true, role: true } } },
            },
          },
        });

        if (statusActId) {
          await tx.activity.create({
            data: {
              activityId: statusActId,
              type: 'PROJECT_STATUS_CHANGED',
              summary: `Status changed from ${existingProject.status} to ${proj.status}`,
              details: `Updated by ${req.user!.name}`,
              projectId: id,
              userId: req.user!.userId,
            },
          });
        }

        if (progressActId) {
          await tx.activity.create({
            data: {
              activityId: progressActId,
              type: 'PROGRESS_UPDATED',
              summary: `Project progress updated to ${proj.progressPercent}%`,
              details: `Previous progress: ${existingProject.progressPercent}%`,
              projectId: id,
              userId: req.user!.userId,
            },
          });
        }

        if (teamActId) {
          await tx.activity.create({
            data: {
              activityId: teamActId,
              type: 'EMPLOYEE_ASSIGNED',
              summary: `Team updated (${proj.members.length} assigned member(s))`,
              details: proj.members.map((m) => `${m.user.name} (${m.role})`).join(', ') || 'Cleared',
              projectId: id,
              userId: req.user!.userId,
            },
          });
        }

        return proj;
      });

      await logAudit(req, 'UPDATE', 'PROJECT', id, existingProject, updated);

      res.json({ success: true, message: 'Project updated successfully', data: updated });
    } catch (error: any) {
      console.error('Update project error:', error);
      res.status(500).json({ success: false, message: 'Failed to update project' });
    }
  }

  /**
   * 4B. DEDICATED TEAM MANAGEMENT ENDPOINT (Super Admin, Admin, or assigned Project Manager)
   */
  static async updateProjectTeam(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const { project, canManage } = await ProjectController.findProjectWithAccess(id, {
        userId: req.user.userId,
        role: req.user.role,
      });

      if (!project) {
        res.status(404).json({ success: false, message: 'Project not found' });
        return;
      }
      if (!canManage) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin, Admin, or the Project Manager can manage team members.',
        });
        return;
      }

      const { managerId, members, memberIds } = req.body;
      const isAdmin = ProjectController.isAdminUser(req.user.role);

      if (managerId !== undefined && managerId !== project.managerId && !isAdmin) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin or Admin can change the Project Manager.',
        });
        return;
      }

      const normalizedMembers = ProjectController.parseMembersPayload(members, memberIds);
      if (!normalizedMembers && managerId === undefined) {
        res.status(400).json({ success: false, message: 'Provide members or managerId to update.' });
        return;
      }

      const actId = await generateEntityId('ACTIVITY');

      const updated = await prisma.$transaction(async (tx) => {
        if (managerId && isAdmin) {
          await tx.project.update({
            where: { id: project.id },
            data: { managerId: String(managerId) },
          });
        }

        if (normalizedMembers) {
          await tx.projectMember.deleteMany({ where: { projectId: project.id } });
          if (normalizedMembers.length > 0) {
            await tx.projectMember.createMany({
              data: normalizedMembers.map((m) => ({
                projectId: project.id,
                userId: m.userId,
                role: m.role || 'Developer',
                responsibility: m.responsibility || null,
              })),
              skipDuplicates: true,
            });
          }
        }

        const full = await tx.project.findUniqueOrThrow({
          where: { id: project.id },
          include: {
            manager: { select: { id: true, name: true, employeeId: true, email: true } },
            members: {
              include: {
                user: { select: { id: true, name: true, employeeId: true, email: true, role: true } },
              },
            },
          },
        });

        await tx.activity.create({
          data: {
            activityId: actId,
            type: 'EMPLOYEE_ASSIGNED',
            summary: `Project team updated (${full.members.length} members, PM: ${full.manager?.name || 'N/A'})`,
            details: full.members.map((m) => `${m.user.name} — ${m.role}`).join(', ') || 'Team updated',
            projectId: project.id,
            userId: req.user!.userId,
          },
        });

        return full;
      });

      await logAudit(req, 'UPDATE', 'PROJECT_TEAM', project.id, null, {
        managerId: updated.managerId,
        memberCount: updated.members.length,
      });

      res.json({ success: true, message: 'Project team updated successfully', data: updated });
    } catch (error: any) {
      console.error('Update project team error:', error);
      res.status(500).json({ success: false, message: 'Failed to update project team' });
    }
  }

  /**
   * 5. DELETE PROJECT (Super Admin & Admin Only)
   */
  static async deleteProject(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const project = await prisma.project.findUnique({
        where: { id },
        include: { documents: { select: { id: true, filePath: true } } },
      });
      if (!project) {
        res.status(404).json({ success: false, message: 'Project not found' });
        return;
      }

      await prisma.$transaction(async (tx) => {
        await tx.document.deleteMany({ where: { projectId: id } });
        await tx.activity.deleteMany({ where: { projectId: id } });
        await tx.project.delete({ where: { id } });
      });

      // Remove private project document folder cleanly if present
      const projectFolder = path.resolve(PROJECT_PRIVATE_STORAGE_DIR, id.replace(/[^a-zA-Z0-9_-]/g, ''));
      if (projectFolder.startsWith(PROJECT_PRIVATE_STORAGE_DIR + path.sep) && fs.existsSync(projectFolder)) {
        await fs.promises.rm(projectFolder, { recursive: true, force: true }).catch(() => {});
      }

      await logAudit(req, 'DELETE', 'PROJECT', id, project, null);

      res.json({ success: true, message: `Project ${project.projectId} deleted successfully` });
    } catch (error: any) {
      console.error('Delete project error:', error);
      res.status(500).json({ success: false, message: 'Failed to delete project' });
    }
  }

  /**
   * 6. MILESTONES (Create, Update, Delete)
   */
  static async addMilestone(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const { project, canManage } = await ProjectController.findProjectWithAccess(id, {
        userId: req.user.userId,
        role: req.user.role,
      });

      if (!project) {
        res.status(404).json({ success: false, message: 'Project not found' });
        return;
      }
      if (!canManage) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin, Admin, or the Project Manager can create milestones.',
        });
        return;
      }

      const {
        title,
        description,
        startDate,
        dueDate,
        order,
        status = 'PENDING',
        progressPercent = 0,
        remarks,
        dependsOnMilestoneId,
        assigneeIds = [],
      } = req.body;

      if (!title || !String(title).trim()) {
        res.status(400).json({ success: false, message: 'Milestone title is required' });
        return;
      }

      const actId = await generateEntityId('ACTIVITY');
      const uniqueAssignees = Array.isArray(assigneeIds)
        ? Array.from(new Set(assigneeIds.map((u: any) => String(u).trim()).filter(Boolean)))
        : [];
      const computedPct = status === 'COMPLETED' ? 100 : Math.min(100, Math.max(0, Number(progressPercent || 0)));

      const milestone = await prisma.$transaction(async (tx) => {
        const created = await tx.projectMilestone.create({
          data: {
            projectId: project.id,
            title: String(title).trim(),
            description: description?.trim() || null,
            startDate: startDate ? new Date(startDate) : null,
            dueDate: dueDate ? new Date(dueDate) : null,
            completedAt: status === 'COMPLETED' ? new Date() : null,
            order: Number(order || 0),
            status,
            progressPercent: computedPct,
            remarks: remarks?.trim() || null,
            dependsOnMilestoneId: dependsOnMilestoneId || null,
            assignees: {
              create: uniqueAssignees.map((userId) => ({ userId })),
            },
          },
          include: {
            assignees: {
              include: { user: { select: { id: true, name: true, employeeId: true } } },
            },
          },
        });

        await tx.activity.create({
          data: {
            activityId: actId,
            type: 'MILESTONE_CREATED',
            summary: `Milestone created: ${created.title}`,
            details: `Due: ${created.dueDate ? new Date(created.dueDate).toLocaleDateString('en-IN') : 'TBD'} | Assignees: ${created.assignees.length}`,
            projectId: project.id,
            userId: req.user!.userId,
          },
        });

        return created;
      });

      res.status(201).json({ success: true, message: 'Milestone added', data: milestone });
    } catch (error: any) {
      console.error('Add milestone error:', error);
      res.status(500).json({ success: false, message: 'Failed to add milestone' });
    }
  }

  static async updateMilestone(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { milestoneId } = req.params;
      const existing = await prisma.projectMilestone.findUnique({
        where: { id: milestoneId },
        include: {
          project: {
            include: { members: { select: { userId: true } } },
          },
          assignees: { select: { userId: true } },
        },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Milestone not found' });
        return;
      }

      const isAdmin = ProjectController.isAdminUser(req.user.role);
      const isManager = existing.project.managerId === req.user.userId;
      const canManage = isAdmin || isManager;
      const isAssignedToMilestone = existing.assignees.some((a) => a.userId === req.user!.userId);
      const isProjectMember = existing.project.members.some((m) => m.userId === req.user!.userId);

      if (!canManage && !isAssignedToMilestone && !isProjectMember) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permission to update this milestone.',
        });
        return;
      }

      const {
        title,
        description,
        startDate,
        dueDate,
        status,
        progressPercent,
        remarks,
        dependsOnMilestoneId,
        order,
        assigneeIds,
      } = req.body;

      const updateData: any = {};
      if (canManage) {
        if (title !== undefined) updateData.title = String(title).trim();
        if (description !== undefined) updateData.description = description?.trim() || null;
        if (startDate !== undefined) updateData.startDate = startDate ? new Date(startDate) : null;
        if (dueDate !== undefined) updateData.dueDate = dueDate ? new Date(dueDate) : null;
        if (dependsOnMilestoneId !== undefined) updateData.dependsOnMilestoneId = dependsOnMilestoneId || null;
        if (order !== undefined) updateData.order = Number(order);
      }

      if (status !== undefined) {
        updateData.status = status;
        updateData.completedAt = status === 'COMPLETED' ? new Date() : null;
      }
      if (progressPercent !== undefined) {
        updateData.progressPercent = Math.min(100, Math.max(0, Number(progressPercent) || 0));
      } else if (status === 'COMPLETED') {
        updateData.progressPercent = 100;
      }
      if (remarks !== undefined) updateData.remarks = remarks?.trim() || null;

      const actId = await generateEntityId('ACTIVITY');

      const updated = await prisma.$transaction(async (tx) => {
        if (canManage && Array.isArray(assigneeIds)) {
          const uniqueIds = Array.from(
            new Set(assigneeIds.map((u: any) => String(u).trim()).filter(Boolean))
          );
          await tx.projectMilestoneAssignee.deleteMany({ where: { milestoneId } });
          if (uniqueIds.length > 0) {
            await tx.projectMilestoneAssignee.createMany({
              data: uniqueIds.map((userId) => ({ milestoneId, userId })),
              skipDuplicates: true,
            });
          }
        }

        const ms = await tx.projectMilestone.update({
          where: { id: milestoneId },
          data: updateData,
          include: {
            assignees: {
              include: { user: { select: { id: true, name: true, employeeId: true } } },
            },
          },
        });

        await tx.activity.create({
          data: {
            activityId: actId,
            type: ms.status === 'COMPLETED' ? 'MILESTONE_COMPLETED' : 'PROGRESS_UPDATED',
            summary: `Milestone "${ms.title}" updated (${ms.status}, ${ms.progressPercent}%)`,
            details: ms.remarks || `Updated by ${req.user!.name}`,
            projectId: existing.projectId,
            userId: req.user!.userId,
          },
        });

        return ms;
      });

      res.json({ success: true, message: 'Milestone updated', data: updated });
    } catch (error: any) {
      console.error('Update milestone error:', error);
      res.status(500).json({ success: false, message: 'Failed to update milestone' });
    }
  }

  static async deleteMilestone(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { milestoneId } = req.params;
      const existing = await prisma.projectMilestone.findUnique({
        where: { id: milestoneId },
        include: { project: { select: { id: true, managerId: true } } },
      });
      if (!existing) {
        res.status(404).json({ success: false, message: 'Milestone not found' });
        return;
      }

      const isAdmin = ProjectController.isAdminUser(req.user.role);
      if (!isAdmin && existing.project.managerId !== req.user.userId) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin, Admin, or the Project Manager can delete milestones.',
        });
        return;
      }

      const actId = await generateEntityId('ACTIVITY');
      await prisma.$transaction(async (tx) => {
        await tx.projectMilestone.delete({ where: { id: milestoneId } });
        await tx.activity.create({
          data: {
            activityId: actId,
            type: 'MILESTONE_DELETED',
            summary: `Milestone deleted: ${existing.title}`,
            projectId: existing.projectId,
            userId: req.user!.userId,
          },
        });
      });

      res.json({ success: true, message: 'Milestone deleted' });
    } catch (error: any) {
      console.error('Delete milestone error:', error);
      res.status(500).json({ success: false, message: 'Failed to delete milestone' });
    }
  }

  /**
   * 7. PROJECT BUDGET EXPENSES (Add / Delete & sync Project.spent)
   */
  static async addExpense(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const { project, canManage } = await ProjectController.findProjectWithAccess(id, {
        userId: req.user.userId,
        role: req.user.role,
      });

      if (!project) {
        res.status(404).json({ success: false, message: 'Project not found' });
        return;
      }
      if (!canManage) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin, Admin, or the Project Manager can record project expenses.',
        });
        return;
      }

      const { title, category = 'DEVELOPMENT', amount, expenseDate, notes } = req.body;
      const numAmount = Number(amount);
      if (!title || !String(title).trim()) {
        res.status(400).json({ success: false, message: 'Expense title is required' });
        return;
      }
      if (!Number.isFinite(numAmount) || numAmount <= 0) {
        res.status(400).json({ success: false, message: 'Expense amount must be greater than zero' });
        return;
      }

      const actId = await generateEntityId('ACTIVITY');

      const result = await prisma.$transaction(async (tx) => {
        const expense = await tx.projectExpense.create({
          data: {
            projectId: project.id,
            title: String(title).trim(),
            category: String(category).trim().toUpperCase(),
            amount: numAmount,
            expenseDate: expenseDate ? new Date(expenseDate) : new Date(),
            notes: notes?.trim() || null,
            recordedById: req.user!.userId,
          },
          include: {
            recordedBy: { select: { id: true, name: true, employeeId: true } },
          },
        });

        const totalAgg = await tx.projectExpense.aggregate({
          where: { projectId: project.id },
          _sum: { amount: true },
        });
        const newSpent = Number(totalAgg._sum.amount || 0);

        await tx.project.update({
          where: { id: project.id },
          data: { spent: newSpent },
        });

        await tx.activity.create({
          data: {
            activityId: actId,
            type: 'BUDGET_EXPENSE_ADDED',
            summary: `Expense recorded: ${expense.title} (Rs. ${numAmount.toLocaleString('en-IN')})`,
            details: `Category: ${expense.category}${expense.notes ? ` | ${expense.notes}` : ''}`,
            projectId: project.id,
            userId: req.user!.userId,
          },
        });

        return { expense, spent: newSpent };
      });

      res.status(201).json({ success: true, message: 'Project expense recorded', data: result });
    } catch (error: any) {
      console.error('Add project expense error:', error);
      res.status(500).json({ success: false, message: 'Failed to record project expense' });
    }
  }

  static async deleteExpense(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { expenseId } = req.params;
      const existing = await prisma.projectExpense.findUnique({
        where: { id: expenseId },
        include: { project: { select: { id: true, managerId: true } } },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Expense not found' });
        return;
      }

      const isAdmin = ProjectController.isAdminUser(req.user.role);
      if (!isAdmin && existing.project.managerId !== req.user.userId) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin, Admin, or the Project Manager can delete project expenses.',
        });
        return;
      }

      const actId = await generateEntityId('ACTIVITY');
      const newSpent = await prisma.$transaction(async (tx) => {
        await tx.projectExpense.delete({ where: { id: expenseId } });
        const totalAgg = await tx.projectExpense.aggregate({
          where: { projectId: existing.projectId },
          _sum: { amount: true },
        });
        const total = Number(totalAgg._sum.amount || 0);
        await tx.project.update({
          where: { id: existing.projectId },
          data: { spent: total },
        });
        await tx.activity.create({
          data: {
            activityId: actId,
            type: 'BUDGET_EXPENSE_DELETED',
            summary: `Expense removed: ${existing.title}`,
            projectId: existing.projectId,
            userId: req.user!.userId,
          },
        });
        return total;
      });

      res.json({ success: true, message: 'Expense removed', data: { spent: newSpent } });
    } catch (error: any) {
      console.error('Delete project expense error:', error);
      res.status(500).json({ success: false, message: 'Failed to remove project expense' });
    }
  }

  /**
   * 8. PRIVATE PROJECT DOCUMENTS (Upload, Preview/Download, Delete)
   */
  static async uploadProjectDocuments(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const { project, canView, canManage } = await ProjectController.findProjectWithAccess(id, {
        userId: req.user.userId,
        role: req.user.role,
      });

      if (!project) {
        res.status(404).json({ success: false, message: 'Project not found' });
        return;
      }
      if (!canView) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permission to upload documents to this project.',
        });
        return;
      }

      const uploadedFiles = (req.files as Express.Multer.File[]) || [];
      if (uploadedFiles.length === 0) {
        res.status(400).json({ success: false, message: 'Please attach at least one valid document file.' });
        return;
      }

      const { title, category = 'SPEC', isClientVisible } = req.body;
      const visibleToClient = canManage && (isClientVisible === 'true' || isClientVisible === true);
      const actId = await generateEntityId('ACTIVITY');

      const savedDocs = await prisma.$transaction(async (tx) => {
        const docs = [];
        for (const file of uploadedFiles) {
          const savedMeta = await savePrivateProjectFile(project.id, file);
          const doc = await tx.document.create({
            data: {
              title:
                uploadedFiles.length === 1 && title && String(title).trim()
                  ? String(title).trim()
                  : savedMeta.originalName,
              fileName: savedMeta.originalName,
              filePath: savedMeta.storagePath,
              fileSize: savedMeta.fileSize,
              mimeType: savedMeta.mimeType,
              category: String(category).toUpperCase(),
              isClientVisible: visibleToClient,
              clientId: project.clientId,
              projectId: project.id,
              uploadedById: req.user!.userId,
            },
            include: {
              uploadedBy: { select: { id: true, name: true, employeeId: true, role: true } },
            },
          });
          docs.push(doc);
        }

        await tx.activity.create({
          data: {
            activityId: actId,
            type: 'DOCUMENT_UPLOADED',
            summary: `Uploaded ${docs.length} project document(s): ${docs.map((d) => d.fileName).join(', ')}`,
            details: `Category: ${String(category).toUpperCase()}`,
            projectId: project.id,
            userId: req.user!.userId,
          },
        });

        return docs;
      });

      res.status(201).json({
        success: true,
        message: `${savedDocs.length} project document(s) uploaded securely`,
        data: savedDocs,
      });
    } catch (error: any) {
      console.error('Upload project document error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to upload project documents' });
    }
  }

  static async downloadProjectDocument(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id, docId } = req.params;
      const { project, canView } = await ProjectController.findProjectWithAccess(id, {
        userId: req.user.userId,
        role: req.user.role,
      });

      if (!project) {
        res.status(404).json({ success: false, message: 'Project not found' });
        return;
      }
      if (!canView) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You are not authorized to access documents for this project.',
        });
        return;
      }

      const doc = await prisma.document.findFirst({
        where: { id: docId, projectId: project.id },
      });
      if (!doc) {
        res.status(404).json({ success: false, message: 'Document not found' });
        return;
      }

      let absPath = resolvePrivateProjectFilePath(doc.filePath);
      if (!absPath || !fs.existsSync(absPath)) {
        // Fallback only for pre-existing uploads stored under legacy public uploads folder
        const legacyUploadsRoot = path.resolve(__dirname, '../../uploads');
        const legacyCandidate = path.resolve(legacyUploadsRoot, path.basename(doc.filePath));
        if (legacyCandidate.startsWith(legacyUploadsRoot + path.sep) && fs.existsSync(legacyCandidate)) {
          absPath = legacyCandidate;
        } else {
          res.status(404).json({ success: false, message: 'Document file not found on storage.' });
          return;
        }
      }

      const isPreview = String(req.query.preview || '') === 'true';
      const safeDownloadName = path.basename(doc.fileName || doc.title || 'document').replace(/[\r\n"]/g, '_');
      res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
      res.setHeader(
        'Content-Disposition',
        `${isPreview ? 'inline' : 'attachment'}; filename="${safeDownloadName}"`
      );
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      fs.createReadStream(absPath).pipe(res);
    } catch (error: any) {
      console.error('Download project document error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve project document' });
    }
  }

  static async deleteProjectDocument(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id, docId } = req.params;
      const { project, canView, canManage } = await ProjectController.findProjectWithAccess(id, {
        userId: req.user.userId,
        role: req.user.role,
      });

      if (!project) {
        res.status(404).json({ success: false, message: 'Project not found' });
        return;
      }
      if (!canView) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have access to this project.',
        });
        return;
      }

      const doc = await prisma.document.findFirst({
        where: { id: docId, projectId: project.id },
      });
      if (!doc) {
        res.status(404).json({ success: false, message: 'Document not found' });
        return;
      }

      if (!canManage && doc.uploadedById !== req.user.userId) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin, Project Manager, or the uploader can delete this document.',
        });
        return;
      }

      const actId = await generateEntityId('ACTIVITY');
      await prisma.$transaction(async (tx) => {
        await tx.document.delete({ where: { id: docId } });
        await tx.activity.create({
          data: {
            activityId: actId,
            type: 'DOCUMENT_DELETED',
            summary: `Document deleted: ${doc.fileName}`,
            projectId: project.id,
            userId: req.user!.userId,
          },
        });
      });

      const absPath = resolvePrivateProjectFilePath(doc.filePath);
      if (absPath && fs.existsSync(absPath)) {
        await fs.promises.unlink(absPath).catch(() => {});
      }

      res.json({ success: true, message: 'Document deleted securely' });
    } catch (error: any) {
      console.error('Delete project document error:', error);
      res.status(500).json({ success: false, message: 'Failed to delete project document' });
    }
  }

  /**
   * 9. PROJECT ACTIVITY LOG ENTRY (Notes, Client Approval Received, Progress Updates)
   */
  static async addProjectActivity(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const { project, canView } = await ProjectController.findProjectWithAccess(id, {
        userId: req.user.userId,
        role: req.user.role,
      });

      if (!project) {
        res.status(404).json({ success: false, message: 'Project not found' });
        return;
      }
      if (!canView) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permission to log activity on this project.',
        });
        return;
      }

      const { type = 'NOTE', summary, details } = req.body;
      if (!summary || !String(summary).trim()) {
        res.status(400).json({ success: false, message: 'Activity summary is required' });
        return;
      }

      const actId = await generateEntityId('ACTIVITY');
      const activity = await prisma.activity.create({
        data: {
          activityId: actId,
          type: String(type).toUpperCase(),
          summary: String(summary).trim(),
          details: details?.trim() || null,
          projectId: project.id,
          userId: req.user.userId,
        },
        include: {
          user: { select: { id: true, name: true, employeeId: true, role: true } },
        },
      });

      res.status(201).json({ success: true, message: 'Activity recorded', data: activity });
    } catch (error: any) {
      console.error('Add project activity error:', error);
      res.status(500).json({ success: false, message: 'Failed to log project activity' });
    }
  }

  /**
   * 10. PROJECT REPORTING (PDF & EXCEL EXPORTS WITH STRICT RBAC)
   */
  private static async buildReportPayload(
    idOrCode: string,
    user: { userId: string; role: Role; name?: string }
  ) {
    const project = await prisma.project.findFirst({
      where: { OR: [{ id: idOrCode }, { projectId: idOrCode }] },
      include: {
        client: true,
        manager: { select: { id: true, name: true, email: true, employeeId: true } },
        members: {
          include: {
            user: { select: { id: true, name: true, employeeId: true, role: true, email: true } },
          },
        },
        milestones: {
          include: {
            assignees: {
              include: { user: { select: { id: true, name: true, employeeId: true } } },
            },
          },
          orderBy: { order: 'asc' },
        },
        tasks: {
          include: {
            assignedTo: { select: { id: true, name: true, employeeId: true } },
            assignments: {
              include: { user: { select: { id: true, name: true, employeeId: true } } },
            },
          },
          orderBy: { dueDate: 'asc' },
        },
        invoices: { include: { payments: true } },
        expenses: true,
      },
    });

    if (!project) return { status: 404 as const, project: null, computed: null };

    const isAdmin = ProjectController.isAdminUser(user.role);
    if (!isAdmin && !ProjectController.isProjectParticipant(user.userId, project)) {
      return { status: 403 as const, project: null, computed: null };
    }

    const computed = ProjectController.computeBudgetAndAnalytics(project, new Map());
    return { status: 200 as const, project, computed };
  }

  static async exportProjectReportPDF(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const { status, project, computed } = await ProjectController.buildReportPayload(id, req.user);

      if (status === 404 || !project || !computed) {
        res.status(status === 403 ? 403 : 404).json({
          success: false,
          message:
            status === 403
              ? 'Forbidden: You do not have permission to export this project report.'
              : 'Project not found',
        });
        return;
      }

      const pendingAndOverdueTasks = computed.enrichedTasks.filter(
        (t) => t.status !== TaskStatus.COMPLETED && t.status !== TaskStatus.CANCELLED
      );

      const brand = await SettingsService.getBrandInfo();
      const pdfBuffer = await PDFService.generateProjectReportPDF({
        project,
        metrics: computed.metrics,
        employeePerformance: computed.employeePerformance,
        milestones: computed.enrichedMilestones,
        pendingAndOverdueTasks,
        generatedBy: req.user.name || req.user.email || 'Authenticated User',
      }, brand);

      const fileName = `${project.projectId}-Delivery-Report.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(pdfBuffer);
    } catch (error: any) {
      console.error('Export project PDF error:', error);
      res.status(500).json({ success: false, message: 'Failed to generate project PDF report' });
    }
  }

  static async exportProjectReportExcel(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const { status, project, computed } = await ProjectController.buildReportPayload(id, req.user);

      if (status === 404 || !project || !computed) {
        res.status(status === 403 ? 403 : 404).json({
          success: false,
          message:
            status === 403
              ? 'Forbidden: You do not have permission to export this project report.'
              : 'Project not found',
        });
        return;
      }

      const wb = new ExcelJS.Workbook();
      wb.creator = 'CodesSeven Technologies CRM';
      wb.created = new Date();

      const overviewSheet = wb.addWorksheet('Overview & Budget');
      overviewSheet.columns = [
        { header: 'Metric', key: 'metric', width: 30 },
        { header: 'Value', key: 'value', width: 42 },
      ];
      overviewSheet.addRows([
        { metric: 'Project ID', value: project.projectId },
        { metric: 'Project Title', value: project.title },
        { metric: 'Client Company', value: project.client?.companyName || '-' },
        { metric: 'Project Manager', value: project.manager?.name || '-' },
        { metric: 'Status', value: project.status },
        { metric: 'Overall Progress (%)', value: `${computed.metrics.overallProgress}%` },
        { metric: 'Milestones Completed', value: `${computed.metrics.milestonesCompleted}/${computed.metrics.milestonesTotal}` },
        { metric: 'Tasks Completed', value: `${computed.metrics.tasksCompleted}/${computed.metrics.tasksTotal}` },
        { metric: 'Pending Tasks', value: computed.metrics.tasksPending },
        { metric: 'Overdue Deliverables', value: computed.metrics.tasksOverdue + computed.metrics.milestonesOverdue },
        { metric: 'Estimated Budget (INR)', value: computed.metrics.estimatedBudget },
        { metric: 'Actual Expenses (INR)', value: computed.metrics.actualExpenses },
        { metric: 'Payments Received (INR)', value: computed.metrics.paymentsReceived },
        { metric: 'Outstanding Amount (INR)', value: computed.metrics.outstandingAmount },
        { metric: 'Remaining Budget (INR)', value: computed.metrics.remainingBudget },
        { metric: 'Budget Utilization (%)', value: `${computed.metrics.budgetUtilizationPercent}%` },
      ]);

      const msSheet = wb.addWorksheet('Milestones');
      msSheet.columns = [
        { header: 'Milestone', key: 'title', width: 32 },
        { header: 'Status', key: 'status', width: 16 },
        { header: 'Progress (%)', key: 'progress', width: 14 },
        { header: 'Start Date', key: 'startDate', width: 16 },
        { header: 'Due Date', key: 'dueDate', width: 16 },
        { header: 'Overdue', key: 'overdue', width: 10 },
        { header: 'Assignees', key: 'assignees', width: 32 },
      ];
      for (const m of computed.enrichedMilestones) {
        msSheet.addRow({
          title: m.title,
          status: m.status,
          progress: m.progressPercent,
          startDate: m.startDate ? new Date(m.startDate).toLocaleDateString('en-IN') : '-',
          dueDate: m.dueDate ? new Date(m.dueDate).toLocaleDateString('en-IN') : '-',
          overdue: m.isOverdue ? 'YES' : 'NO',
          assignees: (m.assignees || []).map((a: any) => a.user?.name).filter(Boolean).join(', ') || '-',
        });
      }

      const teamSheet = wb.addWorksheet('Employee Performance');
      teamSheet.columns = [
        { header: 'Employee', key: 'name', width: 26 },
        { header: 'Employee ID', key: 'employeeId', width: 16 },
        { header: 'Project Role', key: 'projectRole', width: 22 },
        { header: 'Assigned Tasks', key: 'assigned', width: 16 },
        { header: 'Completed Tasks', key: 'completed', width: 16 },
        { header: 'Pending Tasks', key: 'pending', width: 16 },
        { header: 'Overdue Tasks', key: 'overdue', width: 16 },
        { header: 'Completion Rate (%)', key: 'rate', width: 18 },
      ];
      for (const e of computed.employeePerformance) {
        teamSheet.addRow({
          name: e.name,
          employeeId: e.employeeId || '-',
          projectRole: e.projectRole,
          assigned: e.assignedTasks,
          completed: e.completedTasks,
          pending: e.pendingTasks,
          overdue: e.overdueTasks,
          rate: e.completionRate,
        });
      }

      const taskSheet = wb.addWorksheet('Tasks & Deliverables');
      taskSheet.columns = [
        { header: 'Task ID', key: 'taskId', width: 16 },
        { header: 'Title', key: 'title', width: 36 },
        { header: 'Priority', key: 'priority', width: 14 },
        { header: 'Status', key: 'status', width: 16 },
        { header: 'Due Date', key: 'dueDate', width: 16 },
        { header: 'Overdue', key: 'overdue', width: 10 },
      ];
      for (const t of computed.enrichedTasks) {
        taskSheet.addRow({
          taskId: t.taskId,
          title: t.title,
          priority: t.priority,
          status: t.status,
          dueDate: t.dueDate ? new Date(t.dueDate).toLocaleDateString('en-IN') : '-',
          overdue: t.isOverdue ? 'YES' : 'NO',
        });
      }

      const buffer = await wb.xlsx.writeBuffer();
      const fileName = `${project.projectId}-Delivery-Report.xlsx`;
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(Buffer.from(buffer));
    } catch (error: any) {
      console.error('Export project Excel error:', error);
      res.status(500).json({ success: false, message: 'Failed to export project Excel report' });
    }
  }
}
