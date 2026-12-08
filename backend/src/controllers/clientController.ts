import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { getRecordScopeFilter } from '../middleware/rbacMiddleware';
import { AuthService } from '../services/authService';
import { logAudit } from '../middleware/auditMiddleware';
import { ExcelService } from '../services/excelService';
import { ClientStatus, Role, ApprovalStatus } from '@prisma/client';

// Validation helpers
const INDIAN_PHONE_REGEX = /^(?:\+91|91)?[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PINCODE_REGEX = /^\d{6}$/;

export class ClientController {
  /**
   * Shared RBAC + multi-field filter builder for Clients (Directory, Autocomplete, Export)
   */
  private static async buildClientFilterWhere(req: AuthenticatedRequest): Promise<any> {
    const { search, status, city } = req.query;
    const scopeFilter = getRecordScopeFilter(req);
    const andConditions: any[] = [];

    // Strict RBAC visibility: Employees can only access clients assigned to them
    if (req.user?.role === Role.EMPLOYEE) {
      andConditions.push({ assignedToId: req.user.userId });
    } else if (Object.keys(scopeFilter).length > 0) {
      andConditions.push(scopeFilter);
    }

    if (status && String(status).trim()) {
      andConditions.push({ status: String(status).trim() as ClientStatus });
    }

    if (city && String(city).trim()) {
      andConditions.push({ city: { contains: String(city).trim(), mode: 'insensitive' } });
    }

    if (search && String(search).trim()) {
      const s = String(search).trim();
      const searchOr: any[] = [
        { companyName: { contains: s, mode: 'insensitive' } },
        { contactPerson: { contains: s, mode: 'insensitive' } },
        { clientId: { contains: s, mode: 'insensitive' } },
        { email: { contains: s, mode: 'insensitive' } },
        { phone: { contains: s, mode: 'insensitive' } },
        { whatsappNumber: { contains: s, mode: 'insensitive' } },
        { gstin: { contains: s, mode: 'insensitive' } },
        { city: { contains: s, mode: 'insensitive' } },
      ];

      // Phone normalization support (with or without +91 / spaces / dashes)
      const digitsOnly = s.replace(/[^\d]/g, '');
      if (digitsOnly.length >= 2 && /^[\d\s+\-()]+$/.test(s)) {
        const localDigits =
          digitsOnly.startsWith('91') && digitsOnly.length > 2
            ? digitsOnly.slice(2)
            : digitsOnly;

        const phoneMatches = await prisma.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "Client"
          WHERE regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g') LIKE ${'%' + localDigits + '%'}
             OR regexp_replace(COALESCE("whatsappNumber", ''), '[^0-9]', '', 'g') LIKE ${'%' + localDigits + '%'}
             OR regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g') LIKE ${'%' + digitsOnly + '%'}
             OR regexp_replace(COALESCE("whatsappNumber", ''), '[^0-9]', '', 'g') LIKE ${'%' + digitsOnly + '%'}
          LIMIT 50
        `;

        if (phoneMatches.length > 0) {
          searchOr.push({ id: { in: phoneMatches.map((m) => m.id) } });
        }
      }

      andConditions.push({ OR: searchOr });
    }

    return andConditions.length > 0 ? { AND: andConditions } : {};
  }

  static async listClients(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { page = '1', limit = '20', mode } = req.query;

      const where = await ClientController.buildClientFilterWhere(req);

      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const take = Math.min(100, Math.max(1, parseInt(String(limit), 10) || 20));
      const skip = (pageNum - 1) * take;

      // Lightweight autocomplete payload mode avoids unnecessary relational counts
      if (mode === 'autocomplete') {
        const suggestions = await prisma.client.findMany({
          where,
          select: {
            id: true,
            clientId: true,
            companyName: true,
            contactPerson: true,
            phone: true,
            whatsappNumber: true,
            email: true,
            gstin: true,
            city: true,
            state: true,
            status: true,
          },
          orderBy: { companyName: 'asc' },
          take: Math.min(8, take),
        });

        res.json({
          success: true,
          data: suggestions,
        });
        return;
      }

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
      console.error('List clients error:', error);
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
          activities: {
            include: { user: { select: { id: true, name: true, employeeId: true, role: true } } },
            orderBy: { createdAt: 'desc' },
          },
          documents: { orderBy: { createdAt: 'desc' } },
          supportTickets: { orderBy: { createdAt: 'desc' } },
        },
      });

      if (!client) {
        res.status(404).json({ success: false, message: 'Client not found' });
        return;
      }

      // Strict RBAC check
      if (req.user?.role === Role.EMPLOYEE && client.assignedToId !== req.user.userId) {
        res.status(403).json({ success: false, message: 'Access denied: You are not authorized to view this client account' });
        return;
      }

      res.json({ success: true, data: client });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve client details' });
    }
  }

  /**
   * Check duplicate GSTIN, phone, or email before creating/updating a client
   */
  static async checkDuplicate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { phone, email, gstin, excludeId } = req.query;

      const orConditions: any[] = [];
      let normalizedGstin = '';

      if (gstin && String(gstin).trim()) {
        normalizedGstin = String(gstin).trim().toUpperCase();
        orConditions.push({ gstin: { equals: normalizedGstin, mode: 'insensitive' } });
      }

      if (phone && String(phone).trim()) {
        const cleanDigits = String(phone).replace(/[^\d]/g, '').slice(-10);
        if (cleanDigits.length >= 10) {
          orConditions.push({ phone: { contains: cleanDigits } });
          orConditions.push({ whatsappNumber: { contains: cleanDigits } });
        }
      }

      if (email && String(email).trim()) {
        orConditions.push({ email: { equals: String(email).trim().toLowerCase(), mode: 'insensitive' } });
      }

      if (orConditions.length === 0) {
        res.json({ success: true, isDuplicate: false, isDuplicateGstin: false, matches: [] });
        return;
      }

      const where: any = { OR: orConditions };
      if (excludeId) {
        where.id = { not: String(excludeId) };
      }

      const matches = await prisma.client.findMany({
        where,
        select: {
          id: true,
          clientId: true,
          companyName: true,
          contactPerson: true,
          phone: true,
          email: true,
          gstin: true,
          status: true,
          assignedTo: { select: { id: true, name: true, employeeId: true } },
        },
        take: 5,
      });

      const isDuplicateGstin =
        Boolean(normalizedGstin) &&
        matches.some((m) => m.gstin && m.gstin.toUpperCase() === normalizedGstin);

      res.json({
        success: true,
        isDuplicate: matches.length > 0,
        isDuplicateGstin,
        matches,
      });
    } catch (error: any) {
      console.error('Client checkDuplicate error:', error);
      res.status(500).json({ success: false, message: 'Failed to check duplicate client records' });
    }
  }

  static async createClient(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        companyName,
        clientType,
        industryName,
        website,
        gstin,
        contactPerson,
        designation,
        phone,
        whatsappNumber,
        usePrimaryForWhatsApp,
        alternatePhone,
        email,
        billingAddress,
        shippingAddress,
        sameAsBilling,
        city,
        state,
        country = 'India',
        postalCode,
        panNumber,
        paymentTerms,
        creditLimit,
        preferredPaymentMode,
        status,
        notes,
        assignedToId,
        allowDuplicate,
      } = req.body;

      // 1. Required fields
      if (!companyName?.trim() || !contactPerson?.trim() || !phone?.trim() || !email?.trim()) {
        res.status(400).json({
          success: false,
          message: 'Company name, contact person, primary phone and email are required',
        });
        return;
      }

      // 2. Validate Indian phone number
      const cleanPhone = String(phone).replace(/[\s-]/g, '');
      if (!INDIAN_PHONE_REGEX.test(cleanPhone)) {
        res.status(400).json({
          success: false,
          message: 'Please enter a valid 10-digit Indian mobile number for Primary Phone',
        });
        return;
      }

      if (alternatePhone && String(alternatePhone).trim()) {
        const cleanAlt = String(alternatePhone).replace(/[\s-]/g, '');
        if (!INDIAN_PHONE_REGEX.test(cleanAlt)) {
          res.status(400).json({
            success: false,
            message: 'Please enter a valid 10-digit Indian mobile number for Alternate Phone',
          });
          return;
        }
      }

      // 3. Validate email format
      const cleanEmail = String(email).trim().toLowerCase();
      if (!EMAIL_REGEX.test(cleanEmail)) {
        res.status(400).json({ success: false, message: 'Please enter a valid email address' });
        return;
      }

      // 4. Validate 15-character GSTIN if supplied
      const normalizedGstin = gstin && String(gstin).trim() ? String(gstin).trim().toUpperCase() : null;
      if (normalizedGstin && !GSTIN_REGEX.test(normalizedGstin)) {
        res.status(400).json({
          success: false,
          message: 'GSTIN must be a valid 15-character tax identifier (e.g. 27AAACS1234F1Z9)',
        });
        return;
      }

      // 5. Validate PIN Code if supplied
      const cleanPostalCode = postalCode && String(postalCode).trim() ? String(postalCode).trim() : null;
      if (cleanPostalCode && !PINCODE_REGEX.test(cleanPostalCode)) {
        res.status(400).json({ success: false, message: 'PIN code must be exactly 6 digits' });
        return;
      }

      // 6. Validate non-negative credit limit
      const parsedCreditLimit = creditLimit !== undefined && creditLimit !== '' ? Number(creditLimit) : 0;
      if (isNaN(parsedCreditLimit) || parsedCreditLimit < 0) {
        res.status(400).json({ success: false, message: 'Credit limit must be a non-negative amount' });
        return;
      }

      // 7. Strict Duplicate GSTIN check (never allowed)
      if (normalizedGstin) {
        const existingGstin = await prisma.client.findFirst({
          where: { gstin: { equals: normalizedGstin, mode: 'insensitive' } },
          select: { id: true, clientId: true, companyName: true, gstin: true },
        });
        if (existingGstin) {
          res.status(409).json({
            success: false,
            isDuplicateGstin: true,
            duplicateClient: existingGstin,
            message: `Duplicate GSTIN rejected: GSTIN ${normalizedGstin} is already registered to ${existingGstin.companyName} (${existingGstin.clientId}).`,
          });
          return;
        }
      }

      // 8. Duplicate Phone / Email check with warning
      const phone10 = cleanPhone.slice(-10);
      const existingContact = await prisma.client.findFirst({
        where: {
          OR: [
            { phone: { contains: phone10 } },
            { whatsappNumber: { contains: phone10 } },
            { email: { equals: cleanEmail, mode: 'insensitive' } },
          ],
        },
        select: { id: true, clientId: true, companyName: true, contactPerson: true, phone: true, email: true },
      });

      if (existingContact && !allowDuplicate) {
        res.status(409).json({
          success: false,
          isDuplicate: true,
          duplicateClient: existingContact,
          message: `A client with this phone or email already exists (${existingContact.clientId} - ${existingContact.companyName}).`,
        });
        return;
      }

      // 9. Role-Based Account Manager assignment
      let finalAssignedToId = req.user!.userId;
      if (req.user?.role !== Role.EMPLOYEE && assignedToId) {
        const targetEmployee = await prisma.user.findFirst({
          where: { id: assignedToId, isActive: true, role: { not: Role.CLIENT } },
          select: { id: true, name: true },
        });
        if (!targetEmployee) {
          res.status(400).json({ success: false, message: 'Selected Account Manager is invalid or inactive' });
          return;
        }
        finalAssignedToId = targetEmployee.id;
      }

      // 10. WhatsApp & Shipping Address defaults
      const trimmedWhatsApp = whatsappNumber && String(whatsappNumber).trim() ? String(whatsappNumber).trim() : null;
      const finalWhatsApp = trimmedWhatsApp || (usePrimaryForWhatsApp ? cleanPhone : null);
      const finalBillingAddress = billingAddress?.trim() || null;
      const finalShippingAddress = sameAsBilling
        ? finalBillingAddress
        : shippingAddress?.trim() || null;

      // Validate status
      const allowedStatuses: ClientStatus[] = [
        ClientStatus.ACTIVE,
        ClientStatus.ONBOARDING,
        ClientStatus.PROJECT_ONGOING,
        ClientStatus.COMPLETED,
        ClientStatus.INACTIVE,
        ClientStatus.ON_HOLD,
      ];
      const finalStatus = status && allowedStatuses.includes(status as ClientStatus)
        ? (status as ClientStatus)
        : ClientStatus.ACTIVE;

      const clientId = await generateEntityId('CLIENT');

      const client = await prisma.client.create({
        data: {
          clientId,
          companyName: companyName.trim(),
          clientType: clientType || 'B2B',
          industryName: industryName?.trim() || null,
          contactPerson: contactPerson.trim(),
          designation: designation?.trim() || null,
          phone: cleanPhone,
          whatsappNumber: finalWhatsApp,
          alternatePhone: alternatePhone?.trim() || null,
          email: cleanEmail,
          website: website?.trim() || null,
          billingAddress: finalBillingAddress,
          shippingAddress: finalShippingAddress,
          city: city?.trim() || null,
          state: state?.trim() || 'Maharashtra',
          country: country?.trim() || 'India',
          postalCode: cleanPostalCode,
          gstin: normalizedGstin,
          panNumber: panNumber?.trim().toUpperCase() || null,
          paymentTerms: paymentTerms || '15 Days',
          creditLimit: parsedCreditLimit,
          preferredPaymentMode: preferredPaymentMode || null,
          status: finalStatus,
          notes: notes?.trim() || null,
          assignedToId: finalAssignedToId,
          createdById: req.user!.userId,
        },
        include: {
          assignedTo: { select: { id: true, name: true, employeeId: true } },
        },
      });

      // Record activity timeline entry
      const activityId = await generateEntityId('ACTIVITY');
      await prisma.activity.create({
        data: {
          activityId,
          type: 'CLIENT_CREATED',
          summary: `Client account ${clientId} registered for ${client.companyName}`,
          details: `Registered by ${req.user!.name} (${req.user!.role.replace('_', ' ')}). Account Manager: ${client.assignedTo?.name || req.user!.name}.`,
          clientId: client.id,
          userId: req.user!.userId,
        },
      });

      await logAudit(req, 'CREATE', 'CLIENT', client.id, null, {
        clientId,
        companyName: client.companyName,
        email: client.email,
        gstin: client.gstin,
        assignedToId: client.assignedToId,
      });

      res.status(201).json({
        success: true,
        message: `Client created with ID ${clientId}`,
        data: client,
      });
    } catch (error: any) {
      console.error('Create client error:', error);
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

      if (req.user?.role === Role.EMPLOYEE && existing.assignedToId !== req.user.userId) {
        res.status(403).json({ success: false, message: 'Access denied: You are not authorized to edit this client account' });
        return;
      }

      const {
        companyName,
        clientType,
        industryName,
        website,
        gstin,
        contactPerson,
        designation,
        phone,
        whatsappNumber,
        alternatePhone,
        email,
        billingAddress,
        shippingAddress,
        sameAsBilling,
        city,
        state,
        country,
        postalCode,
        panNumber,
        paymentTerms,
        creditLimit,
        preferredPaymentMode,
        status,
        notes,
        assignedToId,
      } = req.body;

      // Validate phone / email / gstin / postalCode / creditLimit if provided
      let finalPhone = existing.phone;
      if (phone !== undefined) {
        const cleanPhone = String(phone).replace(/[\s-]/g, '');
        if (!INDIAN_PHONE_REGEX.test(cleanPhone)) {
          res.status(400).json({ success: false, message: 'Please enter a valid 10-digit Indian mobile number' });
          return;
        }
        finalPhone = cleanPhone;
      }

      let finalEmail = existing.email;
      if (email !== undefined) {
        const cleanEmail = String(email).trim().toLowerCase();
        if (!EMAIL_REGEX.test(cleanEmail)) {
          res.status(400).json({ success: false, message: 'Please enter a valid email address' });
          return;
        }
        finalEmail = cleanEmail;
      }

      let finalGstin = existing.gstin;
      if (gstin !== undefined) {
        const norm = gstin && String(gstin).trim() ? String(gstin).trim().toUpperCase() : null;
        if (norm && !GSTIN_REGEX.test(norm)) {
          res.status(400).json({ success: false, message: 'GSTIN must be a valid 15-character tax identifier' });
          return;
        }
        if (norm) {
          const dupGstin = await prisma.client.findFirst({
            where: { id: { not: id }, gstin: { equals: norm, mode: 'insensitive' } },
            select: { clientId: true, companyName: true },
          });
          if (dupGstin) {
            res.status(409).json({
              success: false,
              message: `GSTIN ${norm} is already assigned to ${dupGstin.companyName} (${dupGstin.clientId})`,
            });
            return;
          }
        }
        finalGstin = norm;
      }

      let finalPostalCode = existing.postalCode;
      if (postalCode !== undefined) {
        const cleanPin = postalCode && String(postalCode).trim() ? String(postalCode).trim() : null;
        if (cleanPin && !PINCODE_REGEX.test(cleanPin)) {
          res.status(400).json({ success: false, message: 'PIN code must be exactly 6 digits' });
          return;
        }
        finalPostalCode = cleanPin;
      }

      let finalCreditLimit = existing.creditLimit;
      if (creditLimit !== undefined) {
        const parsedCL = creditLimit !== '' && creditLimit !== null ? Number(creditLimit) : 0;
        if (isNaN(parsedCL) || parsedCL < 0) {
          res.status(400).json({ success: false, message: 'Credit limit must be a non-negative amount' });
          return;
        }
        finalCreditLimit = parsedCL;
      }

      // Role-based Account Manager update lock
      let finalAssignedToId = existing.assignedToId;
      if (req.user?.role !== Role.EMPLOYEE && assignedToId !== undefined && assignedToId !== existing.assignedToId) {
        if (assignedToId) {
          const targetEmp = await prisma.user.findFirst({
            where: { id: assignedToId, isActive: true, role: { not: Role.CLIENT } },
          });
          if (!targetEmp) {
            res.status(400).json({ success: false, message: 'Target Account Manager is invalid or inactive' });
            return;
          }
          finalAssignedToId = targetEmp.id;
        }
      }

      const finalBilling = billingAddress !== undefined ? (billingAddress?.trim() || null) : existing.billingAddress;
      const finalShipping = sameAsBilling
        ? finalBilling
        : shippingAddress !== undefined
        ? (shippingAddress?.trim() || null)
        : existing.shippingAddress;

      const updated = await prisma.client.update({
        where: { id },
        data: {
          companyName: companyName !== undefined ? companyName.trim() : existing.companyName,
          clientType: clientType !== undefined ? clientType : existing.clientType,
          industryName: industryName !== undefined ? (industryName?.trim() || null) : existing.industryName,
          contactPerson: contactPerson !== undefined ? contactPerson.trim() : existing.contactPerson,
          designation: designation !== undefined ? (designation?.trim() || null) : existing.designation,
          phone: finalPhone,
          whatsappNumber: whatsappNumber !== undefined ? (whatsappNumber?.trim() || null) : existing.whatsappNumber,
          alternatePhone: alternatePhone !== undefined ? (alternatePhone?.trim() || null) : existing.alternatePhone,
          email: finalEmail,
          website: website !== undefined ? (website?.trim() || null) : existing.website,
          billingAddress: finalBilling,
          shippingAddress: finalShipping,
          city: city !== undefined ? (city?.trim() || null) : existing.city,
          state: state !== undefined ? (state?.trim() || null) : existing.state,
          country: country !== undefined ? (country?.trim() || 'India') : existing.country,
          postalCode: finalPostalCode,
          gstin: finalGstin,
          panNumber: panNumber !== undefined ? (panNumber?.trim().toUpperCase() || null) : existing.panNumber,
          paymentTerms: paymentTerms !== undefined ? paymentTerms : existing.paymentTerms,
          creditLimit: finalCreditLimit,
          preferredPaymentMode: preferredPaymentMode !== undefined ? (preferredPaymentMode || null) : existing.preferredPaymentMode,
          status: status !== undefined ? (status as ClientStatus) : existing.status,
          notes: notes !== undefined ? (notes?.trim() || null) : existing.notes,
          assignedToId: finalAssignedToId,
        },
        include: {
          assignedTo: { select: { id: true, name: true, employeeId: true } },
        },
      });

      // Sync linked portal user active state if client status changed
      if (updated.userId && status !== undefined && status !== existing.status) {
        const shouldBeActive = updated.status !== ClientStatus.INACTIVE;
        await prisma.user.update({
          where: { id: updated.userId },
          data: { isActive: shouldBeActive },
        });
        if (!shouldBeActive) {
          await prisma.refreshToken.updateMany({
            where: { userId: updated.userId, revoked: false },
            data: { revoked: true },
          });
        }
      }

      // Record modification activity
      const activityId = await generateEntityId('ACTIVITY');
      await prisma.activity.create({
        data: {
          activityId,
          type: 'CLIENT_UPDATED',
          summary: `Client account ${existing.clientId} details updated`,
          details: `Updated by ${req.user!.name} (${req.user!.role.replace('_', ' ')}). Status: ${updated.status}.`,
          clientId: id,
          userId: req.user!.userId,
        },
      });

      await logAudit(req, 'UPDATE', 'CLIENT', id, existing, updated);

      res.json({ success: true, message: 'Client updated successfully', data: updated });
    } catch (error: any) {
      console.error('Update client error:', error);
      res.status(500).json({ success: false, message: 'Failed to update client' });
    }
  }

  static async createPortalAccount(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (req.user?.role !== Role.SUPER_ADMIN) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin can provision Client Portal accounts',
        });
        return;
      }

      const { id } = req.params;
      const { email, password } = req.body;

      const client = await prisma.client.findUnique({ where: { id }, include: { user: true } });
      if (!client) {
        res.status(404).json({ success: false, message: 'Client not found' });
        return;
      }

      if (client.userId && client.user) {
        res.status(400).json({ success: false, message: 'Portal account already exists for this client' });
        return;
      }

      if (typeof password !== 'string' || password.trim().length < 8) {
        res.status(400).json({
          success: false,
          message: 'Password is required and must be at least 8 characters long',
        });
        return;
      }

      const rawEmail = typeof email === 'string' && email.trim() ? email : client.email;
      const normalizedEmail = rawEmail.trim().toLowerCase();

      if (!EMAIL_REGEX.test(normalizedEmail)) {
        res.status(400).json({
          success: false,
          message: 'Please provide a valid login email address',
        });
        return;
      }

      const existingUser = await prisma.user.findFirst({
        where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
      });
      if (existingUser) {
        res.status(409).json({
          success: false,
          message: 'An account with this login email already exists. Please use a different login email.',
        });
        return;
      }

      const passwordHash = await AuthService.hashPassword(password);
      const isActive = client.status !== ClientStatus.INACTIVE;

      const portalUser = await prisma.$transaction(async (tx) => {
        const createdUser = await tx.user.create({
          data: {
            email: normalizedEmail,
            name: `${client.companyName} (${client.contactPerson})`,
            role: Role.CLIENT,
            phone: client.phone,
            passwordHash,
            isActive,
            isEmailVerified: true,
          },
        });

        await tx.client.update({
          where: { id: client.id },
          data: { userId: createdUser.id },
        });

        return createdUser;
      });

      const activityId = await generateEntityId('ACTIVITY');
      await prisma.activity.create({
        data: {
          activityId,
          type: 'PORTAL_PROVISIONED',
          summary: `Client Portal account provisioned for ${client.clientId}`,
          details: `Login email ${normalizedEmail} created by ${req.user!.name}.`,
          clientId: client.id,
          userId: req.user!.userId,
        },
      });

      await logAudit(req, 'CREATE_PORTAL_ACCOUNT', 'CLIENT', client.id, null, {
        portalUserId: portalUser.id,
        email: normalizedEmail,
        isActive,
      });

      res.status(201).json({
        success: true,
        message: 'Client Portal account successfully provisioned',
        data: {
          id: portalUser.id,
          email: portalUser.email,
          role: portalUser.role,
          isActive: portalUser.isActive,
          clientId: client.id,
          clientCode: client.clientId,
        },
      });
    } catch (error: any) {
      console.error('Create portal account error:', error);
      res.status(500).json({ success: false, message: 'Failed to create portal account' });
    }
  }

  static async togglePortalStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (req.user?.role !== Role.SUPER_ADMIN) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin can activate or deactivate Client Portal access',
        });
        return;
      }

      const { id } = req.params;
      const { isActive } = req.body;

      if (typeof isActive !== 'boolean') {
        res.status(400).json({ success: false, message: 'isActive boolean flag is required' });
        return;
      }

      const client = await prisma.client.findUnique({ where: { id }, include: { user: true } });
      if (!client) {
        res.status(404).json({ success: false, message: 'Client account not found' });
        return;
      }
      if (!client.userId || !client.user || client.user.id !== client.userId) {
        res.status(404).json({ success: false, message: 'No Client Portal user is linked to this client account' });
        return;
      }
      if (client.user.role !== Role.CLIENT) {
        res.status(403).json({ success: false, message: 'Linked user is not a Client Portal account' });
        return;
      }

      if (isActive && client.status === ClientStatus.INACTIVE) {
        res.status(400).json({
          success: false,
          message: 'Cannot activate portal login while the client account status is INACTIVE. Update client status first.',
        });
        return;
      }

      const updatedUser = await prisma.user.update({
        where: { id: client.user.id },
        data: { isActive },
        select: { id: true, email: true, isActive: true, role: true },
      });

      if (!isActive) {
        await prisma.refreshToken.updateMany({
          where: { userId: client.user.id, revoked: false },
          data: { revoked: true },
        });
      }

      await logAudit(
        req,
        'TOGGLE_PORTAL_STATUS',
        'CLIENT',
        client.id,
        { isActive: client.user.isActive },
        { isActive: updatedUser.isActive }
      );

      res.json({
        success: true,
        message: `Client Portal access ${isActive ? 'activated' : 'deactivated'} successfully`,
        data: updatedUser,
      });
    } catch (error: any) {
      console.error('Toggle portal status error:', error);
      res.status(500).json({ success: false, message: 'Failed to update portal status' });
    }
  }

  static async resetPortalPassword(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (req.user?.role !== Role.SUPER_ADMIN) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only Super Admin can reset Client Portal passwords',
        });
        return;
      }

      const { id } = req.params;
      const { password } = req.body;

      if (typeof password !== 'string' || password.trim().length < 8 || password.length > 128) {
        res.status(400).json({
          success: false,
          message: 'New password is required and must be between 8 and 128 characters',
        });
        return;
      }

      const client = await prisma.client.findUnique({ where: { id }, include: { user: true } });
      if (!client) {
        res.status(404).json({ success: false, message: 'Client account not found' });
        return;
      }

      if (!client.userId || !client.user || client.user.id !== client.userId) {
        res.status(404).json({ success: false, message: 'No Client Portal user is linked to this client account' });
        return;
      }

      if (client.user.role !== Role.CLIENT) {
        res.status(403).json({ success: false, message: 'Linked account does not have the CLIENT portal role' });
        return;
      }

      const passwordHash = await AuthService.hashPassword(password);
      const updatedUser = await prisma.user.update({
        where: { id: client.user.id },
        data: { passwordHash },
        select: { id: true, email: true, role: true, isActive: true },
      });

      if (!updatedUser || updatedUser.id !== client.user.id) {
        res.status(500).json({ success: false, message: 'Failed to confirm portal password update' });
        return;
      }

      await prisma.refreshToken.updateMany({
        where: { userId: updatedUser.id, revoked: false },
        data: { revoked: true },
      });

      const activityId = await generateEntityId('ACTIVITY');
      await prisma.activity.create({
        data: {
          activityId,
          type: 'PORTAL_PASSWORD_RESET',
          summary: `Client Portal password reset for ${client.clientId}`,
          details: `Portal password updated by ${req.user!.name}.`,
          clientId: client.id,
          userId: req.user!.userId,
        },
      });

      await logAudit(req, 'RESET_PORTAL_PASSWORD', 'CLIENT', client.id, null, {
        portalUserId: updatedUser.id,
        email: updatedUser.email,
      });

      res.json({
        success: true,
        message: 'Client Portal password reset successfully',
        data: {
          userId: updatedUser.id,
          clientId: client.id,
          clientCode: client.clientId,
          email: updatedUser.email,
        },
      });
    } catch (error: any) {
      console.error('Reset portal password error:', error);
      res.status(500).json({ success: false, message: error?.message || 'Failed to reset portal password' });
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
      const where = await ClientController.buildClientFilterWhere(req);
      const clients = await prisma.client.findMany({
        where,
        include: { assignedTo: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
      });

      const columns = [
        { header: 'Client ID', key: 'clientId' },
        { header: 'Company Name', key: 'companyName' },
        { header: 'Client Type', key: 'clientType' },
        { header: 'Industry', key: 'industryName' },
        { header: 'Contact Person', key: 'contactPerson' },
        { header: 'Designation', key: 'designation' },
        { header: 'Phone', key: 'phone' },
        { header: 'WhatsApp', key: 'whatsappNumber' },
        { header: 'Email', key: 'email' },
        { header: 'City', key: 'city' },
        { header: 'State', key: 'state' },
        { header: 'PIN Code', key: 'postalCode' },
        { header: 'GSTIN', key: 'gstin' },
        { header: 'Payment Terms', key: 'paymentTerms' },
        { header: 'Credit Limit', key: 'creditLimit' },
        { header: 'Status', key: 'status' },
        { header: 'Account Manager', key: 'accountManagerName' },
        { header: 'Date Added', key: 'createdAt' },
      ];

      const formattedClients = clients.map((c: any) => ({
        ...c,
        accountManagerName: c.assignedTo?.name || 'Unassigned',
      }));

      const format = (req.query.format as string || 'xlsx').toLowerCase();
      if (format === 'csv') {
        const formattedData = formattedClients.map((item: any) => {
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

      const excelBuffer = ExcelService.exportToExcel('CodesSeven Clients', columns, formattedClients);

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=CodesSeven_Clients_${Date.now()}.xlsx`);
      res.send(excelBuffer);
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to export clients' });
    }
  }

  static async listProfileChangeRequests(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const requests = await prisma.clientProfileChangeRequest.findMany({
        where: id === 'all' ? {} : { clientId: id },
        include: {
          client: { select: { id: true, clientId: true, companyName: true } },
          requestedBy: { select: { id: true, name: true, email: true } },
          reviewedBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      res.json({ success: true, data: requests });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve profile change requests' });
    }
  }

  static async reviewProfileChangeRequest(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { requestId } = req.params;
      const action = String(req.body?.action || '').toUpperCase();
      const comments = typeof req.body?.comments === 'string' ? req.body.comments.trim() : '';

      if (action !== 'APPROVE' && action !== 'REJECT') {
        res.status(400).json({ success: false, message: 'Action must be APPROVE or REJECT' });
        return;
      }

      const existing = await prisma.clientProfileChangeRequest.findUnique({
        where: { id: requestId },
        include: { client: true },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Profile change request not found' });
        return;
      }

      if (existing.status !== ApprovalStatus.SUBMITTED) {
        res.status(400).json({ success: false, message: 'Change request has already been reviewed' });
        return;
      }

      const nextStatus = action === 'APPROVE' ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED;
      const changesObj =
        existing.requestedChanges && typeof existing.requestedChanges === 'object'
          ? (existing.requestedChanges as Record<string, unknown>)
          : {};

      const allowedLegalFields = [
        'companyName',
        'gstin',
        'panNumber',
        'billingAddress',
        'city',
        'state',
        'postalCode',
        'country',
      ];
      const sanitizedUpdate: Record<string, unknown> = {};
      for (const field of allowedLegalFields) {
        if (changesObj[field] !== undefined) {
          sanitizedUpdate[field] = changesObj[field];
        }
      }

      const updatedReq = await prisma.$transaction(async (tx) => {
        if (action === 'APPROVE' && Object.keys(sanitizedUpdate).length > 0) {
          await tx.client.update({
            where: { id: existing.clientId },
            data: sanitizedUpdate,
          });
        }
        return tx.clientProfileChangeRequest.update({
          where: { id: requestId },
          data: {
            status: nextStatus,
            reviewedById: req.user!.userId,
            reviewComments: comments || null,
            reviewedAt: new Date(),
          },
        });
      });

      await logAudit(
        req,
        `CLIENT_PROFILE_CHANGE_${action}`,
        'CLIENT',
        existing.clientId,
        existing.previousValues,
        sanitizedUpdate
      );

      res.json({
        success: true,
        message: `Profile change request ${action === 'APPROVE' ? 'approved and applied' : 'rejected'}.`,
        data: updatedReq,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to review profile change request' });
    }
  }
}
