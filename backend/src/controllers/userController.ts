import fs from 'fs';
import path from 'path';
import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { AuthService } from '../services/authService';
import { logAudit } from '../middleware/auditMiddleware';
import { RbacService } from '../services/rbacService';
import {
  resolveEmployeePhotoPath,
  saveEmployeePhoto,
} from '../middleware/employeePhotoUploadMiddleware';
import { Role, TaskStatus, ProjectStatus, FollowUpStatus } from '@prisma/client';

export class UserController {
  private static isAdmin(role?: Role): boolean {
    return role === Role.SUPER_ADMIN || role === Role.ADMIN;
  }

  private static async findEmployeeTarget(idOrEmpCode: string) {
    const clean = String(idOrEmpCode || '').trim();
    if (!clean) return null;
    return prisma.user.findFirst({
      where: {
        role: { not: Role.CLIENT },
        OR: [
          { id: clean },
          { employeeId: { equals: clean, mode: 'insensitive' } },
        ],
      },
      include: {
        employeeProfile: {
          include: {
            reportingManager: {
              select: { id: true, employeeId: true, name: true, email: true, role: true },
            },
          },
        },
      },
    });
  }

  /**
   * 1. LIST EMPLOYEES WITH SEARCH & FILTERS (Admin / Super Admin / Sales Manager)
   */
  static async listEmployees(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const isAdmin = UserController.isAdmin(req.user.role);
      const { search, role, department, status } = req.query;

      const andConditions: any[] = [{ role: { not: Role.CLIENT } }];

      if (role && role !== 'ALL') {
        andConditions.push({ role: role as Role });
      }

      if (department && department !== 'ALL') {
        andConditions.push({
          employeeProfile: {
            is: { department: { equals: String(department).trim(), mode: 'insensitive' } },
          },
        });
      }

      if (status !== undefined && status !== 'ALL') {
        const s = String(status).toUpperCase();
        if (s === 'TRUE' || s === 'ACTIVE') {
          andConditions.push({ isActive: true, deletedAt: null });
        } else if (s === 'FALSE' || s === 'INACTIVE') {
          andConditions.push({
            OR: [
              { isActive: false },
              { deletedAt: { not: null } },
              { employeeProfile: { is: { employmentStatus: 'INACTIVE' } } },
            ],
          });
        } else {
          andConditions.push({
            employeeProfile: { is: { employmentStatus: s } },
          });
        }
      }

      if (search && String(search).trim()) {
        const q = String(search).trim();
        andConditions.push({
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
            { employeeId: { contains: q, mode: 'insensitive' } },
            { phone: { contains: q, mode: 'insensitive' } },
            {
              employeeProfile: {
                is: {
                  OR: [
                    { designation: { contains: q, mode: 'insensitive' } },
                    { department: { contains: q, mode: 'insensitive' } },
                  ],
                },
              },
            },
          ],
        });
      }

      const users = await prisma.user.findMany({
        where: { AND: andConditions },
        select: {
          id: true,
          employeeId: true,
          name: true,
          email: true,
          role: true,
          phone: true,
          avatarUrl: true,
          isActive: true,
          deletedAt: true,
          createdAt: true,
          employeeProfile: {
            select: {
              id: true,
              designation: true,
              department: true,
              joiningDate: true,
              employmentStatus: true,
              reportingManagerId: true,
              reportingManager: {
                select: { id: true, employeeId: true, name: true },
              },
              ...(isAdmin
                ? {
                    address: true,
                    emergencyContact: true,
                    notes: true,
                    personalEmail: true,
                    employmentType: true,
                    workLocation: true,
                    monthlySalary: true,
                    ctcAnnual: true,
                    internshipDuration: true,
                    internshipEndDate: true,
                    probationPeriod: true,
                    lastWorkingDate: true,
                    relievingDate: true,
                    bloodGroup: true,
                    authorizedSignatory: true,
                    signatoryDesignation: true,
                  }
                : {
                    employmentType: true,
                    workLocation: true,
                  }),
            },
          },
          _count: {
            select: {
              assignedLeads: true,
              assignedClients: true,
              managedProjects: true,
              assignedTasks: true,
              taskAssignments: true,
            },
          },
        },
        orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
      });

