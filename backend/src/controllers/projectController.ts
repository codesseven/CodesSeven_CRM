import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { logAudit } from '../middleware/auditMiddleware';
import { ProjectStatus, Priority, Role } from '@prisma/client';

export class ProjectController {
  private static isAdminUser(userRole?: Role): boolean {
    return userRole === Role.SUPER_ADMIN || userRole === Role.ADMIN;
  }

  /**
   * 1. LIST PROJECTS with ROLE-BASED VISIBILITY
   * - Super Admin / Admin: All projects.
   * - Employee: Projects where employee is manager, member, or has assigned tasks.
   */
  static async listProjects(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { status, priority, clientId, managerId, search } = req.query;
      const isAdmin = ProjectController.isAdminUser(req.user.role);
      const where: any = {};

      if (!isAdmin) {
        // Restrict employee to projects they are part of
        const userId = req.user.userId;
        where.OR = [
          { managerId: userId },
          { members: { some: { userId } } },
          { tasks: { some: { assignedToId: userId } } },
        ];
      } else {
        if (managerId && managerId !== 'ALL') {
          where.managerId = String(managerId);
        }
      }

      if (status && status !== 'ALL') {
        where.status = status as ProjectStatus;
      }

      if (priority && priority !== 'ALL') {
        where.priority = priority as Priority;
      }

      if (clientId && clientId !== 'ALL') {
        where.clientId = String(clientId);
      }

      if (search) {
        const queryStr = String(search).trim();
        const searchCondition = [
          { title: { contains: queryStr, mode: 'insensitive' } },
          { projectId: { contains: queryStr, mode: 'insensitive' } },
          { client: { companyName: { contains: queryStr, mode: 'insensitive' } } },
        ];
        if (where.OR) {
          where.AND = [{ OR: searchCondition }];
        } else {
          where.OR = searchCondition;
        }
      }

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
          milestones: { orderBy: { order: 'asc' } },
          _count: {
            select: { tasks: true, milestones: true, invoices: true, documents: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ success: true, count: projects.length, data: projects });
    } catch (error: any) {
      console.error('List projects error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve projects' });
    }
  }

  /**
   * 2. GET PROJECT BY ID
   */
  static async getProjectById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;

      const project = await prisma.project.findFirst({
        where: {
          OR: [{ id }, { projectId: id }],
        },
        include: {
          client: true,
          manager: { select: { id: true, name: true, email: true, employeeId: true } },
          members: {
            include: {
              user: { select: { id: true, name: true, employeeId: true, role: true, email: true } },
            },
          },
          milestones: { orderBy: { order: 'asc' } },
          tasks: {
            include: {
              assignedTo: { select: { id: true, name: true, employeeId: true } },
            },
            orderBy: { dueDate: 'asc' },
          },
          invoices: { include: { payments: true }, orderBy: { invoiceDate: 'desc' } },
          documents: { orderBy: { createdAt: 'desc' } },
        },
      });

      if (!project) {
        res.status(404).json({ success: false, message: 'Project not found' });
        return;
      }

      const isAdmin = ProjectController.isAdminUser(req.user.role);
      if (!isAdmin) {
        const userId = req.user.userId;
        const isManager = project.managerId === userId;
        const isMember = project.members.some((m) => m.userId === userId);
        const hasTask = project.tasks.some((t) => t.assignedToId === userId);

        if (!isManager && !isMember && !hasTask) {
          res.status(403).json({ success: false, message: 'Forbidden: You do not have access to this project' });
          return;
        }
      }

      res.json({ success: true, data: project });
    } catch (error: any) {
      console.error('Get project error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve project details' });
    }
  }

  /**
   * 3. CREATE NEW PROJECT (Super Admin & Admin Only)
   * Fields: Project Name, Description, Client/Company Name, Start Date, Deadline,
   * Priority (Low, Medium, High, Urgent), Status (Planning, Active, On Hold, Completed),
   * Project Manager, Assign team members.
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
        memberIds = [], // Array of User IDs
        milestones = [],
      } = req.body;

      if (!title || !title.trim()) {
        res.status(400).json({ success: false, message: 'Project title is required' });
        return;
      }

      if (!clientId) {
        res.status(400).json({ success: false, message: 'Client / Company is required' });
        return;
      }

      const projectId = await generateEntityId('PROJECT');

      const project = await prisma.project.create({
        data: {
          projectId,
          title: title.trim(),
          description: description?.trim() || null,
          clientId,
          leadId: leadId || null,
          managerId: managerId || req.user.userId,
          startDate: startDate ? new Date(startDate) : new Date(),
          targetEndDate: targetEndDate ? new Date(targetEndDate) : null,
          priority: (priority as Priority) || Priority.MEDIUM,
          status: (status as ProjectStatus) || ProjectStatus.PLANNING,
          budget: Number(budget) || 0,
          stagingUrl: stagingUrl || null,
          liveUrl: liveUrl || null,
          internalNotes: internalNotes || null,
          members: {
            create: Array.isArray(memberIds)
              ? memberIds.map((userId: string) => ({
                  userId,
                  role: 'Team Member',
                }))
              : [],
          },
          milestones: {
            create: Array.isArray(milestones)
              ? milestones.map((m: any, idx: number) => ({
                  title: m.title,
                  description: m.description,
                  dueDate: m.dueDate ? new Date(m.dueDate) : null,
                  status: m.status || 'PENDING',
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
   * 4. UPDATE PROJECT (Super Admin & Admin Only)
   */
  static async updateProject(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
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
      } = req.body;

      const existingProject = await prisma.project.findUnique({ where: { id } });
      if (!existingProject) {
        res.status(404).json({ success: false, message: 'Project not found' });
        return;
      }

      const updateData: any = {};
      if (title !== undefined) updateData.title = title.trim();
      if (description !== undefined) updateData.description = description;
      if (clientId !== undefined) updateData.clientId = clientId;
      if (managerId !== undefined) updateData.managerId = managerId;
      if (priority !== undefined) updateData.priority = priority as Priority;
      if (status !== undefined) updateData.status = status as ProjectStatus;
      if (startDate !== undefined) updateData.startDate = startDate ? new Date(startDate) : null;
      if (targetEndDate !== undefined) updateData.targetEndDate = targetEndDate ? new Date(targetEndDate) : null;
      if (actualEndDate !== undefined) updateData.actualEndDate = actualEndDate ? new Date(actualEndDate) : null;
      if (progressPercent !== undefined) updateData.progressPercent = parseInt(progressPercent, 10);
      if (budget !== undefined) updateData.budget = Number(budget);
      if (spent !== undefined) updateData.spent = Number(spent);
      if (stagingUrl !== undefined) updateData.stagingUrl = stagingUrl;
      if (liveUrl !== undefined) updateData.liveUrl = liveUrl;
      if (internalNotes !== undefined) updateData.internalNotes = internalNotes;

      // Handle team member sync if memberIds provided
      if (Array.isArray(memberIds)) {
        await prisma.projectMember.deleteMany({ where: { projectId: id } });
        await prisma.projectMember.createMany({
          data: memberIds.map((userId: string) => ({
            projectId: id,
            userId,
            role: 'Team Member',
          })),
          skipDuplicates: true,
        });
      }

      const updated = await prisma.project.update({
        where: { id },
        data: updateData,
        include: {
          client: { select: { id: true, companyName: true } },
          manager: { select: { id: true, name: true } },
          members: { include: { user: { select: { id: true, name: true, employeeId: true } } } },
        },
      });

      await logAudit(req, 'UPDATE', 'PROJECT', id, existingProject, updated);

      res.json({ success: true, message: 'Project updated successfully', data: updated });
    } catch (error: any) {
      console.error('Update project error:', error);
      res.status(500).json({ success: false, message: 'Failed to update project' });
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
      const project = await prisma.project.findUnique({ where: { id } });
      if (!project) {
        res.status(404).json({ success: false, message: 'Project not found' });
        return;
      }

      await prisma.project.delete({ where: { id } });
      await logAudit(req, 'DELETE', 'PROJECT', id, project, null);

      res.json({ success: true, message: `Project ${project.projectId} deleted successfully` });
    } catch (error: any) {
      console.error('Delete project error:', error);
      res.status(500).json({ success: false, message: 'Failed to delete project' });
    }
  }

  /**
   * 6. MILESTONES
   */
  static async addMilestone(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { title, description, dueDate, order, status } = req.body;

      if (!title) {
        res.status(400).json({ success: false, message: 'Milestone title is required' });
        return;
      }

      const milestone = await prisma.projectMilestone.create({
        data: {
          projectId: id,
          title,
          description,
          dueDate: dueDate ? new Date(dueDate) : null,
          order: order || 0,
          status: status || 'PENDING',
        },
      });

      res.status(201).json({ success: true, message: 'Milestone added', data: milestone });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to add milestone' });
    }
  }

  static async updateMilestone(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { milestoneId } = req.params;
      const { title, description, dueDate, status, order } = req.body;

      const updated = await prisma.projectMilestone.update({
        where: { id: milestoneId },
        data: {
          title,
          description,
          dueDate: dueDate ? new Date(dueDate) : undefined,
          completedAt: status === 'COMPLETED' ? new Date() : undefined,
          status,
          order,
        },
      });

      res.json({ success: true, message: 'Milestone updated', data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update milestone' });
    }
  }
}
