import fs from 'fs';
import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { logAudit } from '../middleware/auditMiddleware';
import {
  resolvePrivateTaskFilePath,
  savePrivateTaskFile,
} from '../middleware/taskUploadMiddleware';
import { Prisma, TaskStatus, Priority, Role } from '@prisma/client';

const TASK_CATEGORIES = new Set([
  'DEVELOPMENT',
  'BUG_FIX',
  'TESTING',
  'DESIGN',
  'DOCUMENTATION',
  'OTHER',
]);

function parseJsonField<T>(value: any, fallback: T): T {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
}

function normalizeCategory(raw: any): string {
  if (!raw || typeof raw !== 'string') return 'OTHER';
  const normalized = raw.trim().toUpperCase().replace(/\s+/g, '_');
  return TASK_CATEGORIES.has(normalized) ? normalized : 'OTHER';
}

function statusToPercent(status: TaskStatus): number {
  switch (status) {
    case TaskStatus.COMPLETED:
      return 100;
    case TaskStatus.REVIEW:
      return 80;
    case TaskStatus.IN_PROGRESS:
      return 50;
    case TaskStatus.TODO:
    case TaskStatus.CANCELLED:
    default:
      return 0;
  }
}

export class TaskController {
  private static isAdminUser(userRole?: Role): boolean {
    return userRole === Role.SUPER_ADMIN || userRole === Role.ADMIN;
  }

  private static isTaskParticipant(
    task: { assignedToId: string; assignments?: Array<{ userId: string }> },
    userId: string
  ): boolean {
    if (task.assignedToId === userId) return true;
    return Array.isArray(task.assignments) && task.assignments.some((a) => a.userId === userId);
  }

