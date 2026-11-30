import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { logAudit } from '../middleware/auditMiddleware';
import { TaskStatus, Priority, Role } from '@prisma/client';

export class TaskController {
  /**
   * Helper to check if the current user is an Admin / Super Admin
   */
  private static isAdminUser(userRole?: Role): boolean {
    return userRole === Role.SUPER_ADMIN || userRole === Role.ADMIN;
  }

  /**
   * 1. LIST TASKS with STRICT ROLE-BASED VISIBILITY
   * - Super Admin / Admin: Can view all tasks or filter by any employee/project.
   * - Employee: STRICTLY constrained to assignedToId === authenticated user ID.
   *   User IDs submitted from query are NEVER trusted for regular employees.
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
        projectId,
        leadId,
        clientId,
        assignedToId,
        timeframe,
        search,
      } = req.query;

      const isAdmin = TaskController.isAdminUser(req.user.role);
      const where: any = {};

      // ── STRICT SERVER-SIDE ENFORCEMENT ──
      if (isAdmin) {
        // Super Admin can view all tasks or filter by any assigned employee
        if (assignedToId && assignedToId !== 'ALL') {
          where.assignedToId = String(assignedToId);
        }
      } else {
        // REGULAR EMPLOYEE: Enforce ownership at database query level
        // Even if employee tampers with assignedToId in query params, it is overridden!
        where.assignedToId = req.user.userId;
      }

      // Filter by Status
      if (status && status !== 'ALL') {
        where.status = status as TaskStatus;
      }

      // Filter by Priority
      if (priority && priority !== 'ALL') {
        where.priority = priority as Priority;
      }

      // Filter by Project
      if (projectId && projectId !== 'ALL') {
        where.projectId = String(projectId);
      }

      if (leadId) where.leadId = String(leadId);
      if (clientId) where.clientId = String(clientId);

      // Search keyword (Title, TaskId, Description)
      if (search) {
        const queryStr = String(search).trim();
        where.OR = [
          { title: { contains: queryStr, mode: 'insensitive' } },
          { taskId: { contains: queryStr, mode: 'insensitive' } },
          { description: { contains: queryStr, mode: 'insensitive' } },
        ];
      }

      // Timeframe Filters
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      if (timeframe === 'today') {
        where.dueDate = { gte: startOfToday, lte: endOfToday };
      } else if (timeframe === 'overdue') {
        where.dueDate = { lt: startOfToday };
        where.status = { not: TaskStatus.COMPLETED };
      } else if (timeframe === 'this_week') {
        const firstDayOfWeek = new Date(now.setDate(now.getDate() - now.getDay()));
        firstDayOfWeek.setHours(0, 0, 0, 0);
        const lastDayOfWeek = new Date(firstDayOfWeek);
        lastDayOfWeek.setDate(lastDayOfWeek.getDate() + 6);
        lastDayOfWeek.setHours(23, 59, 59, 999);
        where.dueDate = { gte: firstDayOfWeek, lte: lastDayOfWeek };
      } else if (timeframe === 'this_month') {
        const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        where.dueDate = { gte: firstDayOfMonth, lte: lastDayOfMonth };
      }

      const tasks = await prisma.task.findMany({
        where,
        include: {
          assignedTo: {
            select: { id: true, name: true, employeeId: true, email: true, role: true },
          },
          createdBy: {
            select: { id: true, name: true, employeeId: true, role: true },
          },
          project: {
            select: { id: true, projectId: true, title: true, status: true, priority: true },
          },
          client: {
            select: { id: true, clientId: true, companyName: true, contactPerson: true },
          },
          lead: {
            select: { id: true, leadId: true, companyName: true },
          },
          _count: {
            select: { activities: true },
          },
        },
        orderBy: [{ priority: 'desc' }, { dueDate: 'asc' }],
      });

      res.json({ success: true, count: tasks.length, data: tasks });
    } catch (error: any) {
      console.error('List tasks error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve tasks' });
    }
  }

  /**
   * 2. GET TASK BY ID with OWNERSHIP VERIFICATION
   * - Prevents ID tampering: If an employee accesses another employee's task ID,
   *   returns 403 Forbidden.
   */
  static async getTaskById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;

