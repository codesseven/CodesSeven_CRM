import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { getRecordScopeFilter } from '../middleware/rbacMiddleware';
import { TaskStatus, Priority } from '@prisma/client';

export class TaskController {
  static async listTasks(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { status, priority, projectId, leadId, clientId, assignedToId } = req.query;
      const scopeFilter = getRecordScopeFilter(req);

      const where: any = { ...scopeFilter };
      if (status) where.status = status as TaskStatus;
      if (priority) where.priority = priority as Priority;
      if (projectId) where.projectId = String(projectId);
      if (leadId) where.leadId = String(leadId);
      if (clientId) where.clientId = String(clientId);
      if (assignedToId) where.assignedToId = String(assignedToId);

      const tasks = await prisma.task.findMany({
        where,
        include: {
          assignedTo: { select: { id: true, name: true, employeeId: true } },
          lead: { select: { id: true, leadId: true, companyName: true } },
          client: { select: { id: true, clientId: true, companyName: true } },
          project: { select: { id: true, projectId: true, title: true } },
        },
        orderBy: { dueDate: 'asc' },
      });

      res.json({ success: true, data: tasks });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve tasks' });
    }
  }

  static async createTask(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { title, description, priority, dueDate, assignedToId, leadId, clientId, projectId } = req.body;
      if (!title) {
        res.status(400).json({ success: false, message: 'Task title is required' });
        return;
      }

      const taskId = await generateEntityId('TASK');

      const task = await prisma.task.create({
        data: {
          taskId,
          title,
          description,
          priority: priority ? (priority as Priority) : Priority.MEDIUM,
          status: TaskStatus.TODO,
          dueDate: dueDate ? new Date(dueDate) : null,
          assignedToId: assignedToId || req.user!.userId,
          createdById: req.user!.userId,
          leadId: leadId || null,
          clientId: clientId || null,
          projectId: projectId || null,
        },
      });

      res.status(201).json({ success: true, message: `Task created (${taskId})`, data: task });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to create task' });
    }
  }

  static async updateTask(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { title, description, priority, status, dueDate, assignedToId } = req.body;

      const updated = await prisma.task.update({
        where: { id },
        data: {
          title,
          description,
          priority: priority ? (priority as Priority) : undefined,
          status: status ? (status as TaskStatus) : undefined,
          completedAt: status === TaskStatus.COMPLETED ? new Date() : undefined,
          dueDate: dueDate ? new Date(dueDate) : undefined,
          assignedToId,
        },
      });

      res.json({ success: true, message: 'Task updated', data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update task' });
    }
  }

  static async deleteTask(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      await prisma.task.delete({ where: { id } });
      res.json({ success: true, message: 'Task deleted' });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to delete task' });
    }
  }
}

export class ActivityController {
  static async listActivities(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { leadId, clientId, projectId, limit = '50' } = req.query;
      const where: any = {};
      if (leadId) where.leadId = String(leadId);
      if (clientId) where.clientId = String(clientId);
      if (projectId) where.projectId = String(projectId);

      const activities = await prisma.activity.findMany({
        where,
        include: {
          user: { select: { id: true, name: true } },
          lead: { select: { id: true, leadId: true, companyName: true } },
          client: { select: { id: true, clientId: true, companyName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: parseInt(String(limit), 10) || 50,
      });

      res.json({ success: true, data: activities });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve activities' });
    }
  }

  static async createActivity(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { leadId, clientId, projectId, type, summary, details, nextStep, nextDate } = req.body;
      if (!summary) {
        res.status(400).json({ success: false, message: 'Activity summary is required' });
        return;
      }

      const activityId = await generateEntityId('ACTIVITY');
      const activity = await prisma.activity.create({
        data: {
          activityId,
          leadId: leadId || null,
          clientId: clientId || null,
          projectId: projectId || null,
          type: type || 'NOTE',
          summary,
          details,
          nextStep,
          nextDate: nextDate ? new Date(nextDate) : null,
          userId: req.user!.userId,
        },
      });

      res.status(201).json({ success: true, data: activity });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to create activity' });
    }
  }
}