  private static getTaskInclude(detailed = false) {
    return {
      assignedTo: {
        select: { id: true, name: true, employeeId: true, email: true, role: true },
      },
      createdBy: {
        select: { id: true, name: true, employeeId: true, role: true },
      },
      project: detailed
        ? {
            include: {
              client: { select: { id: true, clientId: true, companyName: true } },
            },
          }
        : {
            select: { id: true, projectId: true, title: true, status: true, priority: true },
          },
      milestone: {
        select: { id: true, title: true, status: true, dueDate: true },
      },
      client: detailed
        ? {
            select: { id: true, clientId: true, companyName: true, contactPerson: true, phone: true },
          }
        : {
            select: { id: true, clientId: true, companyName: true, contactPerson: true },
          },
      lead: detailed
        ? {
            select: { id: true, leadId: true, companyName: true, contactPerson: true, phone: true },
          }
        : {
            select: { id: true, leadId: true, companyName: true },
          },
      assignments: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              employeeId: true,
              email: true,
              role: true,
              employeeProfile: { select: { designation: true, department: true } },
            },
          },
        },
        orderBy: { createdAt: 'asc' as const },
      },
      taskAttachments: {
        include: {
          uploadedBy: {
            select: { id: true, name: true, employeeId: true, role: true },
          },
        },
        orderBy: { createdAt: 'desc' as const },
      },
      ...(detailed
        ? {
            activities: {
              include: {
                user: { select: { id: true, name: true, employeeId: true, role: true } },
              },
              orderBy: { createdAt: 'desc' as const },
            },
          }
        : {
            _count: { select: { activities: true, taskAttachments: true } },
          }),
    };
  }

  private static async recalculateTaskRollup(
    tx: Prisma.TransactionClient,
    taskId: string,
    explicitAdminStatus?: TaskStatus
  ) {
    const [task, assignments] = await Promise.all([
      tx.task.findUnique({ where: { id: taskId } }),
      tx.taskAssignment.findMany({ where: { taskId } }),
    ]);

    if (!task) return null;

    if (assignments.length === 0) {
      const nextStatus = explicitAdminStatus || task.status;
      return tx.task.update({
        where: { id: taskId },
        data: {
          status: nextStatus,
          progressPercent: statusToPercent(nextStatus),
          completedAt: nextStatus === TaskStatus.COMPLETED ? new Date() : null,
        },
      });
    }

    const total = assignments.length;
    const completedCount = assignments.filter((a) => a.status === TaskStatus.COMPLETED).length;
    const reviewCount = assignments.filter((a) => a.status === TaskStatus.REVIEW).length;
    const inProgressCount = assignments.filter((a) => a.status === TaskStatus.IN_PROGRESS).length;
    const todoCount = assignments.filter((a) => a.status === TaskStatus.TODO).length;

    const computedPercent = Math.round((completedCount / total) * 100);

    let derivedStatus: TaskStatus;
    if (completedCount === total) {
      derivedStatus = TaskStatus.COMPLETED;
    } else if (todoCount === total) {
      derivedStatus = TaskStatus.TODO;
    } else if (reviewCount > 0 && inProgressCount === 0 && todoCount === 0) {
      derivedStatus = TaskStatus.REVIEW;
    } else {
      derivedStatus = TaskStatus.IN_PROGRESS;
    }

    const finalStatus = explicitAdminStatus || derivedStatus;
    const finalPercent = finalStatus === TaskStatus.COMPLETED ? 100 : computedPercent;

    return tx.task.update({
      where: { id: taskId },
      data: {
        status: finalStatus,
        progressPercent: finalPercent,
        completedAt:
          finalStatus === TaskStatus.COMPLETED ? task.completedAt || new Date() : null,
      },
    });
  }

  private static async notifyUsers(params: {
    userIds: string[];
    title: string;
    message: string;
    linkUrl: string;
    type?: string;
  }) {
    try {
      const uniqueIds = Array.from(new Set(params.userIds.filter(Boolean)));
      if (uniqueIds.length === 0) return;

      // Prevent duplicate unread notifications for the exact same event/target
      const existingUnread = await prisma.notification.findMany({
        where: {
          userId: { in: uniqueIds },
          title: params.title,
          linkUrl: params.linkUrl,
          isRead: false,
        },
        select: { userId: true },
      });
      const alreadyNotified = new Set(existingUnread.map((n) => n.userId));
      const recipients = uniqueIds.filter((uid) => !alreadyNotified.has(uid));

      if (recipients.length === 0) return;

      await prisma.notification.createMany({
        data: recipients.map((uid) => ({
          userId: uid,
          title: params.title,
          message: params.message,
          type: params.type || 'TASK',
          linkUrl: params.linkUrl,
        })),
      });
    } catch (err) {
      console.error('Task notification error:', err);
    }
  }

  private static buildTaskNotificationMessage(task: {
    title: string;
    priority: Priority;
    dueDate: Date | null;
    project?: { title?: string | null } | null;
  }): string {
    const parts = [task.title];
    if (task.project?.title) parts.push(`Project: ${task.project.title}`);
    parts.push(`Priority: ${task.priority}`);
    if (task.dueDate) {
      parts.push(`Due: ${new Date(task.dueDate).toLocaleDateString()}`);
    }
    return parts.join(' • ');
  }

  /**
   * 1. LIST TASKS with STRICT SERVER-SIDE MULTI-ASSIGNEE VISIBILITY
   */
  static async listTasks(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const {
        status,
        priority,
        category,
        projectId,
        leadId,
        clientId,
        assignedToId,
        timeframe,
        search,
      } = req.query;

      const isAdmin = TaskController.isAdminUser(req.user.role);
      const andConditions: any[] = [];

      // ── STRICT SERVER-SIDE VISIBILITY ENFORCEMENT ──
      if (isAdmin) {
        if (assignedToId && assignedToId !== 'ALL') {
          const empId = String(assignedToId);
          andConditions.push({
            OR: [
              { assignedToId: empId },
              { assignments: { some: { userId: empId } } },
            ],
          });
        }
      } else {
        // Non-admin employees strictly see ONLY tasks where they are assigned
        andConditions.push({
          OR: [
            { assignedToId: req.user.userId },
            { assignments: { some: { userId: req.user.userId } } },
          ],
        });
      }

      if (status && status !== 'ALL') {
        andConditions.push({ status: status as TaskStatus });
      }
      if (priority && priority !== 'ALL') {
        andConditions.push({ priority: priority as Priority });
      }
      if (category && category !== 'ALL') {
        andConditions.push({ category: normalizeCategory(category) });
      }
      if (projectId && projectId !== 'ALL') {
        andConditions.push({ projectId: String(projectId) });
      }
      if (leadId) andConditions.push({ leadId: String(leadId) });
      if (clientId) andConditions.push({ clientId: String(clientId) });

      if (search) {
        const queryStr = String(search).trim();
        andConditions.push({
          OR: [
            { title: { contains: queryStr, mode: 'insensitive' } },
            { taskId: { contains: queryStr, mode: 'insensitive' } },
            { description: { contains: queryStr, mode: 'insensitive' } },
          ],
        });
      }

      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      if (timeframe === 'today') {
        andConditions.push({ dueDate: { gte: startOfToday, lte: endOfToday } });
      } else if (timeframe === 'overdue') {
        andConditions.push({
          dueDate: { lt: startOfToday },
          status: { not: TaskStatus.COMPLETED },
        });
      } else if (timeframe === 'this_week') {
        const firstDayOfWeek = new Date(now);
        firstDayOfWeek.setDate(now.getDate() - now.getDay());
        firstDayOfWeek.setHours(0, 0, 0, 0);
        const lastDayOfWeek = new Date(firstDayOfWeek);
        lastDayOfWeek.setDate(lastDayOfWeek.getDate() + 6);
        lastDayOfWeek.setHours(23, 59, 59, 999);
        andConditions.push({ dueDate: { gte: firstDayOfWeek, lte: lastDayOfWeek } });
      } else if (timeframe === 'this_month') {
        const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        andConditions.push({ dueDate: { gte: firstDayOfMonth, lte: lastDayOfMonth } });
      }

      const where = andConditions.length > 0 ? { AND: andConditions } : {};

      const tasks = await prisma.task.findMany({
        where,
        include: TaskController.getTaskInclude(false),
        orderBy: [{ priority: 'desc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
      });

      res.json({ success: true, count: tasks.length, data: tasks });
    } catch (error: any) {
      console.error('List tasks error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve tasks' });
    }
  }

  /**
   * 2. GET TASK BY ID with PARTICIPANT OWNERSHIP VERIFICATION
   */
  static async getTaskById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;

      const task = await prisma.task.findFirst({
        where: { OR: [{ id }, { taskId: id }] },
        include: TaskController.getTaskInclude(true),
      });

      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);

      if (!isAdmin && !TaskController.isTaskParticipant(task, req.user.userId)) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permission to view or access this task.',
        });
        return;
      }

      res.json({ success: true, data: task });
    } catch (error: any) {
      console.error('Get task error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve task details' });
    }
  }

  /**
   * 3. CREATE NEW TASK (Single OR Multiple Employees + Secure File Attachments)
   */
  static async createTask(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const {
        title,
        description,
        category,
        priority,
        status,
        startDate,
        dueDate,
        assignedToId,
        assignedToIds,
        projectId,
        milestoneId,
        dependsOnTaskId,
        leadId,
        clientId,
        attachments,
        checklist,
        internalRemarks,
      } = req.body;

      if (!title || !String(title).trim()) {
        res.status(400).json({ success: false, message: 'Task title is required' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);
      let isManagedProject = false;
      if (!isAdmin && projectId) {
        const managedProject = await prisma.project.findFirst({
          where: { id: String(projectId), managerId: req.user.userId },
          select: { id: true },
        });
        isManagedProject = Boolean(managedProject);
      }
      const canAssignAnyone = isAdmin || isManagedProject;

      const parsedAssigneeIds = parseJsonField<string[]>(assignedToIds, []);
      const parsedChecklist = parseJsonField<Array<{ id: string; text: string; completed: boolean }>>(
        checklist,
        []
      );

      let uniqueAssignees: string[] = [];

      if (canAssignAnyone) {
        const candidateIds = [
          ...(Array.isArray(parsedAssigneeIds) ? parsedAssigneeIds : []),
          ...(assignedToId ? [String(assignedToId)] : []),
        ]
          .map((idVal) => String(idVal).trim())
          .filter(Boolean);

        uniqueAssignees = Array.from(new Set(candidateIds));

        if (assignedToIds !== undefined && uniqueAssignees.length === 0) {
          res.status(400).json({
            success: false,
            message: 'Please select at least one active employee to assign this task.',
          });
          return;
        }

        if (uniqueAssignees.length === 0) {
          uniqueAssignees = [req.user.userId];
        }

        const validEmployees = await prisma.user.findMany({
          where: {
            id: { in: uniqueAssignees },
            isActive: true,
            role: { not: Role.CLIENT },
          },
          select: { id: true, name: true },
        });

        if (validEmployees.length !== uniqueAssignees.length) {
          res.status(400).json({
            success: false,
            message: 'One or more assigned employees are inactive or do not exist.',
          });
          return;
        }
      } else {
        // Employees CANNOT assign tasks to other employees
        const attemptedOther =
          (assignedToId && String(assignedToId) !== req.user.userId) ||
          (Array.isArray(parsedAssigneeIds) &&
            parsedAssigneeIds.some((uid) => String(uid) !== req.user!.userId));

        if (attemptedOther) {
          res.status(403).json({
            success: false,
            message: 'Forbidden: Employees cannot assign tasks to other employees.',
          });
          return;
        }
        uniqueAssignees = [req.user.userId];
      }

      const initialStatus = status ? (status as TaskStatus) : TaskStatus.TODO;
      const initialPriority = priority ? (priority as Priority) : Priority.MEDIUM;
      const normalizedCategory = normalizeCategory(category);
      const sanitizedChecklist = Array.isArray(parsedChecklist)
        ? parsedChecklist
            .filter((item) => item && typeof item.text === 'string' && item.text.trim())
            .map((item, idx) => ({
              id: item.id || `chk-${Date.now()}-${idx}`,
              text: item.text.trim(),
              completed: Boolean(item.completed),
            }))
        : [];

      const uploadedFiles = (req.files as Express.Multer.File[]) || [];
      const taskId = await generateEntityId('TASK');
      const projectActivityId = projectId ? await generateEntityId('ACTIVITY') : null;
      const creatorId = req.user.userId;
      const creatorName = req.user.name || 'System Admin';

      const createdTask = await prisma.$transaction(async (tx) => {
        const assigneeUsers = await tx.user.findMany({
          where: { id: { in: uniqueAssignees } },
          select: { id: true, name: true },
        });
        const assigneeNameList = assigneeUsers.map((u) => u.name).join(', ');

        const task = await tx.task.create({
          data: {
            taskId,
            title: String(title).trim(),
            description: description ? String(description).trim() : null,
            category: normalizedCategory,
            priority: initialPriority,
            status: initialStatus,
            progressPercent: initialStatus === TaskStatus.COMPLETED ? 100 : 0,
            startDate: startDate ? new Date(startDate) : new Date(),
            dueDate: dueDate ? new Date(dueDate) : null,
            completedAt: initialStatus === TaskStatus.COMPLETED ? new Date() : null,
            assignedToId: uniqueAssignees[0],
            createdById: creatorId,
            projectId: projectId ? String(projectId) : null,
            milestoneId: milestoneId ? String(milestoneId) : null,
            dependsOnTaskId: dependsOnTaskId ? String(dependsOnTaskId) : null,
            leadId: leadId ? String(leadId) : null,
            clientId: clientId ? String(clientId) : null,
            attachments: attachments && String(attachments).trim() ? String(attachments).trim() : undefined,
            checklist: sanitizedChecklist.length > 0 ? sanitizedChecklist : undefined,
            internalRemarks: internalRemarks ? String(internalRemarks).trim() || null : null,
            assignments: {
              create: uniqueAssignees.map((uid) => ({
                userId: uid,
                status: initialStatus,
                progressPercent: statusToPercent(initialStatus),
                assignedById: creatorId,
                startedAt: initialStatus === TaskStatus.IN_PROGRESS ? new Date() : null,
                completedAt: initialStatus === TaskStatus.COMPLETED ? new Date() : null,
              })),
            },
            activities: {
              create: {
                userId: creatorId,
                type: 'CREATED',
                remarks: `Task created by ${creatorName} and assigned to: ${assigneeNameList}`,
                newStatus: initialStatus,
              },
            },
          },
        });

        // Save uploaded private files & preserve metadata/activity
        if (uploadedFiles.length > 0) {
          for (const file of uploadedFiles) {
            const savedMeta = await savePrivateTaskFile(task.id, file);
            await tx.taskAttachment.create({
              data: {
                taskId: task.id,
                uploadedById: creatorId,
                originalName: savedMeta.originalName,
                storedName: savedMeta.storedName,
                mimeType: savedMeta.mimeType,
                extension: savedMeta.extension,
                fileSize: savedMeta.fileSize,
                storagePath: savedMeta.storagePath,
              },
            });
          }

          await tx.taskActivity.create({
            data: {
              taskId: task.id,
              userId: creatorId,
              type: 'ATTACHMENT_UPLOADED',
              remarks: `Uploaded ${uploadedFiles.length} file(s): ${uploadedFiles
                .map((f) => f.originalname)
                .join(', ')}`,
            },
          });
        }

        if (projectId && projectActivityId) {
          await tx.activity.create({
            data: {
              activityId: projectActivityId,
              type: 'TASK_CREATED',
              summary: `Task ${taskId} created: ${task.title}`,
              details: `Assigned to ${assigneeNameList}`,
              projectId: String(projectId),
              userId: creatorId,
            },
          });
        }

        return tx.task.findUniqueOrThrow({
          where: { id: task.id },
          include: TaskController.getTaskInclude(true),
        });
      });

      // Notify every assigned employee cleanly
      await TaskController.notifyUsers({
        userIds: uniqueAssignees,
        title: `New Task Assigned: ${createdTask.taskId}`,
        message: TaskController.buildTaskNotificationMessage(createdTask),
        linkUrl: `/tasks?taskId=${createdTask.id}`,
      });

      await logAudit(req, 'CREATE', 'TASK', createdTask.id, null, {
        taskId,
        title: createdTask.title,
        assignedToIds: uniqueAssignees,
        attachmentCount: uploadedFiles.length,
      });

      res.status(201).json({
        success: true,
        message: `Task ${taskId} created and assigned to ${uniqueAssignees.length} team member(s)`,
        data: createdTask,
      });
    } catch (error: any) {
      console.error('Create task error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to create task' });
    }
  }

  /**
   * 4. UPDATE TASK with MULTI-ASSIGNEE REASSIGNMENT & PROGRESS PROTECTION
   */
  static async updateTask(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const existingTask = await prisma.task.findUnique({
        where: { id },
        include: {
          assignments: true,
          project: { select: { id: true, title: true, managerId: true } },
        },
      });

      if (!existingTask) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);
      const isProjectManager = existingTask.project?.managerId === req.user.userId;
      const canManageTask = isAdmin || isProjectManager;

      if (!canManageTask && !TaskController.isTaskParticipant(existingTask, req.user.userId)) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permission to modify this task.',
        });
        return;
      }

      const {
        title,
        description,
        category,
        priority,
        status,
        startDate,
        dueDate,
        assignedToId,
        assignedToIds,
        projectId,
        milestoneId,
        dependsOnTaskId,
        completionRemarks,
        reviewFeedback,
        internalRemarks,
        checklist,
        attachments,
      } = req.body;

      // Employees cannot reassign or alter ownership
      if (!canManageTask) {
        const parsedIds = parseJsonField<string[]>(assignedToIds, []);
        const attemptedReassign =
          (assignedToId !== undefined && assignedToId !== existingTask.assignedToId) ||
          (assignedToIds !== undefined &&
            (!Array.isArray(parsedIds) ||
              parsedIds.some((uid) => String(uid) !== req.user!.userId)));

        if (attemptedReassign) {
          res.status(403).json({
            success: false,
            message: 'Forbidden: Employees cannot change task ownership or reassign tasks.',
          });
          return;
        }
      }

      let addedAssigneeIds: string[] = [];
      let validatedTargetAssignees: string[] | null = null;

      if (canManageTask && (assignedToIds !== undefined || assignedToId !== undefined)) {
        const parsedIds = parseJsonField<string[]>(assignedToIds, []);
        const combined = [
          ...(Array.isArray(parsedIds) ? parsedIds : []),
          ...(assignedToId ? [String(assignedToId)] : []),
        ]
          .map((v) => String(v).trim())
          .filter(Boolean);

        validatedTargetAssignees = Array.from(new Set(combined));
        if (validatedTargetAssignees.length === 0) {
          res.status(400).json({
            success: false,
            message: 'At least one active employee must remain assigned to the task.',
          });
          return;
        }

        const validEmployees = await prisma.user.findMany({
          where: {
            id: { in: validatedTargetAssignees },
            isActive: true,
            role: { not: Role.CLIENT },
          },
          select: { id: true },
        });
        if (validEmployees.length !== validatedTargetAssignees.length) {
          res.status(400).json({
            success: false,
            message: 'One or more selected employees are inactive or do not exist.',
          });
          return;
        }
      }

      const newStatus = status ? (status as TaskStatus) : undefined;
      const actorId = req.user.userId;

      const updatedTask = await prisma.$transaction(async (tx) => {
        const updateData: any = {};

        if (canManageTask) {
          if (title !== undefined) updateData.title = String(title).trim();
          if (description !== undefined) updateData.description = description ? String(description).trim() : null;
          if (category !== undefined) updateData.category = normalizeCategory(category);
          if (priority !== undefined) updateData.priority = priority as Priority;
          if (startDate !== undefined) updateData.startDate = startDate ? new Date(startDate) : null;
          if (dueDate !== undefined) updateData.dueDate = dueDate ? new Date(dueDate) : null;
          if (projectId !== undefined) updateData.projectId = projectId || null;
          if (milestoneId !== undefined) updateData.milestoneId = milestoneId || null;
          if (dependsOnTaskId !== undefined) updateData.dependsOnTaskId = dependsOnTaskId || null;
          if (reviewFeedback !== undefined) updateData.reviewFeedback = reviewFeedback;
          if (internalRemarks !== undefined) updateData.internalRemarks = internalRemarks ? String(internalRemarks).trim() : null;
          if (attachments !== undefined) updateData.attachments = attachments;
          if (checklist !== undefined) {
            const parsedChk = parseJsonField<any[]>(checklist, []);
            updateData.checklist = parsedChk;
          }

          if (validatedTargetAssignees) {
            const currentIds = new Set(existingTask.assignments.map((a) => a.userId));
            addedAssigneeIds = validatedTargetAssignees.filter((uid) => !currentIds.has(uid));
            const removedIds = Array.from(currentIds).filter(
              (uid) => !validatedTargetAssignees!.includes(uid)
            );

            if (removedIds.length > 0) {
              await tx.taskAssignment.deleteMany({
                where: { taskId: id, userId: { in: removedIds } },
              });
            }

            if (addedAssigneeIds.length > 0) {
              await tx.taskAssignment.createMany({
                data: addedAssigneeIds.map((uid) => ({
                  taskId: id,
                  userId: uid,
                  status: TaskStatus.TODO,
                  progressPercent: 0,
                  assignedById: actorId,
                })),
              });
            }

            updateData.assignedToId = validatedTargetAssignees[0];

            if (addedAssigneeIds.length > 0 || removedIds.length > 0) {
              const addedUsers = addedAssigneeIds.length
                ? await tx.user.findMany({
                    where: { id: { in: addedAssigneeIds } },
                    select: { name: true },
                  })
                : [];
              await tx.taskActivity.create({
                data: {
                  taskId: id,
                  userId: actorId,
                  type: 'REASSIGNED',
                  remarks: `Task assignments updated${
                    addedUsers.length ? ` • Added: ${addedUsers.map((u) => u.name).join(', ')}` : ''
                  }${removedIds.length ? ` • Removed: ${removedIds.length} member(s)` : ''}`,
                },
              });
            }
          }

          if (Object.keys(updateData).length > 0) {
            await tx.task.update({ where: { id }, data: updateData });
          }

          // Super Admin can explicitly override overall task status
          await TaskController.recalculateTaskRollup(tx, id, newStatus);

          if (newStatus && newStatus !== existingTask.status) {
            await tx.taskActivity.create({
              data: {
                taskId: id,
                userId: actorId,
                type: newStatus === TaskStatus.COMPLETED ? 'COMPLETED' : 'STATUS_CHANGE',
                oldStatus: existingTask.status,
                newStatus,
                remarks: completionRemarks || `Task status overridden to ${newStatus} by Admin`,
              },
            });
          }
        } else {
          // Regular Employee updates ONLY their own progress/remarks/checklist completion
          if (completionRemarks !== undefined) updateData.completionRemarks = completionRemarks;
          if (attachments !== undefined) updateData.attachments = attachments;
          if (checklist !== undefined) {
            const parsedChk = parseJsonField<any[]>(checklist, []);
            updateData.checklist = parsedChk;
          }
          if (Object.keys(updateData).length > 0) {
            await tx.task.update({ where: { id }, data: updateData });
          }

          if (newStatus) {
            await tx.taskAssignment.upsert({
              where: { taskId_userId: { taskId: id, userId: actorId } },
              update: {
                status: newStatus,
                progressPercent: statusToPercent(newStatus),
                progressNotes: completionRemarks ?? undefined,
                startedAt: newStatus === TaskStatus.IN_PROGRESS ? new Date() : undefined,
                submittedAt: newStatus === TaskStatus.REVIEW ? new Date() : undefined,
                completedAt: newStatus === TaskStatus.COMPLETED ? new Date() : null,
              },
              create: {
                taskId: id,
                userId: actorId,
                status: newStatus,
                progressPercent: statusToPercent(newStatus),
                progressNotes: completionRemarks || null,
                assignedById: existingTask.createdById,
              },
            });

            await tx.taskActivity.create({
              data: {
                taskId: id,
                userId: actorId,
                type:
                  newStatus === TaskStatus.COMPLETED
                    ? 'COMPLETED'
                    : newStatus === TaskStatus.REVIEW
                    ? 'REVIEW_SUBMITTED'
                    : 'PROGRESS_UPDATE',
                oldStatus: existingTask.status,
                newStatus,
                remarks: completionRemarks || `Individual status updated to ${newStatus}`,
              },
            });
          }

          await TaskController.recalculateTaskRollup(tx, id);
        }

        return tx.task.findUniqueOrThrow({
          where: { id },
          include: TaskController.getTaskInclude(true),
        });
      });

      // Notify newly added assignees
      if (addedAssigneeIds.length > 0) {
        await TaskController.notifyUsers({
          userIds: addedAssigneeIds,
          title: `Task Assigned (Reassigned): ${updatedTask.taskId}`,
          message: TaskController.buildTaskNotificationMessage(updatedTask),
          linkUrl: `/tasks?taskId=${updatedTask.id}`,
        });
      }

      // Notify Super Admin if an employee completed or submitted review
      if (!isAdmin && (newStatus === TaskStatus.COMPLETED || newStatus === TaskStatus.REVIEW)) {
        const superAdmins = await prisma.user.findMany({
          where: { role: Role.SUPER_ADMIN, isActive: true },
          select: { id: true },
        });
        await TaskController.notifyUsers({
          userIds: superAdmins.map((u) => u.id),
          title:
            newStatus === TaskStatus.COMPLETED
              ? `Task Progress Completed: ${updatedTask.taskId}`
              : `Review Requested: ${updatedTask.taskId}`,
          message: `${req.user.name} marked their progress as ${newStatus} on "${updatedTask.title}"`,
          linkUrl: `/tasks?taskId=${updatedTask.id}`,
        });
      }

      // Log Project Activity if a project task transitions to COMPLETED
      if (
        updatedTask.projectId &&
        updatedTask.status === TaskStatus.COMPLETED &&
        existingTask.status !== TaskStatus.COMPLETED
      ) {
        const actId = await generateEntityId('ACTIVITY');
        await prisma.activity.create({
          data: {
            activityId: actId,
            type: 'TASK_COMPLETED',
            summary: `Task ${updatedTask.taskId} completed: ${updatedTask.title}`,
            details: `Marked completed by ${req.user.name}`,
            projectId: updatedTask.projectId,
            userId: req.user.userId,
          },
        });
      }

      await logAudit(req, 'UPDATE', 'TASK', id, existingTask, updatedTask);

      res.json({
        success: true,
        message: 'Task updated successfully',
        data: updatedTask,
      });
    } catch (error: any) {
      console.error('Update task error:', error);
      res.status(500).json({ success: false, message: 'Failed to update task' });
    }
  }

  /**
   * 4B. UPDATE INDIVIDUAL ASSIGNEE PROGRESS (Dedicated Multi-Assignee Endpoint)
   */
  static async updateMyProgress(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const { status, progressNotes, checklist, targetUserId } = req.body;

      if (!status || !Object.values(TaskStatus).includes(status as TaskStatus)) {
        res.status(400).json({ success: false, message: 'Valid task status is required' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);
      const task = await prisma.task.findUnique({
        where: { id },
        include: { assignments: true, project: { select: { title: true } } },
      });

      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      if (!isAdmin && !TaskController.isTaskParticipant(task, req.user.userId)) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You are not assigned to this task.',
        });
        return;
      }

      if (!isAdmin && targetUserId && targetUserId !== req.user.userId) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You can only update your own task progress.',
        });
        return;
      }

      const effectiveUserId = isAdmin && targetUserId ? String(targetUserId) : req.user.userId;
      const nextStatus = status as TaskStatus;
      const nextPercent = statusToPercent(nextStatus);
      const actorId = req.user.userId;

      const updatedTask = await prisma.$transaction(async (tx) => {
        const existingAssignment = await tx.taskAssignment.findUnique({
          where: { taskId_userId: { taskId: id, userId: effectiveUserId } },
        });

        if (!existingAssignment && effectiveUserId !== task.assignedToId && !isAdmin) {
          throw new Error('ASSIGNMENT_NOT_FOUND');
        }

        await tx.taskAssignment.upsert({
          where: { taskId_userId: { taskId: id, userId: effectiveUserId } },
          update: {
            status: nextStatus,
            progressPercent: nextPercent,
            progressNotes: progressNotes !== undefined ? String(progressNotes).trim() : undefined,
            startedAt:
              nextStatus === TaskStatus.IN_PROGRESS && !existingAssignment?.startedAt
                ? new Date()
                : undefined,
            submittedAt: nextStatus === TaskStatus.REVIEW ? new Date() : undefined,
            completedAt: nextStatus === TaskStatus.COMPLETED ? new Date() : null,
          },
          create: {
            taskId: id,
            userId: effectiveUserId,
            status: nextStatus,
            progressPercent: nextPercent,
            progressNotes: progressNotes ? String(progressNotes).trim() : null,
            assignedById: task.createdById,
          },
        });

        if (checklist !== undefined) {
          await tx.task.update({
            where: { id },
            data: { checklist: parseJsonField<any[]>(checklist, []) },
          });
        }

        await tx.taskActivity.create({
          data: {
            taskId: id,
            userId: actorId,
            type:
              nextStatus === TaskStatus.COMPLETED
                ? 'COMPLETED'
                : nextStatus === TaskStatus.REVIEW
                ? 'REVIEW_SUBMITTED'
                : 'PROGRESS_UPDATE',
            oldStatus: existingAssignment?.status || task.status,
            newStatus: nextStatus,
            remarks:
              (progressNotes && String(progressNotes).trim()) ||
              `Progress updated to ${nextStatus}`,
          },
        });

        await TaskController.recalculateTaskRollup(tx, id);

        return tx.task.findUniqueOrThrow({
          where: { id },
          include: TaskController.getTaskInclude(true),
        });
      });

      if (nextStatus === TaskStatus.COMPLETED || nextStatus === TaskStatus.REVIEW) {
        const superAdmins = await prisma.user.findMany({
          where: { role: Role.SUPER_ADMIN, isActive: true },
          select: { id: true },
        });
        await TaskController.notifyUsers({
          userIds: superAdmins.map((u) => u.id),
          title:
            nextStatus === TaskStatus.COMPLETED
              ? `Task Progress Completed: ${updatedTask.taskId}`
              : `Review Requested: ${updatedTask.taskId}`,
          message: `${req.user.name} marked their part as ${nextStatus} (${updatedTask.progressPercent}% overall) on "${updatedTask.title}"`,
          linkUrl: `/tasks?taskId=${updatedTask.id}`,
        });
      }

      res.json({
        success: true,
        message: `Your progress has been updated to ${nextStatus}`,
        data: updatedTask,
      });
    } catch (error: any) {
      if (error?.message === 'ASSIGNMENT_NOT_FOUND') {
        res.status(403).json({ success: false, message: 'You are not assigned to this task.' });
        return;
      }
      console.error('Update my progress error:', error);
      res.status(500).json({ success: false, message: 'Failed to update progress' });
    }
  }

  /**
   * 5. SUBMIT WORK FOR ADMIN REVIEW (Assigned Employee)
   */
  static async submitForReview(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const { remarks, attachment } = req.body;

      const task = await prisma.task.findUnique({
        where: { id },
        include: { assignments: true, project: { select: { title: true } } },
      });
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);
      if (!isAdmin && !TaskController.isTaskParticipant(task, req.user.userId)) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You can only submit work for tasks assigned to you.',
        });
        return;
      }

      const actorId = req.user.userId;
      const updated = await prisma.$transaction(async (tx) => {
        await tx.taskAssignment.upsert({
          where: { taskId_userId: { taskId: id, userId: actorId } },
          update: {
            status: TaskStatus.REVIEW,
            progressPercent: statusToPercent(TaskStatus.REVIEW),
            progressNotes: remarks || null,
            submittedAt: new Date(),
          },
          create: {
            taskId: id,
            userId: actorId,
            status: TaskStatus.REVIEW,
            progressPercent: statusToPercent(TaskStatus.REVIEW),
            progressNotes: remarks || null,
            submittedAt: new Date(),
            assignedById: task.createdById,
          },
        });

        await tx.task.update({
          where: { id },
          data: {
            submittedForReviewAt: new Date(),
            completionRemarks: remarks || null,
          },
        });

        await TaskController.recalculateTaskRollup(tx, id);

        await tx.taskActivity.create({
          data: {
            taskId: id,
            userId: actorId,
            type: 'REVIEW_SUBMITTED',
            oldStatus: task.status,
            newStatus: TaskStatus.REVIEW,
            remarks: remarks || 'Work submitted for admin review',
            attachment: attachment || null,
          },
        });

        return tx.task.findUniqueOrThrow({
          where: { id },
          include: TaskController.getTaskInclude(true),
        });
      });

      const superAdmins = await prisma.user.findMany({
        where: { role: Role.SUPER_ADMIN, isActive: true },
        select: { id: true },
      });
      await TaskController.notifyUsers({
        userIds: superAdmins.map((u) => u.id),
        title: `Review Requested: ${updated.taskId}`,
        message: `${req.user.name} submitted "${updated.title}" for review`,
        linkUrl: `/tasks?taskId=${updated.id}`,
      });

      res.json({
        success: true,
        message: 'Task submitted for admin review successfully',
        data: updated,
      });
    } catch (error: any) {
      console.error('Submit review error:', error);
      res.status(500).json({ success: false, message: 'Failed to submit task for review' });
    }
  }

  /**
   * 6. ADMIN REVIEW: APPROVE OR REJECT (Super Admin / Admin Only)
   */
  static async reviewTask(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);
      if (!isAdmin) {
        res.status(403).json({ success: false, message: 'Forbidden: Only Super Admin can review tasks.' });
        return;
      }

      const { id } = req.params;
      const { action, feedback } = req.body;

      const task = await prisma.task.findUnique({
        where: { id },
        include: { assignments: true },
      });
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      const isApproved = action === 'APPROVE';
      const targetStatus = isApproved ? TaskStatus.COMPLETED : TaskStatus.IN_PROGRESS;
      const actorId = req.user.userId;

      const updated = await prisma.$transaction(async (tx) => {
        if (isApproved) {
          await tx.taskAssignment.updateMany({
            where: { taskId: id },
            data: {
              status: TaskStatus.COMPLETED,
              progressPercent: 100,
              completedAt: new Date(),
            },
          });
        } else {
          await tx.taskAssignment.updateMany({
            where: { taskId: id, status: TaskStatus.REVIEW },
            data: {
              status: TaskStatus.IN_PROGRESS,
              progressPercent: 50,
            },
          });
        }

        await tx.task.update({
          where: { id },
          data: {
            reviewFeedback: feedback || null,
          },
        });

        await TaskController.recalculateTaskRollup(tx, id, targetStatus);

        await tx.taskActivity.create({
          data: {
            taskId: id,
            userId: actorId,
            type: isApproved ? 'REVIEW_APPROVED' : 'REVIEW_REJECTED',
            oldStatus: task.status,
            newStatus: targetStatus,
            remarks: feedback || (isApproved ? 'Approved by Admin' : 'Changes requested by Admin'),
          },
        });

        return tx.task.findUniqueOrThrow({
          where: { id },
          include: TaskController.getTaskInclude(true),
        });
      });

      const assigneeIds = updated.assignments.map((a) => a.userId);
      await TaskController.notifyUsers({
        userIds: assigneeIds.length ? assigneeIds : [updated.assignedToId],
        title: `Task Review ${isApproved ? 'Approved' : 'Returned'}: ${updated.taskId}`,
        message: `${updated.title}${feedback ? ` • Feedback: ${feedback}` : ''}`,
        linkUrl: `/tasks?taskId=${updated.id}`,
      });

      res.json({
        success: true,
        message: isApproved ? 'Task approved and completed' : 'Task rejected and returned to In Progress',
        data: updated,
      });
    } catch (error: any) {
      console.error('Review task error:', error);
      res.status(500).json({ success: false, message: 'Failed to complete review' });
    }
  }

  /**
   * 7. ADD PROGRESS / COMMENT ACTIVITY
   */
  static async addTaskActivity(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const { remarks, attachment, type = 'PROGRESS_UPDATE' } = req.body;

      if (!remarks || !remarks.trim()) {
        res.status(400).json({ success: false, message: 'Remarks or progress notes are required' });
        return;
      }

      const task = await prisma.task.findUnique({
        where: { id },
        include: { assignments: true },
      });
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);
      if (!isAdmin && !TaskController.isTaskParticipant(task, req.user.userId)) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You can only add progress notes to tasks assigned to you.',
        });
        return;
      }

      const activity = await prisma.taskActivity.create({
        data: {
          taskId: id,
          userId: req.user.userId,
          type,
          remarks: remarks.trim(),
          attachment: attachment || null,
        },
        include: {
          user: { select: { id: true, name: true, employeeId: true, role: true } },
        },
      });

      res.status(201).json({
        success: true,
        message: 'Progress update logged successfully',
        data: activity,
      });
    } catch (error: any) {
      console.error('Add task activity error:', error);
      res.status(500).json({ success: false, message: 'Failed to record progress note' });
    }
  }

  /**
   * 7B. UPLOAD ADDITIONAL ATTACHMENTS TO EXISTING TASK (RBAC Protected)
   */
  static async uploadAttachments(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const task = await prisma.task.findUnique({
        where: { id },
        include: { assignments: true },
      });

      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);
      if (!isAdmin && !TaskController.isTaskParticipant(task, req.user.userId)) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permission to upload files to this task.',
        });
        return;
      }

      const uploadedFiles = (req.files as Express.Multer.File[]) || [];
      if (uploadedFiles.length === 0) {
        res.status(400).json({ success: false, message: 'Please attach at least one valid file.' });
        return;
      }

      const uploaderId = req.user.userId;
      const savedRecords = await prisma.$transaction(async (tx) => {
        const created: any[] = [];
        for (const file of uploadedFiles) {
          const savedMeta = await savePrivateTaskFile(task.id, file);
          const rec = await tx.taskAttachment.create({
            data: {
              taskId: task.id,
              uploadedById: uploaderId,
              originalName: savedMeta.originalName,
              storedName: savedMeta.storedName,
              mimeType: savedMeta.mimeType,
              extension: savedMeta.extension,
              fileSize: savedMeta.fileSize,
              storagePath: savedMeta.storagePath,
            },
            include: {
              uploadedBy: { select: { id: true, name: true, employeeId: true, role: true } },
            },
          });
          created.push(rec);
        }

        await tx.taskActivity.create({
          data: {
            taskId: task.id,
            userId: uploaderId,
            type: 'ATTACHMENT_UPLOADED',
            remarks: `Uploaded ${created.length} file(s): ${created
              .map((c) => c.originalName)
              .join(', ')}`,
          },
        });

        return created;
      });

      await logAudit(req, 'UPLOAD_TASK_ATTACHMENTS', 'TASK', task.id, null, {
        files: savedRecords.map((r) => ({ id: r.id, name: r.originalName, size: r.fileSize })),
      });

      res.status(201).json({
        success: true,
        message: `${savedRecords.length} attachment(s) uploaded securely`,
        data: savedRecords,
      });
    } catch (error: any) {
      console.error('Upload task attachments error:', error);
      res.status(500).json({ success: false, message: 'Failed to upload task attachments' });
    }
  }

  /**
   * 7C. SECURELY PREVIEW / DOWNLOAD PRIVATE TASK ATTACHMENT
   */
  static async serveAttachment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id, attachmentId } = req.params;
      const isDownload = req.query.download === '1' || req.query.download === 'true';

      const task = await prisma.task.findUnique({
        where: { id },
        include: { assignments: true },
      });

      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);
      if (!isAdmin && !TaskController.isTaskParticipant(task, req.user.userId)) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You are not authorized to access this task attachment.',
        });
        return;
      }

      const attachment = await prisma.taskAttachment.findFirst({
        where: { id: attachmentId, taskId: task.id },
      });

      if (!attachment) {
        res.status(404).json({ success: false, message: 'Attachment not found' });
        return;
      }

      const absPath = resolvePrivateTaskFilePath(attachment.storagePath);
      if (!absPath || !fs.existsSync(absPath)) {
        res.status(404).json({ success: false, message: 'Attachment file missing from storage' });
        return;
      }

      const safeFilename = attachment.originalName.replace(/["\r\n]/g, '_');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Type', attachment.mimeType || 'application/octet-stream');
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename="${safeFilename}"`
      );
      res.sendFile(absPath);
    } catch (error: any) {
      console.error('Serve task attachment error:', error);
      res.status(500).json({ success: false, message: 'Failed to serve task attachment' });
    }
  }

  /**
   * 8. DELETE TASK (Super Admin / Admin Only)
   */
  static async deleteTask(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);
      if (!isAdmin) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Employees cannot delete tasks. Please contact Super Admin.',
        });
        return;
      }

      const { id } = req.params;
      const task = await prisma.task.findUnique({ where: { id } });
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      await prisma.task.delete({ where: { id } });
      await logAudit(req, 'DELETE', 'TASK', id, task, null);

      res.json({ success: true, message: `Task ${task.taskId} deleted successfully` });
    } catch (error: any) {
      console.error('Delete task error:', error);
      res.status(500).json({ success: false, message: 'Failed to delete task' });
    }
  }

  /**
   * 9. GET ACTIVE STAFF MEMBERS (For multi-select assignment & filter dropdowns)
   */
  static async getStaff(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const staff = await prisma.user.findMany({
        where: {
          isActive: true,
          role: { not: Role.CLIENT },
        },
        select: {
          id: true,
          name: true,
          email: true,
          employeeId: true,
          role: true,
          employeeProfile: {
            select: { designation: true, department: true },
          },
        },
        orderBy: { name: 'asc' },
      });

      res.json({ success: true, data: staff });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to fetch staff members' });
    }
  }

  /**
   * 10. ROLE-BASED TASK ANALYTICS & MULTI-ASSIGNEE WORKLOAD METRICS
   */
  static async getTaskAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

      if (isAdmin) {
        const [
          totalTasks,
          completedTasks,
          pendingTasks,
          inProgressTasks,
          reviewTasks,
          overdueTasks,
          totalProjects,
          activeProjects,
          employees,
        ] = await Promise.all([
          prisma.task.count(),
          prisma.task.count({ where: { status: TaskStatus.COMPLETED } }),
          prisma.task.count({ where: { status: TaskStatus.TODO } }),
          prisma.task.count({ where: { status: TaskStatus.IN_PROGRESS } }),
          prisma.task.count({ where: { status: TaskStatus.REVIEW } }),
          prisma.task.count({
            where: {
              status: { not: TaskStatus.COMPLETED },
              dueDate: { lt: startOfToday },
            },
          }),
          prisma.project.count(),
          prisma.project.count({
            where: { status: { in: ['PLANNING', 'IN_PROGRESS', 'TESTING'] } },
          }),
          prisma.user.findMany({
            where: { isActive: true, role: { not: Role.CLIENT } },
            select: {
              id: true,
              name: true,
              employeeId: true,
              role: true,
              assignedTasks: {
                select: { id: true, status: true, dueDate: true },
              },
              taskAssignments: {
                select: {
                  taskId: true,
                  status: true,
                  task: { select: { id: true, status: true, dueDate: true } },
                },
              },
            },
          }),
        ]);

        const employeePerformance = employees.map((emp) => {
          const mergedMap = new Map<string, { status: TaskStatus; dueDate: Date | null }>();
          for (const t of emp.assignedTasks) {
            mergedMap.set(t.id, { status: t.status, dueDate: t.dueDate });
          }
          for (const a of emp.taskAssignments) {
            mergedMap.set(a.taskId, {
              status: a.status,
              dueDate: a.task.dueDate,
            });
          }

          const items = Array.from(mergedMap.values());
          const total = items.length;
          const completed = items.filter((t) => t.status === TaskStatus.COMPLETED).length;
          const pending = items.filter((t) => t.status === TaskStatus.TODO).length;
          const inProgress = items.filter((t) => t.status === TaskStatus.IN_PROGRESS).length;
          const review = items.filter((t) => t.status === TaskStatus.REVIEW).length;
          const overdue = items.filter(
            (t) => t.status !== TaskStatus.COMPLETED && t.dueDate && new Date(t.dueDate) < startOfToday
          ).length;

          const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

          return {
            id: emp.id,
            name: emp.name,
            employeeId: emp.employeeId,
            role: emp.role,
            total,
            completed,
            pending,
            inProgress,
            review,
            overdue,
            completionRate,
          };
        });

        res.json({
          success: true,
          data: {
            isSuperAdmin: true,
            metrics: {
              totalProjects,
              activeProjects,
              totalTasks,
              completedTasks,
              pendingTasks,
              inProgressTasks,
              reviewTasks,
              overdueTasks,
              completionRate: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
            },
            employeePerformance,
          },
        });
      } else {
        const userId = req.user.userId;
        const myScopeWhere = {
          OR: [
            { assignedToId: userId },
            { assignments: { some: { userId } } },
          ],
        };

        const [
          myAssignedTasks,
          myCompletedTasks,
          myPendingTasks,
          myInProgressTasks,
          myReviewTasks,
          myOverdueTasks,
          myActiveProjectsCount,
          upcomingDeadlines,
        ] = await Promise.all([
          prisma.task.count({ where: myScopeWhere }),
          prisma.task.count({ where: { ...myScopeWhere, status: TaskStatus.COMPLETED } }),
          prisma.task.count({ where: { ...myScopeWhere, status: TaskStatus.TODO } }),
          prisma.task.count({ where: { ...myScopeWhere, status: TaskStatus.IN_PROGRESS } }),
          prisma.task.count({ where: { ...myScopeWhere, status: TaskStatus.REVIEW } }),
          prisma.task.count({
            where: {
              ...myScopeWhere,
              status: { not: TaskStatus.COMPLETED },
              dueDate: { lt: startOfToday },
            },
          }),
          prisma.project.count({
            where: {
              OR: [
                { managerId: userId },
                { members: { some: { userId } } },
                { tasks: { some: myScopeWhere } },
              ],
              status: { in: ['PLANNING', 'IN_PROGRESS', 'TESTING'] },
            },
          }),
          prisma.task.findMany({
            where: {
              ...myScopeWhere,
              status: { not: TaskStatus.COMPLETED },
              dueDate: { gte: startOfToday },
            },
            select: { id: true, taskId: true, title: true, priority: true, dueDate: true },
            orderBy: { dueDate: 'asc' },
            take: 5,
          }),
        ]);

        res.json({
          success: true,
          data: {
            isSuperAdmin: false,
            metrics: {
              myAssignedTasks,
              myActiveProjects: myActiveProjectsCount,
              myCompletedTasks,
              myPendingTasks,
              myInProgressTasks,
              myReviewTasks,
              myOverdueTasks,
              completionRate:
                myAssignedTasks > 0 ? Math.round((myCompletedTasks / myAssignedTasks) * 100) : 0,
            },
            upcomingDeadlines,
          },
        });
      }
    } catch (error: any) {
      console.error('Task analytics error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve task analytics' });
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
