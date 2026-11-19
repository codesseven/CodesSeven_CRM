import { Response } from 'express';
import path from 'path';
import fs from 'fs';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { getRecordScopeFilter } from '../middleware/rbacMiddleware';
import { PDFService } from '../services/pdfService';
import { EmailService } from '../services/emailService';
import { WhatsAppService } from '../services/whatsappService';
import { logAudit } from '../middleware/auditMiddleware';
import { ApprovalStatus, DocumentStatus, Role } from '@prisma/client';

export class QuotationController {
  static async listQuotations(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { status, approvalStatus, leadId, clientId } = req.query;
      const scopeFilter = getRecordScopeFilter(req);

      const where: any = { ...scopeFilter };
      if (status) where.status = status as DocumentStatus;
      if (approvalStatus) where.approvalStatus = approvalStatus as ApprovalStatus;
      if (leadId) where.leadId = String(leadId);
      if (clientId) where.clientId = String(clientId);

      const quotations = await prisma.quotation.findMany({
        where,
        include: {
          lead: { select: { id: true, leadId: true, companyName: true, contactPerson: true } },
          client: { select: { id: true, clientId: true, companyName: true, contactPerson: true } },
          createdBy: { select: { id: true, name: true, employeeId: true } },
          approvedBy: { select: { id: true, name: true } },
          items: true,
          approvalLogs: { orderBy: { createdAt: 'desc' } },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ success: true, data: quotations });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve quotations' });
    }
  }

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
          approvalLogs: { include: { reviewer: { select: { id: true, name: true } }, requestedBy: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' } },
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

  static async createQuotation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        title,
        proposalId,
        leadId,
        clientId,
        items,
        discountAmount = 0,
        isInterState = false,
        taxRate = 18,
        termsAndConditions,
        validUntil,
      } = req.body;

      if (!title || (!leadId && !clientId) || !Array.isArray(items) || items.length === 0) {
        res.status(400).json({ success: false, message: 'Title, client/lead and at least one item are required' });
        return;
      }

      // Calculate Subtotal & Line Items
      let subtotal = 0;
      const formattedItems = items.map((it: any, idx: number) => {
        const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
        const price = Math.max(0, parseFloat(it.unitPrice) || 0);
        const amount = qty * price;
        subtotal += amount;
        return {
          itemOrder: idx + 1,
          title: it.title || 'Service Item',
          description: it.description || null,
          quantity: qty,
          unitPrice: price,
          amount,
        };
      });

      const discount = Math.min(subtotal, Math.max(0, parseFloat(discountAmount) || 0));
      const taxableValue = Math.max(0, subtotal - discount);
      const taxRateNum = parseFloat(taxRate) || 18;
      const totalTax = (taxableValue * taxRateNum) / 100;

      let cgstAmount = 0;
      let sgstAmount = 0;
      let igstAmount = 0;

      if (isInterState) {
        igstAmount = totalTax;
      } else {
        cgstAmount = totalTax / 2;
        sgstAmount = totalTax / 2;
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
          discountAmount: discount,
          taxRate: taxRateNum,
          cgstAmount,
          sgstAmount,
          igstAmount,
          isInterState: Boolean(isInterState),
          totalAmount,
          termsAndConditions: termsAndConditions || '1. 50% advance along with work order.\n2. 50% upon deployment.\n3. Validity: 15 days from issue date.',
          validUntil: validUntil ? new Date(validUntil) : new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
          status: DocumentStatus.DRAFT,
          approvalStatus: ApprovalStatus.DRAFT,
          createdById: req.user!.userId,
          assignedToId: req.user!.userId,
          items: {
            create: formattedItems,
          },
        },
        include: { items: true },
      });

      await logAudit(req, 'CREATE', 'QUOTATION', quotation.id, null, { quotationId, totalAmount });

      res.status(201).json({
        success: true,
        message: `Quotation created with ID ${quotationId}`,
        data: quotation,
      });
    } catch (error: any) {
      console.error('Create quotation error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to create quotation' });
    }
  }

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
          comments: comments || 'Submitted quotation for approval',
          requestedById: req.user!.userId,
        },
      });

      res.json({ success: true, message: 'Quotation submitted for review', data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to submit quotation for review' });
    }
  }

  static async reviewApproval(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { action, comments } = req.body; // 'APPROVE' | 'REJECT' | 'REQUEST_MODIFICATION'

      if (!action || !['APPROVE', 'REJECT', 'REQUEST_MODIFICATION'].includes(action)) {
        res.status(400).json({ success: false, message: 'Valid action required' });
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
          comments,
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

      const filename = await PDFService.generateQuotationPDF(quotation);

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

  static async sendQuotation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { channel, recipientEmail, recipientPhone } = req.body;

      const quotation = await prisma.quotation.findUnique({
        where: { id },
        include: { lead: true, client: true, items: true },
      });

      if (!quotation) {
        res.status(404).json({ success: false, message: 'Quotation not found' });
        return;
      }

      // CRITICAL POLICY: Do not send unapproved quotations
      if (quotation.approvalStatus !== ApprovalStatus.APPROVED) {
        res.status(400).json({
          success: false,
          message: 'Policy Enforcement: Only APPROVED quotations can be sent to clients.',
        });
        return;
      }

      let pdfFilename = quotation.pdfPath;
      if (!pdfFilename) {
        pdfFilename = await PDFService.generateQuotationPDF(quotation);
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

        const result = await WhatsAppService.sendMessage({
          toPhone: targetPhone,
          templateName: 'QUOTATION_DELIVERY',
          customText: `Hello ${contactPerson}, official Quotation ${quotation.quotationId} from CodesSeven Technologies has been generated. Total Amount: INR ${Number(quotation.totalAmount).toLocaleString('en-IN')}. Please check your email or portal for full line-item details.`,
          leadId: quotation.leadId || undefined,
          clientId: quotation.clientId || undefined,
          quotationId: quotation.id,
          userId: req.user!.userId,
        });

        if (!result.success) {
          res.status(400).json({ success: false, message: `WhatsApp failed: ${result.error}` });
          return;
        }
      } else {
        if (!targetEmail) {
          res.status(400).json({ success: false, message: 'Email required for transmission' });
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
          htmlContent: template.html,
          attachmentPath: pdfFullPath,
          attachmentName: `Quotation_${quotation.quotationId}.pdf`,
          leadId: quotation.leadId || undefined,
          clientId: quotation.clientId || undefined,
          quotationId: quotation.id,
          userId: req.user!.userId,
        });

        if (!result.success) {
          res.status(400).json({ success: false, message: `Email failed: ${result.error}` });
          return;
        }
      }

      const updated = await prisma.quotation.update({
        where: { id },
        data: { status: DocumentStatus.SENT, sentAt: new Date(), sentVia: channel },
      });

      res.json({ success: true, message: `Quotation sent via ${channel}`, data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to send quotation' });
    }
  }
}
