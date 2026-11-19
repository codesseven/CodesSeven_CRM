import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { AuthService } from '../services/authService';
import { logAudit } from '../middleware/auditMiddleware';
import { Role } from '@prisma/client';

export class UserController {
  static async listEmployees(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { search, role, status } = req.query;

      const where: any = {
        role: { not: Role.CLIENT },
      };

      if (role) {
        where.role = role as Role;
      }

      if (status !== undefined) {
        where.isActive = status === 'true';
      }

      if (search) {
        where.OR = [
          { name: { contains: String(search), mode: 'insensitive' } },
          { email: { contains: String(search), mode: 'insensitive' } },
          { employeeId: { contains: String(search), mode: 'insensitive' } },
          { phone: { contains: String(search), mode: 'insensitive' } },
        ];
      }

      const users = await prisma.user.findMany({
        where,
        select: {
          id: true,
          employeeId: true,
          name: true,
          email: true,
          role: true,
          phone: true,
          isActive: true,
          createdAt: true,
          employeeProfile: true,
          _count: {
            select: {
              assignedLeads: true,
              assignedClients: true,
              managedProjects: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ success: true, data: users });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve employees' });
    }
  }

  static async createEmployee(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { name, email, role, phone, designation, department, password } = req.body;

      if (!name || !email || !role) {
        res.status(400).json({ success: false, message: 'Name, email and role are required' });
        return;
      }

      const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
      if (existing) {
        res.status(400).json({ success: false, message: 'A user with this email already exists' });
        return;
      }

      // Generate atomic Employee ID
      const employeeId = await generateEntityId('EMPLOYEE');
      const passwordToHash = password || 'CodesSeven@123';
      const passwordHash = await AuthService.hashPassword(passwordToHash);

      const user = await prisma.user.create({
        data: {
          employeeId,
          name,
          email: email.toLowerCase().trim(),
          role: role as Role,
          phone: phone || null,
          passwordHash,
          isActive: true,
          isEmailVerified: true,
          employeeProfile: {
            create: {
              designation: designation || 'Executive',
              department: department || 'Technology & Sales',
              joiningDate: new Date(),
            },
          },
        },
        include: { employeeProfile: true },
      });

      await logAudit(req, 'CREATE', 'EMPLOYEE', user.id, null, { employeeId, name, email, role });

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

  static async updateEmployee(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { name, phone, role, designation, department, isActive } = req.body;

      const existing = await prisma.user.findUnique({
        where: { id },
        include: { employeeProfile: true },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Employee not found' });
        return;
      }

      const updated = await prisma.user.update({
        where: { id },
        data: {
          name: name !== undefined ? name : existing.name,
          phone: phone !== undefined ? phone : existing.phone,
          role: role !== undefined ? (role as Role) : existing.role,
          isActive: isActive !== undefined ? isActive : existing.isActive,
          employeeProfile: {
            upsert: {
              create: {
                designation: designation || 'Executive',
                department: department || 'Technology',
              },
              update: {
                designation: designation !== undefined ? designation : existing.employeeProfile?.designation,
                department: department !== undefined ? department : existing.employeeProfile?.department,
              },
            },
          },
        },
        include: { employeeProfile: true },
      });

      await logAudit(req, 'UPDATE', 'EMPLOYEE', id, existing, updated);

      res.json({
        success: true,
        message: 'Employee updated successfully',
        data: updated,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update employee' });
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