      const allProfiles = await prisma.employeeProfile.findMany({
        select: { department: true },
        distinct: ['department'],
      });
      const departments = allProfiles
        .map((p) => p.department)
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b));

      res.json({
        success: true,
        data: users,
        departments,
      });
    } catch (error: any) {
      console.error('List employees error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve employees' });
    }
  }

  /**
   * 2. GET COMPLETE EMPLOYEE PROFILE BY ID OR BUSINESS ID (e.g. CS-EMP-000009)
   * RBAC: Super Admin & Admin view all; Employee/Sales Manager/Accounts view own profile only.
   */
  static async getEmployeeProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const target = await UserController.findEmployeeTarget(id);

      if (!target) {
        res.status(404).json({ success: false, message: 'Employee profile not found' });
        return;
      }

      const [canViewDirectory, canEditEmployees, canManageEmployees, canDeleteEmployees] =
        await Promise.all([
          RbacService.hasEffectivePermission(req.user.userId, req.user.role, 'EMPLOYEES', 'view'),
          RbacService.hasEffectivePermission(req.user.userId, req.user.role, 'EMPLOYEES', 'edit'),
          RbacService.hasEffectivePermission(req.user.userId, req.user.role, 'EMPLOYEES', 'manage'),
          RbacService.hasEffectivePermission(req.user.userId, req.user.role, 'EMPLOYEES', 'delete'),
        ]);
      const isAdmin = canViewDirectory;
      const isSelf = target.id === req.user.userId;

      if (!canViewDirectory && !isSelf) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permission to view other employee profiles.',
        });
        return;
      }

      const targetId = target.id;
      const now = new Date();

      const [
        tasks,
        projects,
        followUps,
        crmActivities,
        taskActivities,
        leadActivities,
        auditLogs,
        counts,
      ] = await Promise.all([
        prisma.task.findMany({
          where: {
            OR: [
              { assignedToId: targetId },
              { assignments: { some: { userId: targetId } } },
            ],
          },
          include: {
            project: { select: { id: true, projectId: true, title: true } },
            client: { select: { id: true, clientId: true, companyName: true } },
            assignments: {
              where: { userId: targetId },
              select: { status: true, progressPercent: true, completedAt: true },
            },
          },
          orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
        }),
        prisma.project.findMany({
          where: {
            OR: [
              { managerId: targetId },
              { members: { some: { userId: targetId } } },
            ],
          },
          include: {
            client: { select: { id: true, clientId: true, companyName: true } },
            manager: { select: { id: true, name: true, employeeId: true } },
            members: {
              where: { userId: targetId },
              select: { role: true, responsibility: true },
            },
            _count: { select: { tasks: true, milestones: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.followUp.findMany({
          where: {
            OR: [{ assignedToId: targetId }, { createdById: targetId }],
          },
          include: {
            lead: { select: { id: true, leadId: true, companyName: true } },
            client: { select: { id: true, clientId: true, companyName: true } },
          },
          orderBy: { scheduledAt: 'desc' },
          take: 50,
        }),
        prisma.activity.findMany({
          where: { userId: targetId },
          include: {
            project: { select: { id: true, projectId: true, title: true } },
            client: { select: { id: true, companyName: true } },
            lead: { select: { id: true, companyName: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 40,
        }),
        prisma.taskActivity.findMany({
          where: { userId: targetId },
          include: {
            task: { select: { id: true, taskId: true, title: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 40,
        }),
        prisma.leadActivity.findMany({
          where: { userId: targetId },
          include: {
            lead: { select: { id: true, leadId: true, companyName: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 30,
        }),
        isAdmin
          ? prisma.auditLog.findMany({
              where: {
                OR: [{ userId: targetId }, { entity: 'EMPLOYEE', entityId: targetId }],
              },
              orderBy: { createdAt: 'desc' },
              take: 30,
            })
          : Promise.resolve([]),
        prisma.user.findUnique({
          where: { id: targetId },
          select: {
            _count: {
              select: {
                assignedLeads: true,
                assignedClients: true,
                managedProjects: true,
              },
            },
          },
        }),
      ]);

      const enrichedTasks = tasks.map((t) => {
        const myAssignment = t.assignments?.[0];
        const effectiveStatus = myAssignment?.status || t.status;
        const isCompleted = effectiveStatus === TaskStatus.COMPLETED;
        const isCancelled = effectiveStatus === TaskStatus.CANCELLED;
        const isOverdue = Boolean(
          t.dueDate && new Date(t.dueDate) < now && !isCompleted && !isCancelled
        );
        return {
          ...t,
          effectiveStatus,
          effectiveProgress: myAssignment?.progressPercent ?? t.progressPercent ?? 0,
          isOverdue,
        };
      });

      const totalAssignedTasks = enrichedTasks.length;
      const completedTasks = enrichedTasks.filter(
        (t) => t.effectiveStatus === TaskStatus.COMPLETED
      ).length;
      const pendingTasks = enrichedTasks.filter(
        (t) =>
          t.effectiveStatus !== TaskStatus.COMPLETED &&
          t.effectiveStatus !== TaskStatus.CANCELLED
      ).length;
      const overdueTasks = enrichedTasks.filter((t) => t.isOverdue).length;

      const enrichedProjects = projects.map((p) => {
        const isProjManager = p.managerId === targetId;
        const memberRole = p.members?.[0]?.role;
        const isOverdue = Boolean(
          p.targetEndDate &&
            new Date(p.targetEndDate) < now &&
            p.status !== ProjectStatus.COMPLETED &&
            p.status !== ProjectStatus.CANCELLED
        );
        return {
          id: p.id,
          projectId: p.projectId,
          title: p.title,
          status: p.status,
          priority: p.priority,
          progressPercent: p.progressPercent,
          startDate: p.startDate,
          targetEndDate: p.targetEndDate,
          client: p.client,
          manager: p.manager,
          employeeProjectRole: isProjManager
            ? memberRole
              ? `Project Manager / ${memberRole}`
              : 'Project Manager'
            : memberRole || 'Team Member',
          responsibility: p.members?.[0]?.responsibility || null,
          isOverdue,
          _count: p._count,
        };
      });

      const assignedProjects = enrichedProjects.length;
      const completedProjects = enrichedProjects.filter(
        (p) => p.status === ProjectStatus.COMPLETED
      ).length;

      const followUpsTotal = followUps.length;
      const followUpsCompleted = followUps.filter(
        (f) => f.status === FollowUpStatus.COMPLETED
      ).length;
      const followUpsPending = followUps.filter(
        (f) => f.status === FollowUpStatus.PENDING || f.status === FollowUpStatus.OVERDUE
      ).length;

      const timeline = [
        ...crmActivities.map((a) => ({
          id: `act-${a.id}`,
          source: 'CRM_ACTIVITY',
          type: a.type,
          summary: a.summary,
          details: a.details,
          entityLabel: a.project
            ? `${a.project.projectId} ${a.project.title}`
            : a.client?.companyName || a.lead?.companyName || null,
          createdAt: a.createdAt,
        })),
        ...taskActivities.map((ta) => ({
          id: `tact-${ta.id}`,
          source: 'TASK_ACTIVITY',
          type: ta.type,
          summary: ta.task ? `${ta.task.taskId}: ${ta.task.title}` : 'Task Activity',
          details: ta.remarks || (ta.newStatus ? `Status -> ${ta.newStatus}` : null),
          entityLabel: ta.task?.taskId || null,
          createdAt: ta.createdAt,
        })),
        ...leadActivities.map((la) => ({
          id: `lact-${la.id}`,
          source: 'LEAD_ACTIVITY',
          type: la.type,
          summary: la.lead ? `${la.lead.leadId}: ${la.lead.companyName}` : 'Lead Activity',
          details: la.remarks || (la.newValue ? `${la.field || 'Update'} -> ${la.newValue}` : null),
          entityLabel: la.lead?.leadId || null,
          createdAt: la.createdAt,
        })),
        ...auditLogs.map((al) => ({
          id: `audit-${al.id}`,
          source: 'AUDIT_LOG',
          type: `${al.action}_${al.entity}`,
          summary: `${al.action} on ${al.entity}`,
          details: al.entityId ? `Entity Ref: ${al.entityId}` : null,
          entityLabel: al.entity,
          createdAt: al.createdAt,
        })),
      ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      // Sanitize sensitive HR notes if viewer is non-admin
      const { passwordHash: _removed, ...safeUser } = target;
      const safeProfile = target.employeeProfile
        ? {
            ...target.employeeProfile,
            notes: isAdmin ? target.employeeProfile.notes : null,
          }
        : null;

      res.json({
        success: true,
        data: {
          employee: {
            ...safeUser,
            employeeProfile: safeProfile,
          },
          performance: {
            totalAssignedTasks,
            completedTasks,
            pendingTasks,
            overdueTasks,
            assignedProjects,
            completedProjects,
            activeProjects: enrichedProjects.filter(
              (p) =>
                p.status !== ProjectStatus.COMPLETED && p.status !== ProjectStatus.CANCELLED
            ).length,
            completionRate:
              totalAssignedTasks > 0
                ? Math.round((completedTasks / totalAssignedTasks) * 100)
                : 0,
            followUpsTotal,
            followUpsCompleted,
            followUpsPending,
            assignedLeadsCount: counts?._count.assignedLeads || 0,
            assignedClientsCount: counts?._count.assignedClients || 0,
          },
          tasks: enrichedTasks,
          projects: enrichedProjects,
          followUps,
          activityHistory: timeline.slice(0, 80),
          permissions: {
            isAdmin,
            isSuperAdmin: req.user.role === Role.SUPER_ADMIN,
            isSelf,
            canEdit:
              req.user.role === Role.SUPER_ADMIN ||
              (canEditEmployees && target.role !== Role.SUPER_ADMIN),
            canManageStatus:
              !isSelf &&
              (req.user.role === Role.SUPER_ADMIN ||
                (canManageEmployees && target.role !== Role.SUPER_ADMIN)),
            canResetPassword:
              req.user.role === Role.SUPER_ADMIN ||
              (canManageEmployees && target.role !== Role.SUPER_ADMIN),
            canDelete:
              !isSelf &&
              (req.user.role === Role.SUPER_ADMIN ||
                (canDeleteEmployees && target.role !== Role.SUPER_ADMIN)),
            canUploadPhoto: isSelf || (canEditEmployees && target.role !== Role.SUPER_ADMIN),
          },
        },
      });
    } catch (error: any) {
      console.error('Get employee profile error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve employee profile' });
    }
  }

  /**
   * 3. CREATE EMPLOYEE (Super Admin & Admin Only)
   */
  static async createEmployee(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const {
        name,
        email,
        role,
        phone,
        designation,
        department,
        joiningDate,
        reportingManagerId,
        employmentStatus = 'ACTIVE',
        address,
        emergencyContact,
        notes,
        password,
        personalEmail,
        employmentType = 'FULL_TIME',
        workLocation,
        monthlySalary,
        ctcAnnual,
        internshipDuration,
        internshipEndDate,
        probationPeriod,
        lastWorkingDate,
        relievingDate,
        bloodGroup,
        authorizedSignatory,
        signatoryDesignation,
      } = req.body;

      if (!name || !String(name).trim() || !email || !role) {
        res.status(400).json({ success: false, message: 'Name, email and role are required' });
        return;
      }

      if (role === Role.SUPER_ADMIN && req.user.role !== Role.SUPER_ADMIN) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin can create another Super Admin account.',
        });
        return;
      }

      if (role === Role.CLIENT) {
        res.status(400).json({
          success: false,
          message: 'Client portal accounts must be provisioned from Client Accounts.',
        });
        return;
      }

      const normalizedEmail = String(email).toLowerCase().trim();
      const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
      if (existing) {
        res.status(400).json({ success: false, message: 'A user with this email already exists' });
        return;
      }

      const employeeId = await generateEntityId('EMPLOYEE');
      const passwordToHash = password && String(password).length >= 6 ? String(password) : 'CodesSeven@123';
      const passwordHash = await AuthService.hashPassword(passwordToHash);
      const normStatus = String(employmentStatus || 'ACTIVE').toUpperCase();
      const activeFlag = normStatus !== 'INACTIVE' && normStatus !== 'TERMINATED';

      const user = await prisma.user.create({
        data: {
          employeeId,
          name: String(name).trim(),
          email: normalizedEmail,
          role: role as Role,
          phone: phone?.trim() || null,
          passwordHash,
          isActive: activeFlag,
          isEmailVerified: true,
          employeeProfile: {
            create: {
              designation: designation?.trim() || 'Executive',
              department: department?.trim() || 'Technology & Sales',
              joiningDate: joiningDate ? new Date(joiningDate) : new Date(),
              reportingManagerId: reportingManagerId || null,
              employmentStatus: normStatus,
              address: address?.trim() || null,
              emergencyContact: emergencyContact?.trim() || null,
              notes: notes?.trim() || null,
              personalEmail: personalEmail?.trim() || null,
              employmentType: String(employmentType || 'FULL_TIME').toUpperCase(),
              workLocation: workLocation?.trim() || 'Pune, Maharashtra',
              monthlySalary:
                monthlySalary !== undefined && monthlySalary !== '' && monthlySalary !== null
                  ? Number(monthlySalary)
                  : null,
              ctcAnnual:
                ctcAnnual !== undefined && ctcAnnual !== '' && ctcAnnual !== null
                  ? Number(ctcAnnual)
                  : null,
              internshipDuration: internshipDuration?.trim() || null,
              internshipEndDate: internshipEndDate ? new Date(internshipEndDate) : null,
              probationPeriod: probationPeriod?.trim() || '3 Months',
              lastWorkingDate: lastWorkingDate ? new Date(lastWorkingDate) : null,
              relievingDate: relievingDate ? new Date(relievingDate) : null,
              bloodGroup: bloodGroup?.trim() || null,
              authorizedSignatory: authorizedSignatory?.trim() || null,
              signatoryDesignation: signatoryDesignation?.trim() || null,
            },
          },
        },
        select: {
          id: true,
          employeeId: true,
          name: true,
          email: true,
          role: true,
          phone: true,
          avatarUrl: true,
          isActive: true,
          employeeProfile: {
            include: {
              reportingManager: { select: { id: true, employeeId: true, name: true } },
            },
          },
        },
      });

      await logAudit(req, 'CREATE', 'EMPLOYEE', user.id, null, {
        employeeId,
        name: user.name,
        email: user.email,
        role: user.role,
      });

      res.status(201).json({
        success: true,
        message: `Employee created with ID ${employeeId}`,
        data: user,
      });
    } catch (error: any) {
      console.error('Create employee error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to create employee' });
    }
  }

  /**
   * 4. UPDATE EMPLOYEE PROFILE & RBAC
   */
  static async updateEmployee(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const existing = await UserController.findEmployeeTarget(id);
      if (!existing) {
        res.status(404).json({ success: false, message: 'Employee not found' });
        return;
      }

      if (existing.role === Role.SUPER_ADMIN && req.user.role !== Role.SUPER_ADMIN) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin can modify a Super Admin account.',
        });
        return;
      }

      const {
        name,
        email,
        phone,
        role,
        designation,
        department,
        joiningDate,
        reportingManagerId,
        employmentStatus,
        address,
        emergencyContact,
        notes,
        isActive,
        personalEmail,
        employmentType,
        workLocation,
        monthlySalary,
        ctcAnnual,
        internshipDuration,
        internshipEndDate,
        probationPeriod,
        lastWorkingDate,
        relievingDate,
        bloodGroup,
        authorizedSignatory,
        signatoryDesignation,
      } = req.body;

      if (role !== undefined && role !== existing.role && existing.id === req.user.userId) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You cannot modify or elevate your own system role.',
        });
        return;
      }

      if (role === Role.SUPER_ADMIN && req.user.role !== Role.SUPER_ADMIN) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin can assign Super Admin privileges.',
        });
        return;
      }

      if (reportingManagerId && reportingManagerId === existing.id) {
        res.status(400).json({
          success: false,
          message: 'An employee cannot be set as their own reporting manager.',
        });
        return;
      }

      let normalizedEmail = existing.email;
      if (email !== undefined && String(email).toLowerCase().trim() !== existing.email) {
        normalizedEmail = String(email).toLowerCase().trim();
        const duplicate = await prisma.user.findUnique({ where: { email: normalizedEmail } });
        if (duplicate && duplicate.id !== existing.id) {
          res.status(400).json({ success: false, message: 'Email address is already in use by another user.' });
          return;
        }
      }

      let resolvedIsActive = isActive !== undefined ? Boolean(isActive) : existing.isActive;
      let resolvedEmploymentStatus =
        employmentStatus !== undefined
          ? String(employmentStatus).toUpperCase()
          : existing.employeeProfile?.employmentStatus || (resolvedIsActive ? 'ACTIVE' : 'INACTIVE');

      if (employmentStatus !== undefined && isActive === undefined) {
        resolvedIsActive =
          resolvedEmploymentStatus !== 'INACTIVE' && resolvedEmploymentStatus !== 'TERMINATED';
      } else if (isActive !== undefined && employmentStatus === undefined) {
        resolvedEmploymentStatus = resolvedIsActive ? 'ACTIVE' : 'INACTIVE';
      }

      const updated = await prisma.user.update({
        where: { id: existing.id },
        data: {
          name: name !== undefined ? String(name).trim() : existing.name,
          email: normalizedEmail,
          phone: phone !== undefined ? phone?.trim() || null : existing.phone,
          role: role !== undefined ? (role as Role) : existing.role,
          isActive: resolvedIsActive,
          deletedAt: resolvedIsActive ? null : existing.deletedAt,
          employeeProfile: {
            upsert: {
              create: {
                designation: designation?.trim() || 'Executive',
                department: department?.trim() || 'Technology & Sales',
                joiningDate: joiningDate ? new Date(joiningDate) : new Date(),
                reportingManagerId: reportingManagerId || null,
                employmentStatus: resolvedEmploymentStatus,
                address: address?.trim() || null,
                emergencyContact: emergencyContact?.trim() || null,
                notes: notes?.trim() || null,
                personalEmail: personalEmail?.trim() || null,
                employmentType: employmentType ? String(employmentType).toUpperCase() : 'FULL_TIME',
                workLocation: workLocation?.trim() || 'Pune, Maharashtra',
                monthlySalary:
                  monthlySalary !== undefined && monthlySalary !== '' && monthlySalary !== null
                    ? Number(monthlySalary)
                    : null,
                ctcAnnual:
                  ctcAnnual !== undefined && ctcAnnual !== '' && ctcAnnual !== null
                    ? Number(ctcAnnual)
                    : null,
                internshipDuration: internshipDuration?.trim() || null,
                internshipEndDate: internshipEndDate ? new Date(internshipEndDate) : null,
                probationPeriod: probationPeriod?.trim() || '3 Months',
                lastWorkingDate: lastWorkingDate ? new Date(lastWorkingDate) : null,
                relievingDate: relievingDate ? new Date(relievingDate) : null,
                bloodGroup: bloodGroup?.trim() || null,
                authorizedSignatory: authorizedSignatory?.trim() || null,
                signatoryDesignation: signatoryDesignation?.trim() || null,
              },
              update: {
                designation:
                  designation !== undefined
                    ? designation?.trim() || 'Executive'
                    : existing.employeeProfile?.designation,
                department:
                  department !== undefined
                    ? department?.trim() || 'Technology & Sales'
                    : existing.employeeProfile?.department,
                joiningDate:
                  joiningDate !== undefined
                    ? joiningDate
                      ? new Date(joiningDate)
                      : null
                    : existing.employeeProfile?.joiningDate,
                reportingManagerId:
                  reportingManagerId !== undefined
                    ? reportingManagerId || null
                    : existing.employeeProfile?.reportingManagerId,
                employmentStatus: resolvedEmploymentStatus,
                address:
                  address !== undefined ? address?.trim() || null : existing.employeeProfile?.address,
                emergencyContact:
                  emergencyContact !== undefined
                    ? emergencyContact?.trim() || null
                    : existing.employeeProfile?.emergencyContact,
                notes: notes !== undefined ? notes?.trim() || null : existing.employeeProfile?.notes,
                personalEmail:
                  personalEmail !== undefined
                    ? personalEmail?.trim() || null
                    : existing.employeeProfile?.personalEmail,
                employmentType:
                  employmentType !== undefined
                    ? String(employmentType || 'FULL_TIME').toUpperCase()
                    : existing.employeeProfile?.employmentType,
                workLocation:
                  workLocation !== undefined
                    ? workLocation?.trim() || null
                    : existing.employeeProfile?.workLocation,
                monthlySalary:
                  monthlySalary !== undefined
                    ? monthlySalary !== '' && monthlySalary !== null
                      ? Number(monthlySalary)
                      : null
                    : existing.employeeProfile?.monthlySalary,
                ctcAnnual:
                  ctcAnnual !== undefined
                    ? ctcAnnual !== '' && ctcAnnual !== null
                      ? Number(ctcAnnual)
                      : null
                    : existing.employeeProfile?.ctcAnnual,
                internshipDuration:
                  internshipDuration !== undefined
                    ? internshipDuration?.trim() || null
                    : existing.employeeProfile?.internshipDuration,
                internshipEndDate:
                  internshipEndDate !== undefined
                    ? internshipEndDate
                      ? new Date(internshipEndDate)
                      : null
                    : existing.employeeProfile?.internshipEndDate,
                probationPeriod:
                  probationPeriod !== undefined
                    ? probationPeriod?.trim() || null
                    : existing.employeeProfile?.probationPeriod,
                lastWorkingDate:
                  lastWorkingDate !== undefined
                    ? lastWorkingDate
                      ? new Date(lastWorkingDate)
                      : null
                    : existing.employeeProfile?.lastWorkingDate,
                relievingDate:
                  relievingDate !== undefined
                    ? relievingDate
                      ? new Date(relievingDate)
                      : null
                    : existing.employeeProfile?.relievingDate,
                bloodGroup:
                  bloodGroup !== undefined
                    ? bloodGroup?.trim() || null
                    : existing.employeeProfile?.bloodGroup,
                authorizedSignatory:
                  authorizedSignatory !== undefined
                    ? authorizedSignatory?.trim() || null
                    : existing.employeeProfile?.authorizedSignatory,
                signatoryDesignation:
                  signatoryDesignation !== undefined
                    ? signatoryDesignation?.trim() || null
                    : existing.employeeProfile?.signatoryDesignation,
              },
            },
          },
        },
        select: {
          id: true,
          employeeId: true,
          name: true,
          email: true,
          role: true,
          phone: true,
          avatarUrl: true,
          isActive: true,
          deletedAt: true,
          employeeProfile: {
            include: {
              reportingManager: { select: { id: true, employeeId: true, name: true } },
            },
          },
        },
      });

      await logAudit(req, 'UPDATE', 'EMPLOYEE', existing.id, existing, updated);

      res.json({
        success: true,
        message: 'Employee updated successfully',
        data: updated,
      });
    } catch (error: any) {
      console.error('Update employee error:', error);
      res.status(500).json({ success: false, message: 'Failed to update employee' });
    }
  }

  /**
   * 5. ACTIVATE / DEACTIVATE EMPLOYEE
   */
  static async toggleEmployeeStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const target = await UserController.findEmployeeTarget(id);
      if (!target) {
        res.status(404).json({ success: false, message: 'Employee not found' });
        return;
      }

      if (target.id === req.user.userId) {
        res.status(400).json({ success: false, message: 'You cannot deactivate your own account.' });
        return;
      }

      if (target.role === Role.SUPER_ADMIN && req.user.role !== Role.SUPER_ADMIN) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin can change a Super Admin account status.',
        });
        return;
      }

      const nextActive =
        req.body.isActive !== undefined ? Boolean(req.body.isActive) : !target.isActive;
      const nextStatus = nextActive ? 'ACTIVE' : 'INACTIVE';

      const updated = await prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id: target.id },
          data: {
            isActive: nextActive,
            deletedAt: nextActive ? null : target.deletedAt,
            employeeProfile: {
              upsert: {
                create: {
                  designation: 'Staff',
                  department: 'Operations',
                  employmentStatus: nextStatus,
                },
                update: {
                  employmentStatus: nextStatus,
                },
              },
            },
          },
          select: {
            id: true,
            employeeId: true,
            name: true,
            isActive: true,
            employeeProfile: true,
          },
        });

        if (!nextActive) {
          await tx.refreshToken.updateMany({
            where: { userId: target.id, revoked: false },
            data: { revoked: true },
          });
        }

        return user;
      });

      await logAudit(
        req,
        nextActive ? 'ACTIVATE' : 'DEACTIVATE',
        'EMPLOYEE',
        target.id,
        { isActive: target.isActive },
        { isActive: nextActive }
      );

      res.json({
        success: true,
        message: `Employee ${target.employeeId || target.name} has been ${
          nextActive ? 'activated' : 'deactivated'
        }.`,
        data: updated,
      });
    } catch (error: any) {
      console.error('Toggle employee status error:', error);
      res.status(500).json({ success: false, message: 'Failed to update employee status' });
    }
  }

  /**
   * 6. RESET EMPLOYEE PASSWORD (Super Admin & Permitted Admin)
   */
  static async resetEmployeePassword(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const { newPassword } = req.body;

      if (!newPassword || String(newPassword).length < 8) {
        res.status(400).json({
          success: false,
          message: 'New password must be at least 8 characters long.',
        });
        return;
      }

      const target = await UserController.findEmployeeTarget(id);
      if (!target) {
        res.status(404).json({ success: false, message: 'Employee not found' });
        return;
      }

      if (target.role === Role.SUPER_ADMIN && req.user.role !== Role.SUPER_ADMIN) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin can reset another Super Admin password.',
        });
        return;
      }

      const passwordHash = await AuthService.hashPassword(String(newPassword));
      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: target.id },
          data: { passwordHash },
        });
        await tx.refreshToken.updateMany({
          where: { userId: target.id, revoked: false },
          data: { revoked: true },
        });
      });

      await logAudit(req, 'RESET_PASSWORD', 'EMPLOYEE', target.id, null, {
        employeeId: target.employeeId,
        email: target.email,
      });

      res.json({
        success: true,
        message: `Password reset successfully for ${target.name} (${target.employeeId || target.email}). Active sessions revoked.`,
      });
    } catch (error: any) {
      console.error('Reset employee password error:', error);
      res.status(500).json({ success: false, message: 'Failed to reset employee password' });
    }
  }

  /**
   * 7. DELETE / SAFE SOFT-DELETE EMPLOYEE
   * Never permanently deletes an employee with financial, project, task, or CRM records.
   */
  static async deleteEmployee(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const target = await UserController.findEmployeeTarget(id);
      if (!target) {
        res.status(404).json({ success: false, message: 'Employee not found' });
        return;
      }

      if (target.id === req.user.userId) {
        res.status(400).json({ success: false, message: 'You cannot delete your own account.' });
        return;
      }

      if (target.role === Role.SUPER_ADMIN && req.user.role !== Role.SUPER_ADMIN) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin can remove a Super Admin account.',
        });
        return;
      }

      const relationCounts = await prisma.user.findUniqueOrThrow({
        where: { id: target.id },
        select: {
          _count: {
            select: {
              createdInvoices: true,
              recordedPayments: true,
              confirmedPayments: true,
              reconciledPayments: true,
              createdAdjustments: true,
              recordedExpenses: true,
              managedProjects: true,
              projectMembers: true,
              assignedTasks: true,
              createdTasks: true,
              taskAssignments: true,
              assignedLeads: true,
              createdLeads: true,
              assignedClients: true,
              assignedFollowUps: true,
              createdFollowUps: true,
              createdProposals: true,
              assignedProposals: true,
              createdQuotations: true,
              assignedQuotations: true,
              activities: true,
              auditLogs: true,
            },
          },
        },
      });

      const totalLinked = Object.values(relationCounts._count).reduce(
        (sum, val) => sum + Number(val || 0),
        0
      );

      if (totalLinked > 0) {
        // Safe deactivation / soft deletion
        const softDeletedUser = await prisma.$transaction(async (tx) => {
          const updated = await tx.user.update({
            where: { id: target.id },
            data: {
              isActive: false,
              deletedAt: new Date(),
              employeeProfile: {
                upsert: {
                  create: {
                    designation: 'Staff',
                    department: 'Operations',
                    employmentStatus: 'INACTIVE',
                  },
                  update: {
                    employmentStatus: 'INACTIVE',
                  },
                },
              },
            },
            select: {
              id: true,
              employeeId: true,
              name: true,
              isActive: true,
              deletedAt: true,
            },
          });

          await tx.refreshToken.updateMany({
            where: { userId: target.id, revoked: false },
            data: { revoked: true },
          });

          return updated;
        });

        await logAudit(req, 'SOFT_DELETE', 'EMPLOYEE', target.id, { isActive: target.isActive }, {
          isActive: false,
          linkedRecordsCount: totalLinked,
        });

        res.json({
          success: true,
          softDeleted: true,
          message: `Employee ${target.employeeId || target.name} has ${totalLinked} linked financial/project/task/CRM record(s) and was safely deactivated instead of permanently deleted.`,
          data: softDeletedUser,
        });
        return;
      }

      // No linked records -> safe permanent delete
      await prisma.user.delete({ where: { id: target.id } });
      await logAudit(req, 'DELETE', 'EMPLOYEE', target.id, { employeeId: target.employeeId, name: target.name }, null);

      res.json({
        success: true,
        softDeleted: false,
        message: `Employee ${target.employeeId || target.name} permanently deleted.`,
      });
    } catch (error: any) {
      console.error('Delete employee error:', error);
      res.status(500).json({ success: false, message: 'Failed to delete employee' });
    }
  }

  /**
   * 8. UPLOAD & SERVE EMPLOYEE PROFILE PHOTO (Private Storage)
   */
  static async uploadEmployeePhoto(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const target = await UserController.findEmployeeTarget(id);
      if (!target) {
        res.status(404).json({ success: false, message: 'Employee not found' });
        return;
      }

      const canEditDirectory = await RbacService.hasEffectivePermission(
        req.user.userId,
        req.user.role,
        'EMPLOYEES',
        'edit'
      );
      const isSelf = target.id === req.user.userId;
      if (!canEditDirectory && !isSelf) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You can only update your own profile photo.',
        });
        return;
      }
      if (target.role === Role.SUPER_ADMIN && req.user.role !== Role.SUPER_ADMIN && !isSelf) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin can update a Super Admin profile photo.',
        });
        return;
      }

      if (!req.file) {
        res.status(400).json({ success: false, message: 'Please upload a valid image file (JPG, PNG, WEBP).' });
        return;
      }

      const saved = await saveEmployeePhoto(target.id, req.file);
      const oldAvatar = target.avatarUrl;
      await prisma.user.update({
        where: { id: target.id },
        data: { avatarUrl: saved.storagePath },
      });

      if (oldAvatar && !oldAvatar.startsWith('http') && !oldAvatar.startsWith('/')) {
        const oldAbs = resolveEmployeePhotoPath(oldAvatar);
        if (oldAbs && fs.existsSync(oldAbs)) {
          await fs.promises.unlink(oldAbs).catch(() => {});
        }
      }

      await logAudit(req, 'UPDATE_PHOTO', 'EMPLOYEE', target.id, null, { photo: saved.originalName });

      res.json({
        success: true,
        message: 'Employee profile photo updated',
        data: { avatarUrl: saved.storagePath },
      });
    } catch (error: any) {
      console.error('Upload employee photo error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to upload profile photo' });
    }
  }

  static async getEmployeePhoto(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const { id } = req.params;
      const target = await UserController.findEmployeeTarget(id);
      if (!target || !target.avatarUrl) {
        res.status(404).json({ success: false, message: 'Profile photo not found' });
        return;
      }

      const canViewDirectory = await RbacService.hasEffectivePermission(
        req.user.userId,
        req.user.role,
        'EMPLOYEES',
        'view'
      );
      if (!canViewDirectory && target.id !== req.user.userId) {
        res.status(403).json({ success: false, message: 'Forbidden' });
        return;
      }

      const absPath = resolveEmployeePhotoPath(target.avatarUrl);
      if (!absPath || !fs.existsSync(absPath)) {
        res.status(404).json({ success: false, message: 'Profile photo missing on disk' });
        return;
      }

      const ext = path.extname(absPath).toLowerCase();
      const mimeMap: Record<string, string> = {
        '.png': 'image/png',
        '.webp': 'image/webp',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
      };
      res.setHeader('Content-Type', mimeMap[ext] || 'image/jpeg');
      res.setHeader('Cache-Control', 'no-store');
      fs.createReadStream(absPath).pipe(res);
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to stream profile photo' });
    }
  }

  static async getRoles(req: AuthenticatedRequest, res: Response): Promise<void> {
    res.json({
      success: true,
      data: [
        { role: 'SUPER_ADMIN', label: 'Super Admin', description: 'Full company-wide access and system administration' },
        { role: 'ADMIN', label: 'Admin', description: 'Manage employees, leads, clients, proposals, quotes and reports' },
        { role: 'SALES_MANAGER', label: 'Sales Manager', description: 'Manage permitted team records and performance' },
        { role: 'EMPLOYEE', label: 'Employee', description: 'Access only assigned or authorized records' },
        { role: 'ACCOUNTS', label: 'Accounts / Finance', description: 'Manage invoices, payments and financial reports' },
        { role: 'CLIENT', label: 'Client', description: 'Access only their own documents and project portal' },
      ],
    });
  }
}
