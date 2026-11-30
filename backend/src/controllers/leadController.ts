import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { getRecordScopeFilter } from '../middleware/rbacMiddleware';
import { logAudit } from '../middleware/auditMiddleware';
import { ExcelService } from '../services/excelService';
import { LeadStatus, Priority, Role } from '@prisma/client';

export class LeadController {
  static async listLeads(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        search,
        industry,
        city,
        state,
        assignedToId,
        leadSource,
        serviceRequirement,
        status,
        priority,
        minBudget,
        maxBudget,
        startDate,
        endDate,
        page = '1',
        limit = '20',
        sortBy = 'createdAt',
        sortOrder = 'desc',
      } = req.query;

      const scopeFilter = getRecordScopeFilter(req);

      const where: any = {
        ...scopeFilter,
      };

      // Advanced Filters
      if (industry) {
        where.industryName = { equals: String(industry), mode: 'insensitive' };
      }

      if (city) {
        where.city = { contains: String(city), mode: 'insensitive' };
      }

      if (state) {
        where.state = { contains: String(state), mode: 'insensitive' };
      }

      if (assignedToId) {
        where.assignedToId = String(assignedToId);
      }

      if (leadSource) {
        where.leadSource = { equals: String(leadSource), mode: 'insensitive' };
      }

      if (serviceRequirement) {
        where.serviceRequirement = { contains: String(serviceRequirement), mode: 'insensitive' };
      }

      if (status) {
        where.status = status as LeadStatus;
      }

      if (priority) {
        where.priority = priority as Priority;
      }

      if (minBudget || maxBudget) {
        where.budget = {};
        if (minBudget) where.budget.gte = Number(minBudget);
        if (maxBudget) where.budget.lte = Number(maxBudget);
      }

      if (startDate || endDate) {
        where.createdAt = {};
        if (startDate) where.createdAt.gte = new Date(String(startDate));
        if (endDate) where.createdAt.lte = new Date(String(endDate));
      }

      if (search) {
        const s = String(search).trim();
        where.OR = [
          { companyName: { contains: s, mode: 'insensitive' } },
          { contactPerson: { contains: s, mode: 'insensitive' } },
          { leadId: { contains: s, mode: 'insensitive' } },
          { phone: { contains: s, mode: 'insensitive' } },
          { email: { contains: s, mode: 'insensitive' } },
          { city: { contains: s, mode: 'insensitive' } },
          { industryName: { contains: s, mode: 'insensitive' } },
        ];
      }

      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const take = Math.min(100, Math.max(1, parseInt(String(limit), 10) || 20));
      const skip = (pageNum - 1) * take;

      const [leads, totalCount] = await Promise.all([
        prisma.lead.findMany({
          where,
          include: {
            assignedTo: { select: { id: true, name: true, employeeId: true, email: true } },
            createdBy: { select: { id: true, name: true } },
            _count: {
              select: {
                followUps: true,
                proposals: true,
                quotations: true,
              },
            },
          },
          orderBy: { [String(sortBy)]: sortOrder === 'asc' ? 'asc' : 'desc' },
          skip,
          take,
        }),
        prisma.lead.count({ where }),
      ]);

