import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { logAudit } from '../middleware/auditMiddleware';
import { ProjectStatus, Role } from '@prisma/client';

export class ProjectController {
  static async listProjects(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { status, clientId, managerId } = req.query;
      const where: any = {};

      if (status) where.status = status as ProjectStatus;
      if (clientId) where.clientId = String(clientId);
      if (managerId) where.managerId = String(managerId);

      const projects = await prisma.project.findMany({
        where,
        include: {
          client: { select: { id: true, clientId: true, companyName: true, contactPerson: true } },
          manager: { select: { id: true, name: true, employeeId: true } },
          milestones: { orderBy: { order: 'asc' } },
          _count: { select: { tasks: true, invoices: true, documents: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ success: true, data: projects });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve projects' });
    }
  }

  static async getProjectById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const project = await prisma.project.findUnique({
        where: { id },
        include: {
          client: true,
          manager: { select: { id: true, name: true, email: true, employeeId: true } },
          members: { include: { user: { select: { id: true, name: true, role: true } } } },
          milestones: { orderBy: { order: 'asc' } },
          tasks: { include: { assignedTo: { select: { id: true, name: true } } }, orderBy: { dueDate: 'asc' } },
          invoices: { include: { payments: true }, orderBy: { invoiceDate: 'desc' } },
          documents: { orderBy: { createdAt: 'desc' } },
        },
      });

      if (!project) {
        res.status(404).json({ success: false, message: 'Project not found' });
        return;
      }

      res.json({ success: true, data: project });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve project details' });
    }
  }

  static async createProject(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        title,
        description,
        clientId,
        leadId,
        managerId,
        startDate,
        targetEndDate,
        budget = 0,
        stagingUrl,
        liveUrl,
        internalNotes,
        milestones = [],
      } = req.body;

      if (!title || !clientId) {
        res.status(400).json({ success: false, message: 'Project title and client are required' });
        return;
      }

      const projectId = await generateEntityId('PROJECT');

      const project = await prisma.project.create({
        data: {
          projectId,
          title,
          description,
          clientId,
          leadId: leadId || null,
          managerId: managerId || req.user!.userId,
          startDate: startDate ? new Date(startDate) : new Date(),
          targetEndDate: targetEndDate ? new Date(targetEndDate) : null,
          budget: Number(budget),
          stagingUrl,
          liveUrl,
          internalNotes,
          status: ProjectStatus.PLANNING,
          milestones: {
            create: milestones.map((m: any, idx: number) => ({
              title: m.title,
              description: m.description,
              dueDate: m.dueDate ? new Date(m.dueDate) : null,
              status: m.status || 'PENDING',
              order: idx + 1,
            })),
          },
        },
        include: { milestones: true },
      });

      await logAudit(req, 'CREATE', 'PROJECT', project.id, null, { projectId, title });

      res.status(201).json({
        success: true,
        message: `Project created with ID ${projectId}`,
        data: project,
      });
    } catch (error: any) {
      console.error('Create project error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to create project' });
    }
  }

  static async updateProject(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const {
        title,
        description,
        progressPercent,
        status,
        actualEndDate,
        targetEndDate,
        budget,
        spent,
        stagingUrl,
        liveUrl,
        internalNotes,
      } = req.body;

      const updated = await prisma.project.update({
        where: { id },
        data: {
          title,
          description,
          progressPercent: progressPercent !== undefined ? parseInt(progressPercent, 10) : undefined,
          status: status ? (status as ProjectStatus) : undefined,
          actualEndDate: actualEndDate ? new Date(actualEndDate) : undefined,
          targetEndDate: targetEndDate ? new Date(targetEndDate) : undefined,
          budget: budget !== undefined ? Number(budget) : undefined,
          spent: spent !== undefined ? Number(spent) : undefined,
          stagingUrl,
          liveUrl,
          internalNotes,
        },
      });

      res.json({ success: true, message: 'Project updated', data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update project' });
    }
  }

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
