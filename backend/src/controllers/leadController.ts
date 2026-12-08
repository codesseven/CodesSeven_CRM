import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { getRecordScopeFilter } from '../middleware/rbacMiddleware';
import { logAudit } from '../middleware/auditMiddleware';
import { ExcelService } from '../services/excelService';
import { LeadStatus, Priority, Role } from '@prisma/client';

// Phone & Email Validation Helpers
const INDIAN_PHONE_REGEX = /^(?:\+91|91)?[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PINCODE_REGEX = /^\d{6}$/;

const ALLOWED_SORT_FIELDS = new Set([
  'createdAt',
  'updatedAt',
  'companyName',
  'budget',
  'priority',
  'status',
  'nextFollowUpDate',
  'leadId',
]);

export class LeadController {
  /**
   * Shared filter & RBAC scope builder for Lead queries and exports.
   * Ensures employees only ever access records assigned to their authenticated user ID.
   */
  private static buildLeadFilterWhere(req: AuthenticatedRequest): any {
    const {
      search,
      industry,
      city,
      state,
      assignedToId,
      leadSource,
      leadType,
      serviceRequirement,
      status,
      priority,
      followUpDate,
      minBudget,
      maxBudget,
      startDate,
      endDate,
    } = req.query;

    const scopeFilter = getRecordScopeFilter(req);
    const andConditions: any[] = [];

    // Strict Scope Filter: Employees only see leads assigned to their authenticated user ID
    if (req.user?.role === Role.EMPLOYEE) {
      andConditions.push({ assignedToId: req.user.userId });
    } else if (assignedToId) {
      andConditions.push({ assignedToId: String(assignedToId) });
    } else if (Object.keys(scopeFilter).length > 0) {
      andConditions.push(scopeFilter);
    }

    // Industry Filter (matches either industryName or related Industry.name)
    if (industry && String(industry).trim() && String(industry).toUpperCase() !== 'ALL') {
      const indVal = String(industry).trim();
      andConditions.push({
        OR: [
          { industryName: { equals: indVal, mode: 'insensitive' } },
          { industry: { name: { equals: indVal, mode: 'insensitive' } } },
        ],
      });
    }

    if (city && String(city).trim()) {
      andConditions.push({ city: { contains: String(city).trim(), mode: 'insensitive' } });
    }

    if (state && String(state).trim()) {
      andConditions.push({ state: { contains: String(state).trim(), mode: 'insensitive' } });
    }

    if (leadSource && String(leadSource).trim()) {
      andConditions.push({ leadSource: { equals: String(leadSource).trim(), mode: 'insensitive' } });
    }

    if (leadType && String(leadType).trim()) {
      andConditions.push({ leadType: { equals: String(leadType).trim(), mode: 'insensitive' } });
    }

    if (serviceRequirement && String(serviceRequirement).trim()) {
      andConditions.push({ serviceRequirement: { contains: String(serviceRequirement).trim(), mode: 'insensitive' } });
    }

    if (status && String(status).trim()) {
      andConditions.push({ status: String(status).trim() as LeadStatus });
    }

    if (priority && String(priority).trim()) {
      andConditions.push({ priority: String(priority).trim() as Priority });
    }

    if (followUpDate && String(followUpDate).trim()) {
      const dayStart = new Date(`${String(followUpDate).trim()}T00:00:00.000Z`);
      if (!isNaN(dayStart.getTime())) {
        const dayEnd = new Date(dayStart);
        dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);
        andConditions.push({
          nextFollowUpDate: {
            gte: dayStart,
            lt: dayEnd,
          },
        });
      }
    }

    if (minBudget || maxBudget) {
      const budgetCond: any = {};
      if (minBudget) budgetCond.gte = Number(minBudget);
      if (maxBudget) budgetCond.lte = Number(maxBudget);
      andConditions.push({ budget: budgetCond });
    }

    if (startDate || endDate) {
      const dateCond: any = {};
      if (startDate) dateCond.gte = new Date(String(startDate));
      if (endDate) dateCond.lte = new Date(String(endDate));
      andConditions.push({ createdAt: dateCond });
    }

    if (search && String(search).trim()) {
      const s = String(search).trim();
      andConditions.push({
        OR: [
          { companyName: { contains: s, mode: 'insensitive' } },
          { contactPerson: { contains: s, mode: 'insensitive' } },
          { leadId: { contains: s, mode: 'insensitive' } },
          { phone: { contains: s, mode: 'insensitive' } },
          { email: { contains: s, mode: 'insensitive' } },
          { city: { contains: s, mode: 'insensitive' } },
          { industryName: { contains: s, mode: 'insensitive' } },
        ],
      });
    }

    return andConditions.length > 0 ? { AND: andConditions } : {};
  }

  /**
   * 1. LIST LEADS (Strict RBAC visibility)
   */
  static async listLeads(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        page = '1',
        limit = '20',
        sortBy = 'createdAt',
        sortOrder = 'desc',
      } = req.query;

      const where = LeadController.buildLeadFilterWhere(req);
      const safeSortBy = ALLOWED_SORT_FIELDS.has(String(sortBy)) ? String(sortBy) : 'createdAt';

      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const take = Math.min(100, Math.max(1, parseInt(String(limit), 10) || 20));
      const skip = (pageNum - 1) * take;

      const [leads, totalCount] = await Promise.all([
        prisma.lead.findMany({
          where,
          include: {
            assignedTo: { select: { id: true, name: true, employeeId: true, email: true, role: true } },
            createdBy: { select: { id: true, name: true, role: true } },
            _count: {
              select: {
                followUps: true,
                proposals: true,
                quotations: true,
                leadActivities: true,
              },
            },
          },
          orderBy: { [safeSortBy]: sortOrder === 'asc' ? 'asc' : 'desc' },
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

  /**
   * 2. GET LEAD BY ID (Strict RBAC ownership check)
   */
  static async getLeadById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const lead = await prisma.lead.findUnique({
        where: { id },
        include: {
          assignedTo: { select: { id: true, name: true, employeeId: true, email: true, role: true } },
          createdBy: { select: { id: true, name: true, role: true } },
          followUps: { orderBy: { scheduledAt: 'desc' } },
          tasks: { orderBy: { dueDate: 'asc' } },
          leadActivities: {
            include: { user: { select: { id: true, name: true, employeeId: true, role: true } } },
            orderBy: { createdAt: 'desc' },
          },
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

      // Strict RBAC: Employee can ONLY view lead if assignedToId matches their user ID
      if (req.user?.role === Role.EMPLOYEE && lead.assignedToId !== req.user.userId) {
        res.status(403).json({ success: false, message: 'Access denied: You are not authorized to view this lead' });
        return;
      }

      res.json({ success: true, data: lead });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve lead details' });
    }
  }

  /**
   * 3. CHECK DUPLICATE LEAD (Phone, Email, Company Name)
   */
  static async checkDuplicate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { phone, email, companyName, excludeId } = req.query;

      const orConditions: any[] = [];

      if (phone) {
        const cleanPhone = String(phone).replace(/[^\d]/g, '').slice(-10);
        if (cleanPhone.length >= 10) {
          orConditions.push({ phone: { contains: cleanPhone } });
          orConditions.push({ whatsappNumber: { contains: cleanPhone } });
        }
      }

      if (email) {
        const cleanEmail = String(email).trim().toLowerCase();
        if (cleanEmail) {
          orConditions.push({ email: { equals: cleanEmail, mode: 'insensitive' } });
        }
      }

      if (companyName) {
        const cleanCompany = String(companyName).trim();
        if (cleanCompany.length >= 3) {
          orConditions.push({ companyName: { equals: cleanCompany, mode: 'insensitive' } });
        }
      }

      if (orConditions.length === 0) {
        res.json({ success: true, isDuplicate: false, matches: [] });
        return;
      }

      const where: any = { OR: orConditions };
      if (excludeId) {
        where.id = { not: String(excludeId) };
      }

      const matches = await prisma.lead.findMany({
        where,
        select: {
          id: true,
          leadId: true,
          companyName: true,
          contactPerson: true,
          phone: true,
          email: true,
          status: true,
          createdAt: true,
          assignedTo: { select: { id: true, name: true, employeeId: true } },
        },
        take: 5,
      });

      res.json({
        success: true,
        isDuplicate: matches.length > 0,
        matches,
      });
    } catch (error: any) {
      console.error('Check duplicate error:', error);
      res.status(500).json({ success: false, message: 'Failed to check duplicate leads' });
    }
  }

  /**
   * 4. GET LEAD ACTIVITY TIMELINE
   */
  static async getLeadActivities(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const lead = await prisma.lead.findUnique({
        where: { id },
        select: { id: true, assignedToId: true },
      });

      if (!lead) {
        res.status(404).json({ success: false, message: 'Lead not found' });
        return;
      }

      if (req.user?.role === Role.EMPLOYEE && lead.assignedToId !== req.user.userId) {
        res.status(403).json({ success: false, message: 'Access denied: You are not authorized to view activity history for this lead' });
        return;
      }

      const activities = await prisma.leadActivity.findMany({
        where: { leadId: id },
        include: {
          user: { select: { id: true, name: true, employeeId: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ success: true, data: activities });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve lead activities' });
    }
  }

  /**
   * 5. CREATE NEW LEAD
   */
  static async createLead(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        companyName,
        website,
        industryName,
        leadSource,
        leadType,
        contactPerson,
        designation,
        phone,
        whatsappNumber,
        alternatePhone,
        email,
        serviceRequirement,
        budget,
        decisionMaker,
        expectedClosingDate,
        notes,
        city,
        state,
        pincode,
        address,
        priority,
        status,
        assignedToId,
        nextFollowUpDate,
        allowDuplicate,
      } = req.body;

      // 1. Mandatory Fields Validation
      if (!companyName || !companyName.trim()) {
        res.status(400).json({ success: false, message: 'Company / Business Name is required' });
        return;
      }

      if (!contactPerson || !contactPerson.trim()) {
        res.status(400).json({ success: false, message: 'Contact Person Name is required' });
        return;
      }

      if (!phone || !phone.trim()) {
        res.status(400).json({ success: false, message: 'Primary Phone Number is required' });
        return;
      }

      // 2. Validate Indian Mobile Phone format
      const cleanPhone = phone.replace(/[\s-]/g, '');
      if (!INDIAN_PHONE_REGEX.test(cleanPhone)) {
        res.status(400).json({ success: false, message: 'Please enter a valid 10-digit Indian mobile number' });
        return;
      }

      // 3. Email format validation
      if (email && email.trim() && !EMAIL_REGEX.test(email.trim())) {
        res.status(400).json({ success: false, message: 'Please enter a valid email address' });
        return;
      }

      // 4. PIN Code validation
      if (pincode && pincode.trim() && !PINCODE_REGEX.test(pincode.trim())) {
        res.status(400).json({ success: false, message: 'PIN code must be exactly 6 digits' });
        return;
      }

      // 5. Positive Budget validation
      const parsedBudget = budget !== undefined && budget !== '' ? Number(budget) : 0;
      if (isNaN(parsedBudget) || parsedBudget < 0) {
        res.status(400).json({ success: false, message: 'Estimated Budget must be a non-negative number' });
        return;
      }

      // 6. WhatsApp Auto-Fallback
      const finalWhatsApp = (whatsappNumber && whatsappNumber.trim()) ? whatsappNumber.trim() : phone.trim();

      // 7. Duplicate Check
      const normalizedPhone10 = cleanPhone.slice(-10);
      const duplicateWhere: any[] = [
        { phone: { contains: normalizedPhone10 } },
        { whatsappNumber: { contains: normalizedPhone10 } },
      ];
      if (email && email.trim()) {
        duplicateWhere.push({ email: { equals: email.trim(), mode: 'insensitive' } });
      }

      const existingDuplicate = await prisma.lead.findFirst({
        where: { OR: duplicateWhere },
        include: { assignedTo: { select: { id: true, name: true, employeeId: true } } },
      });

      if (existingDuplicate && !allowDuplicate) {
        res.status(409).json({
          success: false,
          isDuplicate: true,
          duplicateLead: {
            id: existingDuplicate.id,
            leadId: existingDuplicate.leadId,
            companyName: existingDuplicate.companyName,
            contactPerson: existingDuplicate.contactPerson,
            phone: existingDuplicate.phone,
            email: existingDuplicate.email,
            assignedTo: existingDuplicate.assignedTo?.name || 'Unassigned',
            status: existingDuplicate.status,
          },
          message: `A lead with this phone number or email already exists (${existingDuplicate.leadId} - ${existingDuplicate.companyName}).`,
        });
        return;
      }

      // 8. Strict Role-based Employee Assignment
      let finalAssignedToId: string | null = null;

      if (req.user?.role === Role.EMPLOYEE) {
        // Employee can ONLY assign leads to their own user account
        finalAssignedToId = req.user.userId;
      } else {
        // Super Admin / Admin / Sales Manager can assign to any active employee
        if (assignedToId) {
          const targetEmployee = await prisma.user.findFirst({
            where: { id: assignedToId, isActive: true, role: { not: Role.CLIENT } },
          });
          if (!targetEmployee) {
            res.status(400).json({ success: false, message: 'Assigned employee is invalid or inactive' });
            return;
          }
          finalAssignedToId = targetEmployee.id;
        } else {
          finalAssignedToId = req.user!.userId;
        }
      }

      // 9. Generate atomic immutable Lead ID
      const leadId = await generateEntityId('LEAD');
      const resolvedIndustryName = industryName?.trim() || 'Other';
      const matchedIndustry = await prisma.industry.findFirst({
        where: { name: { equals: resolvedIndustryName, mode: 'insensitive' } },
        select: { id: true, name: true },
      });

      // 10. Create Lead in Database
      const lead = await prisma.lead.create({
        data: {
          leadId,
          companyName: companyName.trim(),
          website: website?.trim() || null,
          industryId: matchedIndustry?.id || null,
          industryName: matchedIndustry?.name || resolvedIndustryName,
          leadSource: leadSource || 'Website',
          leadType: leadType || 'B2B',
          contactPerson: contactPerson.trim(),
          designation: designation?.trim() || null,
          phone: cleanPhone,
          whatsappNumber: finalWhatsApp,
          alternatePhone: alternatePhone?.trim() || null,
          email: email?.trim().toLowerCase() || null,
          serviceRequirement: serviceRequirement?.trim() || null,
          budget: parsedBudget,
          decisionMaker: decisionMaker?.trim() || null,
          expectedClosingDate: expectedClosingDate ? new Date(expectedClosingDate) : null,
          notes: notes?.trim() || null,
          city: city?.trim() || null,
          state: state?.trim() || 'Maharashtra',
          pincode: pincode?.trim() || null,
          address: address?.trim() || null,
          priority: priority ? (priority as Priority) : Priority.MEDIUM,
          status: status ? (status as LeadStatus) : LeadStatus.NEW,
          assignedToId: finalAssignedToId,
          createdById: req.user!.userId,
          nextFollowUpDate: nextFollowUpDate ? new Date(nextFollowUpDate) : null,
        },
        include: {
          assignedTo: { select: { id: true, name: true, employeeId: true } },
          createdBy: { select: { id: true, name: true } },
        },
      });

      // 11. Record Creation in LeadActivity Timeline
      await prisma.leadActivity.create({
        data: {
          leadId: lead.id,
          userId: req.user!.userId,
          type: 'CREATED',
          remarks: `Lead created by ${req.user!.name} (${req.user!.role.replace('_', ' ')})`,
        },
      });

      if (lead.assignedTo) {
        await prisma.leadActivity.create({
          data: {
            leadId: lead.id,
            userId: req.user!.userId,
            type: 'ASSIGNED',
            field: 'assignedToId',
            newValue: lead.assignedTo.name,
            remarks: `Initial lead assigned to ${lead.assignedTo.name}`,
          },
        });
      }

      // 12. Auto-schedule FollowUp if Next Follow-up Date provided
      if (nextFollowUpDate) {
        const followupId = await generateEntityId('FOLLOWUP');
        await prisma.followUp.create({
          data: {
            followupId,
            leadId: lead.id,
            type: 'CALL',
            scheduledAt: new Date(nextFollowUpDate),
            assignedToId: finalAssignedToId,
            createdById: req.user!.userId,
            remarks: 'Initial follow-up scheduled on lead creation',
          },
        });

        await prisma.leadActivity.create({
          data: {
            leadId: lead.id,
            userId: req.user!.userId,
            type: 'FOLLOWUP_SCHEDULED',
            newValue: new Date(nextFollowUpDate).toLocaleString(),
            remarks: 'Initial follow-up scheduled',
          },
        });
      }

      await logAudit(req, 'CREATE', 'LEAD', lead.id, null, {
        leadId,
        companyName: lead.companyName,
        phone: lead.phone,
        assignedToId: lead.assignedToId,
      });

      res.status(201).json({
        success: true,
        message: `Lead ${leadId} created successfully`,
        data: lead,
      });
    } catch (error: any) {
      console.error('Create lead error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to create lead' });
    }
  }

  /**
   * 6. UPDATE LEAD (Strict RBAC Ownership & Assignment Lock)
   */
  static async updateLead(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const existing = await prisma.lead.findUnique({
        where: { id },
        include: { assignedTo: { select: { id: true, name: true } } },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Lead not found' });
        return;
      }

      // Strict RBAC: Employee can only update if assignedToId matches their user ID
      if (req.user?.role === Role.EMPLOYEE && existing.assignedToId !== req.user.userId) {
        res.status(403).json({ success: false, message: 'Access denied: You are not authorized to edit this lead' });
        return;
      }

      const {
        companyName,
        website,
        industryName,
        leadSource,
        leadType,
        contactPerson,
        designation,
        phone,
        whatsappNumber,
        alternatePhone,
        email,
        serviceRequirement,
        budget,
        decisionMaker,
        expectedClosingDate,
        notes,
        city,
        state,
        pincode,
        address,
        priority,
        status,
        assignedToId,
        nextFollowUpDate,
      } = req.body;

      // Validation
      if (phone) {
        const cleanPhone = phone.replace(/[\s-]/g, '');
        if (!INDIAN_PHONE_REGEX.test(cleanPhone)) {
          res.status(400).json({ success: false, message: 'Please enter a valid 10-digit Indian mobile number' });
          return;
        }
      }

      if (email && email.trim() && !EMAIL_REGEX.test(email.trim())) {
        res.status(400).json({ success: false, message: 'Please enter a valid email address' });
        return;
      }

      if (pincode && pincode.trim() && !PINCODE_REGEX.test(pincode.trim())) {
        res.status(400).json({ success: false, message: 'PIN code must be exactly 6 digits' });
        return;
      }

      // CRITICAL: Employee CANNOT reassign lead!
      let finalAssignedToId = existing.assignedToId;
      if (req.user?.role !== Role.EMPLOYEE && assignedToId !== undefined && assignedToId !== existing.assignedToId) {
        const targetEmployee = await prisma.user.findFirst({
          where: { id: assignedToId, isActive: true, role: { not: Role.CLIENT } },
        });
        if (!targetEmployee) {
          res.status(400).json({ success: false, message: 'Target assigned employee is invalid or inactive' });
          return;
        }
        finalAssignedToId = targetEmployee.id;

        // Log reassignment activity
        await prisma.leadActivity.create({
          data: {
            leadId: existing.id,
            userId: req.user!.userId,
            type: 'REASSIGNED',
            field: 'assignedToId',
            oldValue: existing.assignedTo?.name || 'Unassigned',
            newValue: targetEmployee.name,
            remarks: `Reassigned from ${existing.assignedTo?.name || 'Unassigned'} to ${targetEmployee.name} by ${req.user!.name}`,
          },
        });
      }

      // Check Status Change
      if (status !== undefined && status !== existing.status) {
        await prisma.leadActivity.create({
          data: {
            leadId: existing.id,
            userId: req.user!.userId,
            type: 'STATUS_CHANGE',
            field: 'status',
            oldValue: existing.status,
            newValue: status,
            remarks: `Status updated from ${existing.status} to ${status}`,
          },
        });
      }

      // Check Budget Change
      const newBudget = budget !== undefined ? Number(budget) : existing.budget;
      if (budget !== undefined && Number(budget) !== existing.budget) {
        await prisma.leadActivity.create({
          data: {
            leadId: existing.id,
            userId: req.user!.userId,
            type: 'BUDGET_CHANGE',
            field: 'budget',
            oldValue: `₹${existing.budget || 0}`,
            newValue: `₹${newBudget}`,
            remarks: `Estimated budget updated`,
          },
        });
      }

      const finalPhone = phone !== undefined ? phone.replace(/[\s-]/g, '') : existing.phone;
      const finalWhatsApp = whatsappNumber !== undefined
        ? (whatsappNumber?.trim() ? whatsappNumber.trim() : finalPhone)
        : existing.whatsappNumber;

      let resolvedIndustryId = existing.industryId;
      let resolvedIndustryName = existing.industryName;
      if (industryName !== undefined) {
        const trimmedInd = industryName?.trim() || null;
        if (trimmedInd) {
          const matchedInd = await prisma.industry.findFirst({
            where: { name: { equals: trimmedInd, mode: 'insensitive' } },
            select: { id: true, name: true },
          });
          resolvedIndustryId = matchedInd?.id || null;
          resolvedIndustryName = matchedInd?.name || trimmedInd;
        } else {
          resolvedIndustryId = null;
          resolvedIndustryName = null;
        }
      }

      const updated = await prisma.lead.update({
        where: { id },
        data: {
          companyName: companyName !== undefined ? companyName.trim() : existing.companyName,
          website: website !== undefined ? (website?.trim() || null) : existing.website,
          industryId: resolvedIndustryId,
          industryName: resolvedIndustryName,
          leadSource: leadSource !== undefined ? leadSource : existing.leadSource,
          leadType: leadType !== undefined ? leadType : existing.leadType,
          contactPerson: contactPerson !== undefined ? contactPerson.trim() : existing.contactPerson,
          designation: designation !== undefined ? (designation?.trim() || null) : existing.designation,
          phone: finalPhone,
          whatsappNumber: finalWhatsApp,
          alternatePhone: alternatePhone !== undefined ? (alternatePhone?.trim() || null) : existing.alternatePhone,
          email: email !== undefined ? (email?.trim().toLowerCase() || null) : existing.email,
          serviceRequirement: serviceRequirement !== undefined ? (serviceRequirement?.trim() || null) : existing.serviceRequirement,
          budget: newBudget,
          decisionMaker: decisionMaker !== undefined ? (decisionMaker?.trim() || null) : existing.decisionMaker,
          expectedClosingDate: expectedClosingDate !== undefined ? (expectedClosingDate ? new Date(expectedClosingDate) : null) : existing.expectedClosingDate,
          notes: notes !== undefined ? (notes?.trim() || null) : existing.notes,
          city: city !== undefined ? (city?.trim() || null) : existing.city,
          state: state !== undefined ? (state?.trim() || null) : existing.state,
          pincode: pincode !== undefined ? (pincode?.trim() || null) : existing.pincode,
          address: address !== undefined ? (address?.trim() || null) : existing.address,
          priority: priority !== undefined ? (priority as Priority) : existing.priority,
          status: status !== undefined ? (status as LeadStatus) : existing.status,
          assignedToId: finalAssignedToId,
          nextFollowUpDate: nextFollowUpDate !== undefined ? (nextFollowUpDate ? new Date(nextFollowUpDate) : null) : existing.nextFollowUpDate,
        },
        include: {
          assignedTo: { select: { id: true, name: true, employeeId: true } },
        },
      });

      await logAudit(req, 'UPDATE', 'LEAD', id, existing, updated);

      res.json({
        success: true,
        message: 'Lead updated successfully',
        data: updated,
      });
    } catch (error: any) {
      console.error('Update lead error:', error);
      res.status(500).json({ success: false, message: 'Failed to update lead' });
    }
  }

  /**
   * 7. CONVERT LEAD TO CLIENT
   */
  static async convertLeadToClient(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { billingAddress, gstin, panNumber } = req.body;

      const lead = await prisma.lead.findUnique({ where: { id } });
      if (!lead) {
        res.status(404).json({ success: false, message: 'Lead not found' });
        return;
      }

      // Strict RBAC: Employee can only convert their own assigned lead
      if (req.user?.role === Role.EMPLOYEE && lead.assignedToId !== req.user.userId) {
        res.status(403).json({ success: false, message: 'Access denied: You are not authorized to convert this lead' });
        return;
      }

      if (lead.isConverted && lead.convertedClientId) {
        res.status(400).json({ success: false, message: 'This lead has already been converted into a client' });
        return;
      }

      const normalizedLeadPhone = lead.phone.replace(/[^\d]/g, '').slice(-10);
      const normalizedGstin = gstin && String(gstin).trim() ? String(gstin).trim().toUpperCase() : null;

      const existingClient = await prisma.client.findFirst({
        where: {
          OR: [
            { companyName: { equals: lead.companyName, mode: 'insensitive' as const } },
            ...(lead.email ? [{ email: { equals: lead.email, mode: 'insensitive' as const } }] : []),
            ...(normalizedLeadPhone.length >= 10 ? [{ phone: { contains: normalizedLeadPhone } }] : []),
            ...(normalizedGstin ? [{ gstin: { equals: normalizedGstin, mode: 'insensitive' as const } }] : []),
          ],
        },
      });

      let client;
      if (existingClient) {
        client = existingClient;
      } else {
        const clientId = await generateEntityId('CLIENT');
        const resolvedBilling = billingAddress || lead.address || null;
        client = await prisma.client.create({
          data: {
            clientId,
            companyName: lead.companyName,
            clientType: lead.leadType || 'B2B',
            industryName: lead.industryName || null,
            contactPerson: lead.contactPerson,
            designation: lead.designation || null,
            phone: lead.phone,
            whatsappNumber: lead.whatsappNumber || lead.phone,
            alternatePhone: lead.alternatePhone || null,
            email: lead.email || `${lead.companyName.toLowerCase().replace(/[^a-z0-9]/g, '')}@example.com`,
            website: lead.website,
            billingAddress: resolvedBilling,
            shippingAddress: resolvedBilling,
            city: lead.city,
            state: lead.state,
            postalCode: lead.pincode,
            gstin: normalizedGstin,
            panNumber: panNumber?.trim().toUpperCase() || null,
            assignedToId: lead.assignedToId,
            createdById: req.user!.userId,
            originalLeadId: lead.id,
          },
        });
      }

      const updatedLead = await prisma.lead.update({
        where: { id: lead.id },
        data: {
          status: LeadStatus.WON,
          isConverted: true,
          convertedClientId: client.id,
          convertedAt: new Date(),
        },
      });

      await prisma.leadActivity.create({
        data: {
          leadId: lead.id,
          userId: req.user!.userId,
          type: 'STATUS_CHANGE',
          field: 'status',
          oldValue: lead.status,
          newValue: 'WON',
          remarks: `Lead converted to Client ${client.clientId}`,
        },
      });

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

  /**
   * 8. DELETE LEAD (Only Super Admin and Admin)
   */
  static async deleteLead(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const existing = await prisma.lead.findUnique({ where: { id } });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Lead not found' });
        return;
      }

      // Employees cannot delete leads
      if (req.user?.role === Role.EMPLOYEE) {
        res.status(403).json({ success: false, message: 'Access denied: Employees are not permitted to delete leads' });
        return;
      }

      await logAudit(req, 'DELETE', 'LEAD', id, existing, null);

      await prisma.task.updateMany({ where: { leadId: id }, data: { leadId: null } });
      await prisma.proposal.updateMany({ where: { leadId: id }, data: { leadId: null } });
      await prisma.quotation.updateMany({ where: { leadId: id }, data: { leadId: null } });
      await prisma.document.updateMany({ where: { leadId: id }, data: { leadId: null } });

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

  /**
   * 9. EXPORT LEADS TO EXCEL / CSV (Strict Scope Filter)
   */
  static async exportLeadsToExcel(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const where = LeadController.buildLeadFilterWhere(req);
      const leads = await prisma.lead.findMany({
        where,
        include: { assignedTo: { select: { name: true, employeeId: true } } },
        orderBy: { createdAt: 'desc' },
      });

      const columns = [
        { header: 'Lead ID', key: 'leadId' },
        { header: 'Company Name', key: 'companyName' },
        { header: 'Lead Type', key: 'leadType' },
        { header: 'Contact Person', key: 'contactPerson' },
        { header: 'Designation', key: 'designation' },
        { header: 'Primary Phone', key: 'phone' },
        { header: 'WhatsApp Number', key: 'whatsappNumber' },
        { header: 'Alternate Phone', key: 'alternatePhone' },
        { header: 'Email', key: 'email' },
        { header: 'City', key: 'city' },
        { header: 'State', key: 'state' },
        { header: 'PIN Code', key: 'pincode' },
        { header: 'Industry Sector', key: 'industryName' },
        { header: 'Service Requirement', key: 'serviceRequirement' },
        { header: 'Lead Source', key: 'leadSource' },
        { header: 'Budget (₹)', key: 'budget' },
        { header: 'Decision Maker', key: 'decisionMaker' },
        { header: 'Priority', key: 'priority' },
        { header: 'Status', key: 'status' },
        { header: 'Assigned To', key: 'assignedToName' },
        { header: 'Date Added', key: 'createdAt' },
        { header: 'Notes', key: 'notes' },
      ];

      const formattedRows = leads.map((item: any) => ({
        ...item,
        assignedToName: item.assignedTo?.name || 'Unassigned',
      }));

      const format = (req.query.format as string || 'xlsx').toLowerCase();
      if (format === 'csv') {
        const formattedData = formattedRows.map((item: any) => {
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

      const excelBuffer = ExcelService.exportToExcel('CodesSeven Leads', columns, formattedRows);

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=CodesSeven_Leads_${Date.now()}.xlsx`);
      res.send(excelBuffer);
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to export leads' });
    }
  }
}
