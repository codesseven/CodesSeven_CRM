import { Response } from 'express';
import path from 'path';
import fs from 'fs';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { getRecordScopeFilter } from '../middleware/rbacMiddleware';
import { PDFService } from '../services/pdfService';
import { SettingsService } from '../services/settingsService';
import { EmailService } from '../services/emailService';
import { WhatsAppService } from '../services/whatsappService';
import { logAudit } from '../middleware/auditMiddleware';
import { ApprovalStatus, DocumentStatus, Role, InvoiceStatus } from '@prisma/client';

export class QuotationController {
  /**
   * Helper: Determine Intra vs Inter-state supply
   * CodesSeven is in Maharashtra (Code 27). If customer GSTIN starts with 27 or State is Maharashtra -> Intra-state
   */
  private static determineInterState(clientOrLead: any, explicitFlag?: boolean): boolean {
    if (explicitFlag !== undefined && explicitFlag !== null) {
      return Boolean(explicitFlag);
    }
    if (!clientOrLead) return false;
    const gstin = (clientOrLead.gstin || '').trim();
    if (gstin.length >= 2) {
      return !gstin.startsWith('27');
    }
    const state = (clientOrLead.billingAddress || clientOrLead.city || clientOrLead.state || '').toLowerCase();
    if (state.includes('maharashtra') || state.includes('pune') || state.includes('mumbai') || state.includes('nagpur') || state.includes('nashik')) {
      return false;
    }
    return false; // Default intra-state MH
  }

  /**
   * 1. List Quotations with Advanced Filtering & Search
   */
  static async listQuotations(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        status,
        approvalStatus,
        leadId,
        clientId,
        search,
        employeeId,
        startDate,
        endDate,
        minAmount,
        maxAmount,
        expired,
      } = req.query;

      const scopeFilter = getRecordScopeFilter(req);
      const where: any = { ...scopeFilter };

      if (status) where.status = status as DocumentStatus;
      if (approvalStatus) where.approvalStatus = approvalStatus as ApprovalStatus;
      if (leadId) where.leadId = String(leadId);
      if (clientId) where.clientId = String(clientId);
      if (employeeId) where.createdById = String(employeeId);

      // Search across Quotation ID, Title, Client/Lead Company Name
      if (search) {
        const queryStr = String(search).trim();
        where.OR = [
          { quotationId: { contains: queryStr, mode: 'insensitive' } },
          { title: { contains: queryStr, mode: 'insensitive' } },
          { client: { companyName: { contains: queryStr, mode: 'insensitive' } } },
          { lead: { companyName: { contains: queryStr, mode: 'insensitive' } } },
        ];
      }

      // Date Range Filter
      if (startDate || endDate) {
        where.createdAt = {};
        if (startDate) where.createdAt.gte = new Date(String(startDate));
        if (endDate) {
          const eDate = new Date(String(endDate));
          eDate.setHours(23, 59, 59, 999);
          where.createdAt.lte = eDate;
        }
      }

      // Amount Range Filter
      if (minAmount || maxAmount) {
        where.totalAmount = {};
        if (minAmount) where.totalAmount.gte = parseFloat(String(minAmount)) || 0;
        if (maxAmount) where.totalAmount.lte = parseFloat(String(maxAmount)) || 0;
      }

      // Expired Filter
      if (expired === 'true') {
        where.validUntil = { lt: new Date() };
        where.status = { notIn: [DocumentStatus.ACCEPTED, DocumentStatus.REJECTED] };
      }

      const quotations = await prisma.quotation.findMany({
        where,
        include: {
          lead: { select: { id: true, leadId: true, companyName: true, contactPerson: true, phone: true, email: true, city: true } },
          client: { select: { id: true, clientId: true, companyName: true, contactPerson: true, phone: true, email: true, city: true, gstin: true, billingAddress: true } },
          createdBy: { select: { id: true, name: true, employeeId: true } },
          approvedBy: { select: { id: true, name: true } },
          items: { orderBy: { itemOrder: 'asc' } },
          approvalLogs: { orderBy: { createdAt: 'desc' } },
          revisions: {
            select: { id: true, version: true, createdAt: true, revisionRemarks: true },
            orderBy: { version: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ success: true, count: quotations.length, data: quotations });
    } catch (error: any) {
      console.error('List quotations error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve quotations' });
    }
  }

  /**
   * 2. Get Quotation by ID (including Revisions, Logs & Items)
   */
  static async getQuotationById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const quote = await prisma.quotation.findUnique({
        where: { id },
        include: {
          lead: true,
          client: true,
          proposal: true,
          items: { orderBy: { itemOrder: 'asc' } },
          createdBy: { select: { id: true, name: true, email: true, employeeId: true } },
          approvedBy: { select: { id: true, name: true, email: true } },
          approvalLogs: {
            include: {
              reviewer: { select: { id: true, name: true } },
              requestedBy: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: 'desc' },
          },
          revisions: {
            include: { modifiedBy: { select: { id: true, name: true } } },
            orderBy: { version: 'desc' },
          },
          communicationLogs: { orderBy: { createdAt: 'desc' } },
        },
      });

      if (!quote) {
        res.status(404).json({ success: false, message: 'Quotation not found' });
        return;
      }