      const task = await prisma.task.findFirst({
        where: {
          OR: [{ id }, { taskId: id }],
        },
        include: {
          assignedTo: {
            select: { id: true, name: true, employeeId: true, email: true, role: true },
          },
          createdBy: {
            select: { id: true, name: true, employeeId: true, role: true },
          },
          project: {
            include: {
              client: { select: { id: true, clientId: true, companyName: true } },
            },
          },
          client: {
            select: { id: true, clientId: true, companyName: true, contactPerson: true, phone: true },
          },
          lead: {
            select: { id: true, leadId: true, companyName: true, contactPerson: true, phone: true },
          },
          activities: {
            include: {
              user: {
                select: { id: true, name: true, employeeId: true, role: true },
              },
            },
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);

      // ── STRICT SECURITY: Validate task ownership on every request ──
      if (!isAdmin && task.assignedToId !== req.user.userId) {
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
   * 3. CREATE NEW TASK
   * - Super Admin / Admin: Can create and assign tasks to ANY active employee.
   * - Employee: Cannot assign tasks to other employees.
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
        priority,
        status,
        startDate,
        dueDate,
        assignedToId,
        projectId,
        leadId,
        clientId,
        attachments,
      } = req.body;

      if (!title || !title.trim()) {
        res.status(400).json({ success: false, message: 'Task title is required' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);

      // Determine assignee based on role permissions
      let targetAssigneeId = req.user.userId;
      if (isAdmin) {
        if (assignedToId) {
          // Verify assignee exists
          const assignee = await prisma.user.findUnique({
            where: { id: assignedToId },
            select: { id: true, isActive: true },
          });
          if (!assignee || !assignee.isActive) {
            res.status(400).json({ success: false, message: 'Assigned employee is inactive or does not exist' });
            return;
          }
          targetAssigneeId = assignedToId;
        }
      } else {
        // Regular employees can only create tasks for themselves
        targetAssigneeId = req.user.userId;
      }

      const taskId = await generateEntityId('TASK');

      const task = await prisma.task.create({
        data: {
          taskId,
          title: title.trim(),
          description: description?.trim() || null,
          priority: priority ? (priority as Priority) : Priority.MEDIUM,
          status: status ? (status as TaskStatus) : TaskStatus.TODO,
          startDate: startDate ? new Date(startDate) : new Date(),
          dueDate: dueDate ? new Date(dueDate) : null,
          assignedToId: targetAssigneeId,
          createdById: req.user.userId,
          projectId: projectId || null,
          leadId: leadId || null,
          clientId: clientId || null,
          attachments: attachments || null,
          activities: {
            create: {
              userId: req.user.userId,
              type: 'CREATED',
              remarks: `Task created and assigned by ${req.user.name || 'System Admin'}`,
              newStatus: status ? (status as TaskStatus) : TaskStatus.TODO,
            },
          },
        },
        include: {
          assignedTo: { select: { id: true, name: true, employeeId: true } },
          project: { select: { id: true, projectId: true, title: true } },
        },
      });

      await logAudit(req, 'CREATE', 'TASK', task.id, null, {
        taskId,
        title,
        assignedToId: targetAssigneeId,
      });

      res.status(201).json({
        success: true,
        message: `Task ${taskId} created successfully`,
        data: task,
      });
    } catch (error: any) {
      console.error('Create task error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to create task' });
    }
  }

  /**
   * 4. UPDATE TASK with STRICT AUTHORIZATION
   * - Super Admin: Can edit, reassign, update priority, change deadline, etc.
   * - Employee: Can ONLY update status, add progress remarks / completion remarks
   *   on tasks assigned to them. Cannot reassign or delete.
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
      });

      if (!existingTask) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);

      // ── STRICT SECURITY: Validate ownership ──
      if (!isAdmin && existingTask.assignedToId !== req.user.userId) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permission to modify this task.',
        });
        return;
      }

      const {
        title,
        description,
        priority,
        status,
        startDate,
        dueDate,
        assignedToId,
        projectId,
        completionRemarks,
        reviewFeedback,
        attachments,
      } = req.body;

      const updateData: any = {};
      const newStatus = status ? (status as TaskStatus) : undefined;
      const statusChanged = newStatus && newStatus !== existingTask.status;

      if (isAdmin) {
        // Super Admin has full update capability
        if (title !== undefined) updateData.title = title.trim();
        if (description !== undefined) updateData.description = description;
        if (priority !== undefined) updateData.priority = priority as Priority;
        if (startDate !== undefined) updateData.startDate = startDate ? new Date(startDate) : null;
        if (dueDate !== undefined) updateData.dueDate = dueDate ? new Date(dueDate) : null;
        if (projectId !== undefined) updateData.projectId = projectId || null;
        if (reviewFeedback !== undefined) updateData.reviewFeedback = reviewFeedback;
        if (attachments !== undefined) updateData.attachments = attachments;

        // Reassignment allowed for admin
        if (assignedToId && assignedToId !== existingTask.assignedToId) {
          updateData.assignedToId = assignedToId;
        }
      } else {
        // REGULAR EMPLOYEE: Restrict update fields strictly
        // Employees CANNOT reassign, change title, change priority, or alter deadlines
        if (completionRemarks !== undefined) updateData.completionRemarks = completionRemarks;
        if (attachments !== undefined) updateData.attachments = attachments;
      }

      // Status updates
      if (newStatus) {
        updateData.status = newStatus;
        if (newStatus === TaskStatus.COMPLETED) {
          updateData.completedAt = new Date();
          if (completionRemarks) updateData.completionRemarks = completionRemarks;
        } else if (newStatus === TaskStatus.REVIEW) {
          updateData.submittedForReviewAt = new Date();
          if (completionRemarks) updateData.completionRemarks = completionRemarks;
        } else {
          updateData.completedAt = null;
        }
      }

      const updated = await prisma.task.update({
        where: { id },
        data: updateData,
        include: {
          assignedTo: { select: { id: true, name: true, employeeId: true } },
          project: { select: { id: true, projectId: true, title: true } },
        },
      });

      // Log Task Activity
      if (statusChanged || (assignedToId && assignedToId !== existingTask.assignedToId)) {
        let actType = 'STATUS_CHANGE';
        let actRemarks = `Status updated to ${newStatus}`;

        if (assignedToId && assignedToId !== existingTask.assignedToId) {
          actType = 'REASSIGNED';
          actRemarks = `Task reassigned to employee ${assignedToId}`;
        } else if (newStatus === TaskStatus.COMPLETED) {
          actType = 'COMPLETED';
          actRemarks = completionRemarks || 'Task marked as completed';
        } else if (newStatus === TaskStatus.REVIEW) {
          actType = 'REVIEW_SUBMITTED';
          actRemarks = completionRemarks || 'Task submitted for admin review';
        }

        await prisma.taskActivity.create({
          data: {
            taskId: id,
            userId: req.user.userId,
            type: actType,
            oldStatus: existingTask.status,
            newStatus: newStatus || existingTask.status,
            remarks: actRemarks,
          },
        });
      }

      await logAudit(req, 'UPDATE', 'TASK', id, existingTask, updated);

      res.json({
        success: true,
        message: 'Task updated successfully',
        data: updated,
      });
    } catch (error: any) {
      console.error('Update task error:', error);
      res.status(500).json({ success: false, message: 'Failed to update task' });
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

      const task = await prisma.task.findUnique({ where: { id } });
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);
      if (!isAdmin && task.assignedToId !== req.user.userId) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You can only submit work for tasks assigned to you.',
        });
        return;
      }

      const updated = await prisma.task.update({
        where: { id },
        data: {
          status: TaskStatus.REVIEW,
          submittedForReviewAt: new Date(),
          completionRemarks: remarks || null,
        },
      });

      await prisma.taskActivity.create({
        data: {
          taskId: id,
          userId: req.user.userId,
          type: 'REVIEW_SUBMITTED',
          oldStatus: task.status,
          newStatus: TaskStatus.REVIEW,
          remarks: remarks || 'Work submitted for admin review',
          attachment: attachment || null,
        },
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
      const { action, feedback } = req.body; // action: 'APPROVE' | 'REJECT'

      const task = await prisma.task.findUnique({ where: { id } });
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      const isApproved = action === 'APPROVE';
      const targetStatus = isApproved ? TaskStatus.COMPLETED : TaskStatus.IN_PROGRESS;

      const updated = await prisma.task.update({
        where: { id },
        data: {
          status: targetStatus,
          completedAt: isApproved ? new Date() : null,
          reviewFeedback: feedback || null,
        },
      });

      await prisma.taskActivity.create({
        data: {
          taskId: id,
          userId: req.user.userId,
          type: isApproved ? 'REVIEW_APPROVED' : 'REVIEW_REJECTED',
          oldStatus: task.status,
          newStatus: targetStatus,
          remarks: feedback || (isApproved ? 'Approved by Admin' : 'Changes requested by Admin'),
        },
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

      const task = await prisma.task.findUnique({ where: { id } });
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      const isAdmin = TaskController.isAdminUser(req.user.role);
      if (!isAdmin && task.assignedToId !== req.user.userId) {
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
   * 8. DELETE TASK (Super Admin / Admin Only)
   * - Employees cannot delete tasks. Returns 403 Forbidden.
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
   * 9. GET ACTIVE STAFF MEMBERS (For task assignment and employee dropdowns)
   */
  static async getStaff(req: AuthenticatedRequest, res: Response): Promise<void> {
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
   * 10. ROLE-BASED TASK ANALYTICS & DASHBOARD METRICS
   * - Super Admin: System-wide metrics, employee-wise distribution, overdue counts.
   * - Employee: Authenticated user's personal metrics, pending/in-progress/review counts.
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
        // ── SUPER ADMIN DASHBOARD ANALYTICS ──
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
            },
          }),
        ]);

        const employeePerformance = employees.map((emp) => {
          const total = emp.assignedTasks.length;
          const completed = emp.assignedTasks.filter((t) => t.status === TaskStatus.COMPLETED).length;
          const pending = emp.assignedTasks.filter((t) => t.status === TaskStatus.TODO).length;
          const inProgress = emp.assignedTasks.filter((t) => t.status === TaskStatus.IN_PROGRESS).length;
          const review = emp.assignedTasks.filter((t) => t.status === TaskStatus.REVIEW).length;
          const overdue = emp.assignedTasks.filter(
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
        // ── EMPLOYEE DASHBOARD ANALYTICS (Strictly My Tasks Only) ──
        const userId = req.user.userId;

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
          prisma.task.count({ where: { assignedToId: userId } }),
          prisma.task.count({ where: { assignedToId: userId, status: TaskStatus.COMPLETED } }),
          prisma.task.count({ where: { assignedToId: userId, status: TaskStatus.TODO } }),
          prisma.task.count({ where: { assignedToId: userId, status: TaskStatus.IN_PROGRESS } }),
          prisma.task.count({ where: { assignedToId: userId, status: TaskStatus.REVIEW } }),
          prisma.task.count({
            where: {
              assignedToId: userId,
              status: { not: TaskStatus.COMPLETED },
              dueDate: { lt: startOfToday },
            },
          }),
          prisma.project.count({
            where: {
              OR: [
                { managerId: userId },
                { members: { some: { userId } } },
                { tasks: { some: { assignedToId: userId } } },
              ],
              status: { in: ['PLANNING', 'IN_PROGRESS', 'TESTING'] },
            },
          }),
          prisma.task.findMany({
            where: {
              assignedToId: userId,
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
