import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { getRecordScopeFilter } from '../middleware/rbacMiddleware';
import { AuthService } from '../services/authService';
import { logAudit } from '../middleware/auditMiddleware';
import { ExcelService } from '../services/excelService';
import { ClientStatus, Role } from '@prisma/client';

export class ClientController {
  static async listClients(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { search, status, city, page = '1', limit = '20' } = req.query;

      const where: any = {};
      if (status) where.status = status as ClientStatus;
      if (city) where.city = { contains: String(city), mode: 'insensitive' };
      if (search) {
        const s = String(search).trim();
        where.OR = [
          { companyName: { contains: s, mode: 'insensitive' } },
          { contactPerson: { contains: s, mode: 'insensitive' } },
          { clientId: { contains: s, mode: 'insensitive' } },
          { email: { contains: s, mode: 'insensitive' } },
          { phone: { contains: s, mode: 'insensitive' } },
          { city: { contains: s, mode: 'insensitive' } },
        ];
      }

      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const take = Math.min(100, Math.max(1, parseInt(String(limit), 10) || 20));
      const skip = (pageNum - 1) * take;

      const [clients, total] = await Promise.all([
        prisma.client.findMany({
          where,
          include: {
            assignedTo: { select: { id: true, name: true, employeeId: true } },
            user: { select: { id: true, email: true, isActive: true } },
            _count: {
              select: {
                projects: true,
                invoices: true,
                proposals: true,
                quotations: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take,
        }),
        prisma.client.count({ where }),
      ]);

      res.json({
        success: true,
        data: clients,
        pagination: {
          total,
          page: pageNum,
          limit: take,
          totalPages: Math.ceil(total / take),
        },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve clients' });
    }
  }

  static async getClientById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const client = await prisma.client.findUnique({
        where: { id },
        include: {
          assignedTo: { select: { id: true, name: true, email: true, employeeId: true } },
          user: { select: { id: true, email: true, isActive: true } },
          projects: { include: { milestones: true, manager: { select: { id: true, name: true } } } },
          invoices: { include: { items: true, payments: true }, orderBy: { invoiceDate: 'desc' } },
          payments: { orderBy: { paymentDate: 'desc' } },
          proposals: { orderBy: { createdAt: 'desc' } },
          quotations: { include: { items: true }, orderBy: { createdAt: 'desc' } },
          followUps: { orderBy: { scheduledAt: 'desc' } },
          activities: { orderBy: { createdAt: 'desc' } },
          documents: { orderBy: { createdAt: 'desc' } },
          supportTickets: { orderBy: { createdAt: 'desc' } },
        },
      });

      if (!client) {
        res.status(404).json({ success: false, message: 'Client not found' });
        return;
      }

      res.json({ success: true, data: client });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve client details' });
    }
  }

  static async createClient(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        companyName,
        contactPerson,
        phone,
        whatsappNumber,
        email,
        website,
        billingAddress,
        city,
        state,
        country = 'India',
        postalCode,
        gstin,
        panNumber,
        notes,
        assignedToId,
      } = req.body;

      if (!companyName || !contactPerson || !phone || !email) {
        res.status(400).json({ success: false, message: 'Company name, contact person, phone and email are required' });
        return;
      }

      const clientId = await generateEntityId('CLIENT');

      const client = await prisma.client.create({
        data: {
          clientId,
          companyName,
          contactPerson,
          phone,
          whatsappNumber: whatsappNumber || phone,
          email: email.toLowerCase().trim(),
          website,
          billingAddress,
          city,
          state,
          country,
          postalCode,
          gstin,
          panNumber,
          notes,
          assignedToId: assignedToId || req.user!.userId,
          createdById: req.user!.userId,
        },
      });

      await logAudit(req, 'CREATE', 'CLIENT', client.id, null, { clientId, companyName, email });

      res.status(201).json({
        success: true,
        message: `Client created with ID ${clientId}`,
        data: client,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to create client' });
    }
  }

  static async updateClient(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const existing = await prisma.client.findUnique({ where: { id } });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Client not found' });
        return;
      }

      const updated = await prisma.client.update({
        where: { id },
        data: req.body,
      });

      await logAudit(req, 'UPDATE', 'CLIENT', id, existing, updated);

      res.json({ success: true, message: 'Client updated successfully', data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update client' });
    }
  }

  static async createPortalAccount(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { password } = req.body;

      const client = await prisma.client.findUnique({ where: { id }, include: { user: true } });
      if (!client) {
        res.status(404).json({ success: false, message: 'Client not found' });
        return;
      }

      if (client.userId && client.user) {
        res.status(400).json({ success: false, message: 'Portal account already exists for this client' });
        return;
      }

      const passwordHash = await AuthService.hashPassword(password || 'Client@123');

      // Create or link user
      const portalUser = await prisma.user.create({
        data: {
          email: client.email,
          name: `${client.companyName} (${client.contactPerson})`,
          role: Role.CLIENT,
          phone: client.phone,
          passwordHash,
          isActive: true,
          isEmailVerified: true,
        },
      });

      await prisma.client.update({
        where: { id: client.id },
        data: { userId: portalUser.id },
      });

      await logAudit(req, 'CREATE_PORTAL_ACCOUNT', 'CLIENT', client.id, null, { portalUserId: portalUser.id, email: client.email });

      res.json({
        success: true,
        message: 'Client Portal account successfully provisioned',
        data: {
          email: portalUser.email,
          role: portalUser.role,
        },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to create portal account' });
    }
  }

  static async deleteClient(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const existing = await prisma.client.findUnique({ where: { id } });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Client not found' });
        return;
      }

      if (req.user?.role === Role.EMPLOYEE) {
        res.status(403).json({ success: false, message: 'Access denied: Employees are not permitted to delete client accounts' });
        return;
      }

      await logAudit(req, 'DELETE', 'CLIENT', id, existing, null);

      // Clean up relations
      await prisma.invoiceItem.deleteMany({ where: { invoice: { clientId: id } } });
      await prisma.payment.deleteMany({ where: { clientId: id } });
      await prisma.invoice.deleteMany({ where: { clientId: id } });
      await prisma.projectMilestone.deleteMany({ where: { project: { clientId: id } } });
      await prisma.project.deleteMany({ where: { clientId: id } });
      await prisma.supportTicket.deleteMany({ where: { clientId: id } });
      await prisma.task.updateMany({ where: { clientId: id }, data: { clientId: null } });
      await prisma.proposal.updateMany({ where: { clientId: id }, data: { clientId: null } });
      await prisma.quotation.updateMany({ where: { clientId: id }, data: { clientId: null } });
      await prisma.document.updateMany({ where: { clientId: id }, data: { clientId: null } });
      await prisma.communicationLog.deleteMany({ where: { clientId: id } });

      if (existing.userId) {
        await prisma.client.update({ where: { id }, data: { userId: null } });
        await prisma.user.delete({ where: { id: existing.userId } }).catch(() => {});
      }

      await prisma.client.delete({ where: { id } });

      res.json({
        success: true,
        message: `Client ${existing.clientId} (${existing.companyName}) has been permanently deleted`,
      });
    } catch (error: any) {
      console.error('Delete client error:', error);
      res.status(500).json({ success: false, message: 'Failed to delete client' });
    }
  }

  static async exportClientsToExcel(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const clients = await prisma.client.findMany({ orderBy: { createdAt: 'desc' } });

      const columns = [
        { header: 'Client ID', key: 'clientId' },
        { header: 'Company Name', key: 'companyName' },
        { header: 'Contact Person', key: 'contactPerson' },
        { header: 'Phone', key: 'phone' },
        { header: 'Email', key: 'email' },
        { header: 'City', key: 'city' },
        { header: 'State', key: 'state' },
        { header: 'GSTIN', key: 'gstin' },
        { header: 'Status', key: 'status' },
        { header: 'Date Added', key: 'createdAt' },
      ];

      const format = (req.query.format as string || 'xlsx').toLowerCase();
      if (format === 'csv') {
        const formattedData = clients.map((item: any) => {
          const row: Record<string, any> = {};
          columns.forEach((col) => {
            row[col.header] = item[col.key] ?? '';
          });
          return row;
        });
        const xlsx = require('xlsx');
        const ws = xlsx.utils.json_to_sheet(formattedData);
        const csv = '\uFEFF' + xlsx.utils.sheet_to_csv(ws);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename=CodesSeven_Clients_${Date.now()}.csv`);
        res.send(csv);
        return;
      }

      const excelBuffer = ExcelService.exportToExcel('CodesSeven Clients', columns, clients);

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=CodesSeven_Clients_${Date.now()}.xlsx`);
      res.send(excelBuffer);
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to export clients' });
    }
  }
}