      res.json({ success: true, data: quote });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve quotation' });
    }
  }

  /**
   * 3. Create New Quotation
   */
  static async createQuotation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        title,
        proposalId,
        leadId,
        clientId,
        items,
        discountAmount = 0,
        additionalCharges = 0,
        additionalChargesRemarks,
        isInterState,
        taxRate,
        templateName = 'PREMIUM_BUSINESS',
        notes,
        termsAndConditions,
        quotationDate,
        validUntil,
      } = req.body;

      if (!title || (!leadId && !clientId) || !Array.isArray(items) || items.length === 0) {
        res.status(400).json({ success: false, message: 'Quotation title, client/lead and at least one item are required' });
        return;
      }

      // Check Place of Supply if not explicitly specified
      let customerInfo: any = null;
      if (clientId) {
        customerInfo = await prisma.client.findUnique({ where: { id: clientId } });
      } else if (leadId) {
        customerInfo = await prisma.lead.findUnique({ where: { id: leadId } });
      }

      const interStateComputed = QuotationController.determineInterState(customerInfo, isInterState);

      const defaultGstRate = await SettingsService.getDefaultGstRate();
      const effectiveTaxRate = taxRate !== undefined && taxRate !== null && taxRate !== '' ? parseFloat(taxRate) : defaultGstRate;
      const taxRateNum = Number.isFinite(effectiveTaxRate) ? effectiveTaxRate : defaultGstRate;

      // Line Items calculation
      let subtotal = 0;
      let totalItemDiscounts = 0;

      const formattedItems = items.map((it: any, idx: number) => {
        const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
        const price = Math.max(0, parseFloat(it.unitPrice) || 0);
        const itemDisc = Math.max(0, parseFloat(it.discount) || 0);
        const itemTax = parseFloat(it.taxRate) || taxRateNum;
        const lineGross = qty * price;
        const lineNet = Math.max(0, lineGross - itemDisc);

        subtotal += lineGross;
        totalItemDiscounts += itemDisc;

        return {
          itemOrder: idx + 1,
          title: it.title || 'Service Item',
          description: it.description || null,
          quantity: qty,
          unitPrice: price,
          discount: itemDisc,
          taxRate: itemTax,
          amount: lineNet,
        };
      });

      // Overall discount & additional charges
      const overallDiscount = Math.max(0, parseFloat(discountAmount) || 0);
      const totalDiscount = totalItemDiscounts + overallDiscount;
      const addCharges = Math.max(0, parseFloat(additionalCharges) || 0);

      const taxableValue = Math.max(0, subtotal - totalDiscount + addCharges);
      const totalTax = Math.round(((taxableValue * taxRateNum) / 100) * 100) / 100;

      let cgstAmount = 0;
      let sgstAmount = 0;
      let igstAmount = 0;

      if (interStateComputed) {
        igstAmount = totalTax;
      } else {
        cgstAmount = Math.round((totalTax / 2) * 100) / 100;
        sgstAmount = Math.round((totalTax - cgstAmount) * 100) / 100;
      }

      const totalAmount = Math.round((taxableValue + totalTax) * 100) / 100;
      const quotationId = await generateEntityId('QUOTATION');

      const quotation = await prisma.quotation.create({
        data: {
          quotationId,
          title,
          proposalId: proposalId || null,
          leadId: leadId || null,
          clientId: clientId || null,
          subtotal,
          discountAmount: totalDiscount,
          additionalCharges: addCharges,
          additionalChargesRemarks: additionalChargesRemarks || null,
          taxRate: taxRateNum,
          cgstAmount,
          sgstAmount,
          igstAmount,
          isInterState: interStateComputed,
          totalAmount,
          templateName: templateName || 'PREMIUM_BUSINESS',
          notes: notes || null,
          termsAndConditions: termsAndConditions || '1. 50% advance along with work order confirmation.\n2. 50% upon deployment and client sign-off.\n3. Quotation validity: 15 days from issue date.\n4. Taxes extra as applicable under Indian GST laws.',
          quotationDate: quotationDate ? new Date(quotationDate) : new Date(),
          validUntil: validUntil ? new Date(validUntil) : new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
          status: DocumentStatus.DRAFT,
          approvalStatus: ApprovalStatus.DRAFT,
          createdById: req.user!.userId,
          assignedToId: req.user!.userId,
          items: {
            create: formattedItems,
          },
        },
        include: { items: true, lead: true, client: true },
      });

      await logAudit(req, 'CREATE', 'QUOTATION', quotation.id, null, { quotationId, totalAmount });

      res.status(201).json({
        success: true,
        message: `Quotation created successfully with ID ${quotationId}`,
        data: quotation,
      });
    } catch (error: any) {
      console.error('Create quotation error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to create quotation' });
    }
  }

  /**
   * 4. Update Existing Quotation (Auto-archives revision if already approved or sent)
   */
  static async updateQuotation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const {
        title,
        items,
        discountAmount = 0,
        additionalCharges = 0,
        additionalChargesRemarks,
        isInterState,
        taxRate = 18,
        templateName,
        notes,
        termsAndConditions,
        validUntil,
        revisionRemarks,
      } = req.body;

      const existing = await prisma.quotation.findUnique({
        where: { id },
        include: { items: true },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Quotation not found' });
        return;
      }

      // If already converted to invoice, forbid editing
      if (existing.convertedInvoiceId) {
        res.status(400).json({
          success: false,
          message: 'Cannot modify quotation because it has already been converted into an Invoice.',
        });
        return;
      }

      // If quotation is already APPROVED or SENT, snapshot previous version into QuotationRevision
      let newVersion = existing.version;
      const shouldArchiveRevision =
        existing.approvalStatus === ApprovalStatus.APPROVED ||
        existing.status === DocumentStatus.SENT ||
        existing.status === DocumentStatus.ACCEPTED;

      if (shouldArchiveRevision) {
        await prisma.quotationRevision.create({
          data: {
            quotationId: existing.id,
            version: existing.version,
            title: existing.title,
            subtotal: existing.subtotal,
            discountAmount: existing.discountAmount,
            taxRate: existing.taxRate,
            cgstAmount: existing.cgstAmount,
            sgstAmount: existing.sgstAmount,
            igstAmount: existing.igstAmount,
            additionalCharges: existing.additionalCharges,
            totalAmount: existing.totalAmount,
            isInterState: existing.isInterState,
            itemsData: existing.items,
            termsAndConditions: existing.termsAndConditions,
            notes: existing.notes,
            templateName: existing.templateName,
            validUntil: existing.validUntil,
            modifiedById: req.user!.userId,
            revisionRemarks: revisionRemarks || `Archived upon updating issued quotation v${existing.version}`,
          },
        });
        newVersion = existing.version + 1;
      }

      // Recalculate Items & Totals
      const taxRateNum =
        taxRate !== undefined && taxRate !== null && taxRate !== ''
          ? parseFloat(taxRate)
          : existing.taxRate ?? (await SettingsService.getDefaultGstRate());

      let subtotal = 0;
      let totalItemDiscounts = 0;

      const formattedItems = (items || []).map((it: any, idx: number) => {
        const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
        const price = Math.max(0, parseFloat(it.unitPrice) || 0);
        const itemDisc = Math.max(0, parseFloat(it.discount) || 0);
        const itemTax = parseFloat(it.taxRate) || taxRateNum;
        const lineGross = qty * price;
        const lineNet = Math.max(0, lineGross - itemDisc);

        subtotal += lineGross;
        totalItemDiscounts += itemDisc;

        return {
          itemOrder: idx + 1,
          title: it.title || 'Service Item',
          description: it.description || null,
          quantity: qty,
          unitPrice: price,
          discount: itemDisc,
          taxRate: itemTax,
          amount: lineNet,
        };
      });

      const overallDiscount = Math.max(0, parseFloat(discountAmount) || 0);
      const totalDiscount = totalItemDiscounts + overallDiscount;
      const addCharges = Math.max(0, parseFloat(additionalCharges) || 0);
      const taxableValue = Math.max(0, subtotal - totalDiscount + addCharges);
      const totalTax = Math.round(((taxableValue * taxRateNum) / 100) * 100) / 100;

      const interStateVal = isInterState !== undefined ? Boolean(isInterState) : existing.isInterState;
      let cgstAmount = 0;
      let sgstAmount = 0;
      let igstAmount = 0;

      if (interStateVal) {
        igstAmount = totalTax;
      } else {
        cgstAmount = Math.round((totalTax / 2) * 100) / 100;
        sgstAmount = Math.round((totalTax - cgstAmount) * 100) / 100;
      }

      const totalAmount = Math.round((taxableValue + totalTax) * 100) / 100;

      // Delete old items and insert fresh items
      await prisma.quotationItem.deleteMany({ where: { quotationId: id } });

      const updated = await prisma.quotation.update({
        where: { id },
        data: {
          title: title || existing.title,
          version: newVersion,
          subtotal,
          discountAmount: totalDiscount,
          additionalCharges: addCharges,
          additionalChargesRemarks: additionalChargesRemarks !== undefined ? additionalChargesRemarks : existing.additionalChargesRemarks,
          taxRate: taxRateNum,
          cgstAmount,
          sgstAmount,
          igstAmount,
          isInterState: interStateVal,
          totalAmount,
          templateName: templateName || existing.templateName,
          notes: notes !== undefined ? notes : existing.notes,
          termsAndConditions: termsAndConditions || existing.termsAndConditions,
          validUntil: validUntil ? new Date(validUntil) : existing.validUntil,
          status: shouldArchiveRevision ? DocumentStatus.DRAFT : existing.status,
          approvalStatus: shouldArchiveRevision ? ApprovalStatus.DRAFT : existing.approvalStatus,
          items: {
            create: formattedItems,
          },
        },
        include: { items: true, lead: true, client: true },
      });

      await logAudit(req, 'UPDATE', 'QUOTATION', id, null, { newVersion, totalAmount });

      res.json({
        success: true,
        message: shouldArchiveRevision
          ? `Quotation updated and bumped to version ${newVersion}. Previous v${existing.version} archived.`
          : 'Quotation updated successfully',
        data: updated,
      });
    } catch (error: any) {
      console.error('Update quotation error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to update quotation' });
    }
  }

  /**
   * 5. Explicit Create Revision (V1 -> V2 -> V3)
   */
  static async createRevision(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { revisionRemarks, items, discountAmount, additionalCharges, notes, termsAndConditions, validUntil, title } = req.body;

      const quotation = await prisma.quotation.findUnique({
        where: { id },
        include: { items: true },
      });

      if (!quotation) {
        res.status(404).json({ success: false, message: 'Quotation not found' });
        return;
      }

      // Snapshot current state into QuotationRevision
      await prisma.quotationRevision.create({
        data: {
          quotationId: quotation.id,
          version: quotation.version,
          title: quotation.title,
          subtotal: quotation.subtotal,
          discountAmount: quotation.discountAmount,
          taxRate: quotation.taxRate,
          cgstAmount: quotation.cgstAmount,
          sgstAmount: quotation.sgstAmount,
          igstAmount: quotation.igstAmount,
          additionalCharges: quotation.additionalCharges,
          totalAmount: quotation.totalAmount,
          isInterState: quotation.isInterState,
          itemsData: quotation.items,
          termsAndConditions: quotation.termsAndConditions,
          notes: quotation.notes,
          templateName: quotation.templateName,
          validUntil: quotation.validUntil,
          modifiedById: req.user!.userId,
          revisionRemarks: revisionRemarks || `Revision v${quotation.version} created`,
        },
      });

      // Update to next version
      const nextVersion = quotation.version + 1;
      let subtotal = 0;
      const itemsList = items || quotation.items;

      const formattedItems = itemsList.map((it: any, idx: number) => {
        const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
        const price = Math.max(0, parseFloat(it.unitPrice) || 0);
        const itemDisc = Math.max(0, parseFloat(it.discount) || 0);
        const itemTax = parseFloat(it.taxRate) || quotation.taxRate;
        const lineNet = Math.max(0, qty * price - itemDisc);
        subtotal += qty * price;
        return {
          itemOrder: idx + 1,
          title: it.title || 'Service Item',
          description: it.description || null,
          quantity: qty,
          unitPrice: price,
          discount: itemDisc,
          taxRate: itemTax,
          amount: lineNet,
        };
      });

      const disc = discountAmount !== undefined ? parseFloat(discountAmount) : quotation.discountAmount;
      const addChg = additionalCharges !== undefined ? parseFloat(additionalCharges) : quotation.additionalCharges;
      const taxableValue = Math.max(0, subtotal - disc + addChg);
      const totalTax = (taxableValue * quotation.taxRate) / 100;

      let cgstAmount = 0;
      let sgstAmount = 0;
      let igstAmount = 0;

      if (quotation.isInterState) {
        igstAmount = totalTax;
      } else {
        cgstAmount = totalTax / 2;
        sgstAmount = totalTax / 2;
      }

      const totalAmount = Math.round((taxableValue + totalTax) * 100) / 100;

      await prisma.quotationItem.deleteMany({ where: { quotationId: id } });

      const updated = await prisma.quotation.update({
        where: { id },
        data: {
          title: title || quotation.title,
          version: nextVersion,
          subtotal,
          discountAmount: disc,
          additionalCharges: addChg,
          cgstAmount,
          sgstAmount,
          igstAmount,
          totalAmount,
          notes: notes !== undefined ? notes : quotation.notes,
          termsAndConditions: termsAndConditions || quotation.termsAndConditions,
          validUntil: validUntil ? new Date(validUntil) : quotation.validUntil,
          status: DocumentStatus.DRAFT,
          approvalStatus: ApprovalStatus.DRAFT,
          items: { create: formattedItems },
        },
        include: { items: true },
      });

      res.json({
        success: true,
        message: `Quotation upgraded to revision v${nextVersion}. Previous version saved in history.`,
        data: updated,
      });
    } catch (error: any) {
      console.error('Revision error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to create revision' });
    }
  }

  /**
   * 6. Get Version History for Quotation
   */
  static async getRevisions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const revisions = await prisma.quotationRevision.findMany({
        where: { quotationId: id },
        include: {
          modifiedBy: { select: { id: true, name: true, employeeId: true } },
        },
        orderBy: { version: 'desc' },
      });

      res.json({ success: true, data: revisions });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve revision history' });
    }
  }

  /**
   * 7. Submit Quotation for Review / Approval
   */
  static async submitForApproval(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { comments } = req.body;

      const quotation = await prisma.quotation.findUnique({ where: { id } });
      if (!quotation) {
        res.status(404).json({ success: false, message: 'Quotation not found' });
        return;
      }

      const updated = await prisma.quotation.update({
        where: { id },
        data: {
          approvalStatus: ApprovalStatus.SUBMITTED,
          status: DocumentStatus.SUBMITTED,
        },
      });

      await prisma.approvalLog.create({
        data: {
          entityType: 'QUOTATION',
          entityId: id,
          quotationId: id,
          status: ApprovalStatus.SUBMITTED,
          comments: comments || 'Submitted quotation for manager review and approval',
          requestedById: req.user!.userId,
        },
      });

      res.json({ success: true, message: 'Quotation submitted for review', data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to submit quotation for review' });
    }
  }

  /**
   * 8. Review Approval (Super Admin / Admin / Sales Manager)
   */
  static async reviewApproval(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { action, comments } = req.body; // 'APPROVE' | 'REJECT' | 'REQUEST_MODIFICATION'

      if (!action || !['APPROVE', 'REJECT', 'REQUEST_MODIFICATION'].includes(action)) {
        res.status(400).json({ success: false, message: 'Valid action (APPROVE, REJECT, REQUEST_MODIFICATION) required' });
        return;
      }

      if (action === 'REJECT' && (!comments || comments.trim().length === 0)) {
        res.status(400).json({ success: false, message: 'Mandatory rejection remarks required when rejecting a quotation.' });
        return;
      }

      let newStatus: ApprovalStatus = ApprovalStatus.APPROVED;
      let docStatus: DocumentStatus = DocumentStatus.APPROVED;

      if (action === 'REJECT') {
        newStatus = ApprovalStatus.REJECTED;
        docStatus = DocumentStatus.REJECTED;
      } else if (action === 'REQUEST_MODIFICATION') {
        newStatus = ApprovalStatus.MODIFICATION_REQUESTED;
        docStatus = DocumentStatus.DRAFT;
      }

      const updated = await prisma.quotation.update({
        where: { id },
        data: {
          approvalStatus: newStatus,
          status: docStatus,
          approvedById: action === 'APPROVE' ? req.user!.userId : null,
          approvedAt: action === 'APPROVE' ? new Date() : null,
          rejectionReason: action !== 'APPROVE' ? comments : null,
        },
      });

      await prisma.approvalLog.create({
        data: {
          entityType: 'QUOTATION',
          entityId: id,
          quotationId: id,
          status: newStatus,
          comments: comments || (action === 'APPROVE' ? 'Quotation approved' : 'Modification requested'),
          requestedById: updated.createdById,
          reviewerId: req.user!.userId,
        },
      });

      await logAudit(req, `QUOTATION_${action}`, 'QUOTATION', id, null, { action, comments });

      res.json({
        success: true,
        message: `Quotation ${action.toLowerCase()} successfully`,
        data: updated,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to process quotation review' });
    }
  }

  /**
   * 9. Update Quotation Status (e.g. Mark Accepted, Viewed, Expired)
   */
  static async updateStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { status, remarks } = req.body;

      if (!status || !Object.values(DocumentStatus).includes(status)) {
        res.status(400).json({ success: false, message: 'Valid status required' });
        return;
      }

      const quotation = await prisma.quotation.findUnique({ where: { id } });
      if (!quotation) {
        res.status(404).json({ success: false, message: 'Quotation not found' });
        return;
      }

      const updateData: any = {};
      if (status === 'ACCEPTED' || status === DocumentStatus.ACCEPTED) {
        updateData.status = DocumentStatus.ACCEPTED;
      } else if (status === 'VIEWED') {
        updateData.viewedAt = new Date();
      } else if (Object.values(DocumentStatus).includes(status)) {
        updateData.status = status;
      }

      const updated = await prisma.quotation.update({
        where: { id },
        data: updateData,
      });

      await logAudit(req, 'STATUS_UPDATE', 'QUOTATION', id, null, { status, remarks });

      res.json({ success: true, message: `Quotation updated to ${status}`, data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update quotation status' });
    }
  }

  /**
   * 10. Convert Accepted Quotation to Tax Invoice (Duplicate Safe)
   */
  static async convertToInvoice(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { dueDate, notes, terms } = req.body;

      const quotation = await prisma.quotation.findUnique({
        where: { id },
        include: { items: true, client: true, lead: true },
      });

      if (!quotation) {
        res.status(404).json({ success: false, message: 'Quotation not found' });
        return;
      }

      // 1. Strict Duplicate Check
      if (quotation.convertedInvoiceId) {
        const existingInv = await prisma.invoice.findUnique({ where: { id: quotation.convertedInvoiceId } });
        res.status(400).json({
          success: false,
          message: `This quotation has already been converted to Invoice ${existingInv?.invoiceId || quotation.convertedInvoiceId}. Duplicate conversions are prevented.`,
          invoiceId: quotation.convertedInvoiceId,
        });
        return;
      }

      // 2. Ensure Client exists (promote lead if needed)
      let clientId = quotation.clientId;
      if (!clientId && quotation.leadId) {
        const lead = quotation.lead;
        if (lead) {
          const leadEmail = lead.email || `client@${lead.companyName.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`;
          const existingClient = await prisma.client.findFirst({
            where: {
              OR: [
                { email: leadEmail },
                { companyName: { equals: lead.companyName, mode: 'insensitive' } },
              ],
            },
          });

          if (existingClient) {
            clientId = existingClient.id;
          } else {
            // Auto create Client from Lead
            const newClientCode = await generateEntityId('CLIENT');
            const createdClient = await prisma.client.create({
              data: {
                clientId: newClientCode,
                companyName: lead.companyName,
                contactPerson: lead.contactPerson,
                email: leadEmail,
                phone: lead.phone,
                city: lead.city || 'Pune',
                state: lead.state || 'Maharashtra',
                originalLeadId: lead.id,
                createdById: req.user!.userId,
              },
            });
            clientId = createdClient.id;
          }
          // Link client to quotation
          await prisma.quotation.update({ where: { id }, data: { clientId } });
        }
      }

      if (!clientId) {
        res.status(400).json({
          success: false,
          message: 'Client record is required before invoice conversion. Please assign or convert lead to client.',
        });
        return;
      }

      const invoiceId = await generateEntityId('INVOICE');
      const invoiceDueDate = dueDate ? new Date(dueDate) : new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);

      // Create Invoice & InvoiceItems
      const formattedInvoiceItems = quotation.items.map((it, idx) => ({
        itemOrder: idx + 1,
        description: it.title + (it.description ? ` - ${it.description}` : ''),
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        amount: it.amount,
      }));

      const invoice = await prisma.invoice.create({
        data: {
          invoiceId,
          clientId,
          quotationId: quotation.id,
          invoiceDate: new Date(),
          dueDate: invoiceDueDate,
          subtotal: quotation.subtotal,
          discount: quotation.discountAmount,
          taxRate: quotation.taxRate,
          cgst: quotation.cgstAmount,
          sgst: quotation.sgstAmount,
          igst: quotation.igstAmount,
          isInterState: quotation.isInterState,
          totalAmount: quotation.totalAmount,
          paidAmount: 0,
          balanceAmount: quotation.totalAmount,
          status: InvoiceStatus.ISSUED,
          notes: notes || quotation.notes || 'Generated from approved Quotation ' + quotation.quotationId,
          terms: terms || quotation.termsAndConditions,
          items: {
            create: formattedInvoiceItems,
          },
        },
        include: { items: true, client: true },
      });

      // Update Quotation status & link convertedInvoiceId
      await prisma.quotation.update({
        where: { id },
        data: {
          convertedInvoiceId: invoice.id,
          status: DocumentStatus.ACCEPTED,
        },
      });

      await logAudit(req, 'CONVERT_TO_INVOICE', 'QUOTATION', id, null, { quotationId: quotation.quotationId, invoiceId });

      res.status(201).json({
        success: true,
        message: `Quotation successfully converted to Invoice ${invoiceId}`,
        data: invoice,
      });
    } catch (error: any) {
      console.error('Convert invoice error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to convert quotation to invoice' });
    }
  }

  /**
   * 11. Duplicate Quotation (Clones as new Draft V1)
   */
  static async duplicateQuotation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const original = await prisma.quotation.findUnique({
        where: { id },
        include: { items: true },
      });

      if (!original) {
        res.status(404).json({ success: false, message: 'Quotation not found' });
        return;
      }

      const newQuoteId = await generateEntityId('QUOTATION');

      const clonedItems = original.items.map((it, idx) => ({
        itemOrder: idx + 1,
        title: it.title,
        description: it.description,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        discount: it.discount,
        taxRate: it.taxRate,
        amount: it.amount,
      }));

      const cloned = await prisma.quotation.create({
        data: {
          quotationId: newQuoteId,
          title: `${original.title} (Copy)`,
          proposalId: original.proposalId,
          leadId: original.leadId,
          clientId: original.clientId,
          subtotal: original.subtotal,
          discountAmount: original.discountAmount,
          additionalCharges: original.additionalCharges,
          additionalChargesRemarks: original.additionalChargesRemarks,
          taxRate: original.taxRate,
          cgstAmount: original.cgstAmount,
          sgstAmount: original.sgstAmount,
          igstAmount: original.igstAmount,
          isInterState: original.isInterState,
          totalAmount: original.totalAmount,
          templateName: original.templateName,
          notes: original.notes,
          termsAndConditions: original.termsAndConditions,
          quotationDate: new Date(),
          validUntil: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
          status: DocumentStatus.DRAFT,
          approvalStatus: ApprovalStatus.DRAFT,
          createdById: req.user!.userId,
          assignedToId: req.user!.userId,
          items: {
            create: clonedItems,
          },
        },
        include: { items: true, client: true, lead: true },
      });

      res.status(201).json({
        success: true,
        message: `Quotation duplicated as ${newQuoteId}`,
        data: cloned,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to duplicate quotation' });
    }
  }

  /**
   * 12. Delete Quotation (With Safety Validation)
   */
  static async deleteQuotation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const quotation = await prisma.quotation.findUnique({ where: { id } });

      if (!quotation) {
        res.status(404).json({ success: false, message: 'Quotation not found' });
        return;
      }

      if (quotation.convertedInvoiceId) {
        res.status(400).json({
          success: false,
          message: 'Cannot delete quotation: an active Tax Invoice has already been issued from it.',
        });
        return;
      }

      // Non-admins cannot delete approved/accepted quotes
      const userRole = req.user!.role;
      if (
        userRole !== Role.SUPER_ADMIN &&
        userRole !== Role.ADMIN &&
        (quotation.approvalStatus === ApprovalStatus.APPROVED || quotation.status === DocumentStatus.ACCEPTED)
      ) {
        res.status(403).json({
          success: false,
          message: 'Only Administrators can delete approved or accepted quotations.',
        });
        return;
      }

      // Delete items, revisions, approval logs
      await prisma.quotationItem.deleteMany({ where: { quotationId: id } });
      await prisma.quotationRevision.deleteMany({ where: { quotationId: id } });
      await prisma.approvalLog.deleteMany({ where: { quotationId: id } });
      await prisma.quotation.delete({ where: { id } });

      await logAudit(req, 'DELETE', 'QUOTATION', id, null, { quotationId: quotation.quotationId });

      res.json({ success: true, message: `Quotation ${quotation.quotationId} deleted successfully` });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to delete quotation' });
    }
  }

  /**
   * 13. PDF Generation & Download
   */
  static async generatePDF(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const quotation = await prisma.quotation.findUnique({
        where: { id },
        include: { lead: true, client: true, items: true },
      });

      if (!quotation) {
        res.status(404).json({ success: false, message: 'Quotation not found' });
        return;
      }

      const brand = await SettingsService.getBrandInfo();
      const filename = await PDFService.generateQuotationPDF(quotation, brand);

      await prisma.quotation.update({
        where: { id },
        data: { pdfPath: filename, pdfGeneratedAt: new Date() },
      });

      res.json({
        success: true,
        message: 'Quotation PDF generated successfully',
        downloadUrl: `/api/quotations/download/${filename}`,
        filename,
      });
    } catch (error: any) {
      console.error('Quotation PDF error:', error);
      res.status(500).json({ success: false, message: 'Failed to generate quotation PDF' });
    }
  }

  static async downloadPDF(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { filename } = req.params;
      const safeFilename = path.basename(filename);
      const filePath = path.resolve(__dirname, '../../storage', safeFilename);

      if (!fs.existsSync(filePath)) {
        res.status(404).json({ success: false, message: 'File not found on server' });
        return;
      }

      res.download(filePath, safeFilename);
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Error downloading file' });
    }
  }

  /**
   * 14. Send Quotation via Email or WhatsApp
   */
  static async sendQuotation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { channel, recipientEmail, recipientPhone, customMessage } = req.body;

      const quotation = await prisma.quotation.findUnique({
        where: { id },
        include: { lead: true, client: true, items: true },
      });

      if (!quotation) {
        res.status(404).json({ success: false, message: 'Quotation not found' });
        return;
      }

      if (quotation.approvalStatus !== ApprovalStatus.APPROVED) {
        res.status(400).json({
          success: false,
          message: 'Policy Enforcement: Only APPROVED quotations can be dispatched to clients.',
        });
        return;
      }

      let pdfFilename = quotation.pdfPath;
      if (!pdfFilename) {
        const brand = await SettingsService.getBrandInfo();
        pdfFilename = await PDFService.generateQuotationPDF(quotation, brand);
        await prisma.quotation.update({ where: { id }, data: { pdfPath: pdfFilename } });
      }

      const pdfFullPath = path.resolve(__dirname, '../../storage', pdfFilename);
      const targetEmail = recipientEmail || quotation.client?.email || quotation.lead?.email;
      const targetPhone = recipientPhone || quotation.client?.phone || quotation.lead?.phone;
      const contactPerson = quotation.client?.contactPerson || quotation.lead?.contactPerson || 'Client';

      if (channel === 'WHATSAPP') {
        if (!targetPhone) {
          res.status(400).json({ success: false, message: 'Phone number required for WhatsApp transmission' });
          return;
        }

        const validUntilStr = quotation.validUntil ? new Date(quotation.validUntil).toLocaleDateString('en-IN') : '15 Days';
        const msgText =
          customMessage ||
          `Hello ${contactPerson}, greetings from CodesSeven Technologies!\n\nPlease find your official Quotation ${quotation.quotationId} (v${quotation.version}) for "${quotation.title}".\nTotal Investment: INR ${Number(quotation.totalAmount).toLocaleString('en-IN')}.\nValid Until: ${validUntilStr}.\n\nThank you for choosing CodesSeven Technologies!`;

        const result = await WhatsAppService.sendMessage({
          toPhone: targetPhone,
          templateName: 'QUOTATION_DELIVERY',
          customText: msgText,
          leadId: quotation.leadId || undefined,
          clientId: quotation.clientId || undefined,
          quotationId: quotation.id,
          userId: req.user!.userId,
        });

        if (!result.success) {
          res.status(400).json({ success: false, message: `WhatsApp transmission failed: ${result.error}` });
          return;
        }
      } else {
        if (!targetEmail) {
          res.status(400).json({ success: false, message: 'Email address required for email transmission' });
          return;
        }

        const template = EmailService.renderTemplate('QUOTATION', {
          contactPerson,
          quotationId: quotation.quotationId,
          totalAmount: quotation.totalAmount,
          senderName: req.user!.name,
        });

        const result = await EmailService.sendEmail({
          to: targetEmail,
          subject: template.subject,
          htmlContent: customMessage ? `<div style="font-family:sans-serif;">${customMessage.replace(/\n/g, '<br/>')}</div>` : template.html,
          attachmentPath: pdfFullPath,
          attachmentName: `Quotation_${quotation.quotationId}.pdf`,
          leadId: quotation.leadId || undefined,
          clientId: quotation.clientId || undefined,
          quotationId: quotation.id,
          userId: req.user!.userId,
        });

        if (!result.success) {
          res.status(400).json({ success: false, message: `Email delivery failed: ${result.error}` });
          return;
        }
      }

      const updated = await prisma.quotation.update({
        where: { id },
        data: { status: DocumentStatus.SENT, sentAt: new Date(), sentVia: channel },
      });

      res.json({ success: true, message: `Quotation dispatched via ${channel}`, data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to send quotation' });
    }
  }

  /**
   * 15. Dashboard Analytics (Calculated from Real Database Data)
   */
  static async getAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const scopeFilter = getRecordScopeFilter(req);

      const allQuotes = await prisma.quotation.findMany({
        where: { ...scopeFilter },
        select: {
          id: true,
          totalAmount: true,
          status: true,
          approvalStatus: true,
          createdAt: true,
          createdById: true,
          createdBy: { select: { id: true, name: true } },
        },
      });

      const totalQuotations = allQuotes.length;
      let totalValue = 0;
      let approvedCount = 0;
      let approvedValue = 0;
      let pendingCount = 0;
      let pendingValue = 0;
      let rejectedCount = 0;
      let rejectedValue = 0;
      let acceptedCount = 0;
      let acceptedValue = 0;

      // Groupings for Employee performance and Monthly trends
      const employeeMap: Record<string, { id: string; name: string; totalQuotes: number; totalValue: number; acceptedCount: number; acceptedValue: number }> = {};
      const monthlyMap: Record<string, { month: string; createdCount: number; createdValue: number; acceptedCount: number; acceptedValue: number }> = {};

      allQuotes.forEach((q) => {
        const val = Number(q.totalAmount || 0);
        totalValue += val;

        if (q.approvalStatus === ApprovalStatus.APPROVED) {
          approvedCount++;
          approvedValue += val;
        } else if (q.approvalStatus === ApprovalStatus.SUBMITTED) {
          pendingCount++;
          pendingValue += val;
        } else if (q.approvalStatus === ApprovalStatus.REJECTED) {
          rejectedCount++;
          rejectedValue += val;
        }

        if (q.status === DocumentStatus.ACCEPTED) {
          acceptedCount++;
          acceptedValue += val;
        }

        // Employee performance
        const empId = q.createdById;
        const empName = q.createdBy?.name || 'Unknown';
        if (!employeeMap[empId]) {
          employeeMap[empId] = { id: empId, name: empName, totalQuotes: 0, totalValue: 0, acceptedCount: 0, acceptedValue: 0 };
        }
        employeeMap[empId].totalQuotes++;
        employeeMap[empId].totalValue += val;
        if (q.status === DocumentStatus.ACCEPTED) {
          employeeMap[empId].acceptedCount++;
          employeeMap[empId].acceptedValue += val;
        }

        // Monthly trends (e.g. "Nov 2026")
        const dateObj = new Date(q.createdAt);
        const monthKey = dateObj.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        if (!monthlyMap[monthKey]) {
          monthlyMap[monthKey] = { month: monthKey, createdCount: 0, createdValue: 0, acceptedCount: 0, acceptedValue: 0 };
        }
        monthlyMap[monthKey].createdCount++;
        monthlyMap[monthKey].createdValue += val;
        if (q.status === DocumentStatus.ACCEPTED) {
          monthlyMap[monthKey].acceptedCount++;
          monthlyMap[monthKey].acceptedValue += val;
        }
      });

      const conversionRate = totalQuotations > 0 ? Math.round((acceptedCount / totalQuotations) * 100 * 10) / 10 : 0;

      res.json({
        success: true,
        data: {
          totalQuotations,
          totalValue,
          approvedCount,
          approvedValue,
          pendingCount,
          pendingValue,
          rejectedCount,
          rejectedValue,
          acceptedCount,
          acceptedValue,
          conversionRate,
          employeePerformance: Object.values(employeeMap),
          monthlyTrends: Object.values(monthlyMap),
        },
      });
    } catch (error: any) {
      console.error('Quotation analytics error:', error);
      res.status(500).json({ success: false, message: 'Failed to generate quotation analytics' });
    }
  }

  /**
   * 16. Export Filtered Quotations to CSV (for Excel)
   */
  static async exportQuotations(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const scopeFilter = getRecordScopeFilter(req);
      const quotations = await prisma.quotation.findMany({
        where: { ...scopeFilter },
        include: {
          client: { select: { companyName: true, contactPerson: true, phone: true } },
          lead: { select: { companyName: true, contactPerson: true, phone: true } },
          createdBy: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      const headers = [
        'Quotation ID',
        'Version',
        'Subject Title',
        'Customer / Lead',
        'Contact Person',
        'Phone',
        'Quotation Date',
        'Valid Until',
        'Subtotal (INR)',
        'Discount (INR)',
        'Addl Charges (INR)',
        'CGST (INR)',
        'SGST (INR)',
        'IGST (INR)',
        'Grand Total (INR)',
        'Approval Status',
        'Document Status',
        'Created By',
      ];

      const csvRows = [headers.join(',')];

      for (const q of quotations) {
        const customerName = (q.client?.companyName || q.lead?.companyName || 'N/A').replace(/"/g, '""');
        const contactPerson = (q.client?.contactPerson || q.lead?.contactPerson || 'N/A').replace(/"/g, '""');
        const title = (q.title || '').replace(/"/g, '""');
        const createdByName = (q.createdBy?.name || 'N/A').replace(/"/g, '""');

        const row = [
          `"${q.quotationId}"`,
          `"v${q.version}"`,
          `"${title}"`,
          `"${customerName}"`,
          `"${contactPerson}"`,
          `"${q.client?.phone || q.lead?.phone || ''}"`,
          `"${new Date(q.quotationDate || q.createdAt).toLocaleDateString('en-IN')}"`,
          `"${q.validUntil ? new Date(q.validUntil).toLocaleDateString('en-IN') : 'N/A'}"`,
          q.subtotal,
          q.discountAmount,
          q.additionalCharges,
          q.cgstAmount,
          q.sgstAmount,
          q.igstAmount,
          q.totalAmount,
          `"${q.approvalStatus}"`,
          `"${q.status}"`,
          `"${createdByName}"`,
        ];
        csvRows.push(row.join(','));
      }

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="CodesSeven-Quotations-${Date.now()}.csv"`);
      res.send(csvRows.join('\n'));
    } catch (error: any) {
      console.error('Export quotations error:', error);
      res.status(500).json({ success: false, message: 'Failed to export quotations' });
    }
  }
}