      res.json({
        success: true,
        data: leads,
        pagination: {
          total: totalCount,
          page: pageNum,
          limit: take,
          totalPages: Math.ceil(totalCount / take),
        },
      });
    } catch (error: any) {
      console.error('List leads error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve leads' });
    }
  }

  static async getLeadById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const lead = await prisma.lead.findUnique({
        where: { id },
        include: {
          assignedTo: { select: { id: true, name: true, employeeId: true, email: true } },
          createdBy: { select: { id: true, name: true } },
          followUps: { orderBy: { scheduledAt: 'desc' } },
          tasks: { orderBy: { dueDate: 'asc' } },
          activities: { orderBy: { createdAt: 'desc' } },
          proposals: { orderBy: { createdAt: 'desc' } },
          quotations: { orderBy: { createdAt: 'desc' } },
          documents: { orderBy: { createdAt: 'desc' } },
        },
      });

      if (!lead) {
        res.status(404).json({ success: false, message: 'Lead not found' });
        return;
      }

      // Check RBAC permissions for employee
      if (req.user?.role === Role.EMPLOYEE && lead.assignedToId !== req.user.userId && lead.createdById !== req.user.userId) {
        res.status(403).json({ success: false, message: 'Access denied: You are not authorized to view this lead' });
        return;
      }

      res.json({ success: true, data: lead });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve lead details' });
    }
  }

  static async createLead(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        companyName,
        contactPerson,
        phone,
        whatsappNumber,
        email,
        website,
        address,
        city,
        state,
        industryName,
        serviceRequirement,
        leadSource,
        sourceUrl,
        budget,
        priority,
        status,
        assignedToId,
        nextFollowUpDate,
        notes,
      } = req.body;

      if (!companyName || !contactPerson || !phone) {
        res.status(400).json({ success: false, message: 'Company name, contact person and phone are required' });
        return;
      }

      // Generate atomic immutable Lead ID
      const leadId = await generateEntityId('LEAD');

      const lead = await prisma.lead.create({
        data: {
          leadId,
          companyName,
          contactPerson,
          phone,
          whatsappNumber: whatsappNumber || phone,
          email: email || null,
          website: website || null,
          address: address || null,
          city: city || null,
          state: state || null,
          industryName: industryName || null,
          serviceRequirement: serviceRequirement || null,
          leadSource: leadSource || 'Website',
          sourceUrl: sourceUrl || null,
          budget: budget ? Number(budget) : 0,
          priority: priority ? (priority as Priority) : Priority.MEDIUM,
          status: status ? (status as LeadStatus) : LeadStatus.NEW,
          assignedToId: assignedToId || req.user?.userId || null,
          createdById: req.user!.userId,
          nextFollowUpDate: nextFollowUpDate ? new Date(nextFollowUpDate) : null,
          notes: notes || null,
        },
      });

      // If next follow-up date was supplied, automatically create a FollowUp record!
      if (nextFollowUpDate) {
        const followupId = await generateEntityId('FOLLOWUP');
        await prisma.followUp.create({
          data: {
            followupId,
            leadId: lead.id,
            type: 'CALL',
            scheduledAt: new Date(nextFollowUpDate),
            assignedToId: lead.assignedToId || req.user!.userId,
            createdById: req.user!.userId,
            remarks: 'Initial follow-up scheduled on lead creation',
          },
        });
      }

      await logAudit(req, 'CREATE', 'LEAD', lead.id, null, { leadId, companyName, phone, industryName });

      res.status(201).json({
        success: true,
        message: `Lead created with ID ${leadId}`,
        data: lead,
      });
    } catch (error: any) {
      console.error('Create lead error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to create lead' });
    }
  }

  static async updateLead(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const existing = await prisma.lead.findUnique({ where: { id } });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Lead not found' });
        return;
      }

      // Check RBAC permissions for employee
      if (req.user?.role === Role.EMPLOYEE && existing.assignedToId !== req.user.userId && existing.createdById !== req.user.userId) {
        res.status(403).json({ success: false, message: 'Access denied: You are not authorized to edit this lead' });
        return;
      }

      const {
        companyName,
        contactPerson,
        phone,
        whatsappNumber,
        email,
        website,
        address,
        city,
        state,
        industryName,
        serviceRequirement,
        leadSource,
        sourceUrl,
        budget,
        priority,
        status,
        assignedToId,
        nextFollowUpDate,
        notes,
      } = req.body;

      const updated = await prisma.lead.update({
        where: { id },
        data: {
          companyName: companyName !== undefined ? companyName : existing.companyName,
          contactPerson: contactPerson !== undefined ? contactPerson : existing.contactPerson,
          phone: phone !== undefined ? phone : existing.phone,
          whatsappNumber: whatsappNumber !== undefined ? whatsappNumber : existing.whatsappNumber,
          email: email !== undefined ? email : existing.email,
          website: website !== undefined ? website : existing.website,
          address: address !== undefined ? address : existing.address,
          city: city !== undefined ? city : existing.city,
          state: state !== undefined ? state : existing.state,
          industryName: industryName !== undefined ? industryName : existing.industryName,
          serviceRequirement: serviceRequirement !== undefined ? serviceRequirement : existing.serviceRequirement,
          leadSource: leadSource !== undefined ? leadSource : existing.leadSource,
          sourceUrl: sourceUrl !== undefined ? sourceUrl : existing.sourceUrl,
          budget: budget !== undefined ? Number(budget) : existing.budget,
          priority: priority !== undefined ? (priority as Priority) : existing.priority,
          status: status !== undefined ? (status as LeadStatus) : existing.status,
          assignedToId: assignedToId !== undefined ? assignedToId : existing.assignedToId,
          nextFollowUpDate: nextFollowUpDate !== undefined ? (nextFollowUpDate ? new Date(nextFollowUpDate) : null) : existing.nextFollowUpDate,
          notes: notes !== undefined ? notes : existing.notes,
        },
      });

      await logAudit(req, 'UPDATE', 'LEAD', id, existing, updated);

      res.json({
        success: true,
        message: 'Lead updated successfully',
        data: updated,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update lead' });
    }
  }

  static async convertLeadToClient(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { billingAddress, gstin, panNumber } = req.body;

      const lead = await prisma.lead.findUnique({ where: { id } });
      if (!lead) {
        res.status(404).json({ success: false, message: 'Lead not found' });
        return;
      }

      if (lead.isConverted && lead.convertedClientId) {
        res.status(400).json({ success: false, message: 'This lead has already been converted into a client' });
        return;
      }

      // Check if client with this company name or email already exists to prevent duplicate client records
      const existingClient = await prisma.client.findFirst({
        where: {
          OR: [
            { companyName: { equals: lead.companyName, mode: 'insensitive' as const } },
            ...(lead.email ? [{ email: { equals: lead.email, mode: 'insensitive' as const } }] : []),
          ],
        },
      });

      let client;
      if (existingClient) {
        client = existingClient;
      } else {
        const clientId = await generateEntityId('CLIENT');
        client = await prisma.client.create({
          data: {
            clientId,
            companyName: lead.companyName,
            contactPerson: lead.contactPerson,
            phone: lead.phone,
            whatsappNumber: lead.whatsappNumber,
            email: lead.email || `${lead.companyName.toLowerCase().replace(/[^a-z0-9]/g, '')}@example.com`,
            website: lead.website,
            billingAddress: billingAddress || lead.address,
            city: lead.city,
            state: lead.state,
            gstin: gstin || null,
            panNumber: panNumber || null,
            assignedToId: lead.assignedToId,
            createdById: req.user!.userId,
            originalLeadId: lead.id,
          },
        });
      }

      // Mark lead as WON and converted
      const updatedLead = await prisma.lead.update({
        where: { id: lead.id },
        data: {
          status: LeadStatus.WON,
          isConverted: true,
          convertedClientId: client.id,
          convertedAt: new Date(),
        },
      });

      // Link any existing proposals or followups to the client as well
      await prisma.proposal.updateMany({
        where: { leadId: lead.id },
        data: { clientId: client.id },
      });
      await prisma.quotation.updateMany({
        where: { leadId: lead.id },
        data: { clientId: client.id },
      });

      await logAudit(req, 'CONVERT_LEAD', 'LEAD', lead.id, lead, { clientId: client.id, status: 'WON' });

      res.json({
        success: true,
        message: `Lead successfully converted to Client ${client.clientId}`,
        data: { lead: updatedLead, client },
      });
    } catch (error: any) {
      console.error('Convert lead error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to convert lead' });
    }
  }

  static async deleteLead(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const existing = await prisma.lead.findUnique({ where: { id } });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Lead not found' });
        return;
      }

      // Only SUPER_ADMIN or ADMIN can delete leads; employees cannot delete
      if (req.user?.role === Role.EMPLOYEE) {
        res.status(403).json({ success: false, message: 'Access denied: Employees are not permitted to delete leads' });
        return;
      }

      // Log audit before deletion (record original values)
      await logAudit(req, 'DELETE', 'LEAD', id, existing, null);

      // Nullify non-cascade foreign keys before deleting the lead
      await prisma.task.updateMany({ where: { leadId: id }, data: { leadId: null } });
      await prisma.proposal.updateMany({ where: { leadId: id }, data: { leadId: null } });
      await prisma.quotation.updateMany({ where: { leadId: id }, data: { leadId: null } });
      await prisma.document.updateMany({ where: { leadId: id }, data: { leadId: null } });

      // FollowUps and Activity rows have onDelete: Cascade in schema, handled automatically
      await prisma.lead.delete({ where: { id } });

      res.json({
        success: true,
        message: `Lead ${existing.leadId} has been permanently deleted`,
      });
    } catch (error: any) {
      console.error('Delete lead error:', error);
      res.status(500).json({ success: false, message: 'Failed to delete lead' });
    }
  }

  static async exportLeadsToExcel(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const scopeFilter = getRecordScopeFilter(req);
      const leads = await prisma.lead.findMany({
        where: scopeFilter,
        orderBy: { createdAt: 'desc' },
      });

      const columns = [
        { header: 'Lead ID', key: 'leadId' },
        { header: 'Company Name', key: 'companyName' },
        { header: 'Contact Person', key: 'contactPerson' },
        { header: 'Phone', key: 'phone' },
        { header: 'Email', key: 'email' },
        { header: 'City', key: 'city' },
        { header: 'State', key: 'state' },
        { header: 'Industry', key: 'industryName' },
        { header: 'Service Requirement', key: 'serviceRequirement' },
        { header: 'Lead Source', key: 'leadSource' },
        { header: 'Budget (₹)', key: 'budget' },
        { header: 'Priority', key: 'priority' },
        { header: 'Status', key: 'status' },
        { header: 'Date Added', key: 'createdAt' },
        { header: 'Notes', key: 'notes' },
      ];

      const format = (req.query.format as string || 'xlsx').toLowerCase();
      if (format === 'csv') {
        const formattedData = leads.map((item: any) => {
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
        res.setHeader('Content-Disposition', `attachment; filename=CodesSeven_Leads_${Date.now()}.csv`);
        res.send(csv);
        return;
      }

      const excelBuffer = ExcelService.exportToExcel('CodesSeven Leads', columns, leads);

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=CodesSeven_Leads_${Date.now()}.xlsx`);
      res.send(excelBuffer);
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to export leads' });
    }
  }
}
