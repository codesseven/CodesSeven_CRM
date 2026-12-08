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
import { ApprovalStatus, DocumentStatus, Role } from '@prisma/client';

export class ProposalController {
  static async listProposals(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { status, approvalStatus, leadId, clientId } = req.query;
      const scopeFilter = getRecordScopeFilter(req);

      const where: any = { ...scopeFilter };
      if (status) where.status = status as DocumentStatus;
      if (approvalStatus) where.approvalStatus = approvalStatus as ApprovalStatus;
      if (leadId) where.leadId = String(leadId);
      if (clientId) where.clientId = String(clientId);

      const proposals = await prisma.proposal.findMany({
        where,
        include: {
          lead: { select: { id: true, leadId: true, companyName: true, contactPerson: true, email: true, phone: true } },
          client: { select: { id: true, clientId: true, companyName: true, contactPerson: true, email: true, phone: true } },
          createdBy: { select: { id: true, name: true, employeeId: true } },
          approvedBy: { select: { id: true, name: true } },
          approvalLogs: { orderBy: { createdAt: 'desc' } },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ success: true, data: proposals });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve proposals' });
    }
  }

  static async getProposalById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const proposal = await prisma.proposal.findUnique({
        where: { id },
        include: {
          lead: true,
          client: true,
          template: true,
          createdBy: { select: { id: true, name: true, email: true, employeeId: true } },
          approvedBy: { select: { id: true, name: true, email: true } },
          approvalLogs: { include: { reviewer: { select: { id: true, name: true } }, requestedBy: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' } },
          quotations: { include: { items: true } },
          communicationLogs: { orderBy: { createdAt: 'desc' } },
        },
      });

      if (!proposal) {
        res.status(404).json({ success: false, message: 'Proposal not found' });
        return;
      }

      res.json({ success: true, data: proposal });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve proposal' });
    }
  }

  static async createProposal(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        title,
        leadId,
        clientId,
        templateId,
        scopeOfWork,
        features,
        deliverables,
        timeline,
        termsAndConditions,
        totalAmount,
        validUntil,
      } = req.body;

      if (!title || (!leadId && !clientId)) {
        res.status(400).json({ success: false, message: 'Proposal title and client or lead ID are required' });
        return;
      }

      // If template was selected, pre-fill defaults if not overridden
      let templateData: any = {};
      if (templateId) {
        const tmpl = await prisma.documentTemplate.findUnique({ where: { id: templateId } });
        if (tmpl) templateData = tmpl;
      }

      const proposalId = await generateEntityId('PROPOSAL');

      const proposal = await prisma.proposal.create({
        data: {
          proposalId,
          title,
          leadId: leadId || null,
          clientId: clientId || null,
          templateId: templateId || null,
          scopeOfWork: scopeOfWork || templateData.defaultScope || null,
          features: features || templateData.defaultFeatures || null,
          deliverables: deliverables || templateData.defaultDeliverables || null,
          timeline: timeline || templateData.defaultTimeline || '14 - 21 Business Days',
          termsAndConditions: termsAndConditions || templateData.defaultTerms || 'Standard CodesSeven Payment Terms apply.',
          totalAmount: totalAmount ? Number(totalAmount) : (templateData.basePrice || 0),
          validUntil: validUntil ? new Date(validUntil) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          status: DocumentStatus.DRAFT,
          approvalStatus: ApprovalStatus.DRAFT,
          createdById: req.user!.userId,
          assignedToId: req.user!.userId,
        },
      });

      await logAudit(req, 'CREATE', 'PROPOSAL', proposal.id, null, { proposalId, title });

      res.status(201).json({
        success: true,
        message: `Proposal draft created with ID ${proposalId}`,
        data: proposal,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to create proposal' });
    }
  }

  static async updateProposal(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const existing = await prisma.proposal.findUnique({ where: { id } });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Proposal not found' });
        return;
      }

      if (existing.approvalStatus === ApprovalStatus.APPROVED && req.user?.role === Role.EMPLOYEE) {
        res.status(403).json({ success: false, message: 'Approved proposals cannot be edited by employees without re-approval' });
        return;
      }

      const updated = await prisma.proposal.update({
        where: { id },
        data: {
          ...req.body,
          version: existing.version + 1,
          approvalStatus: req.user?.role === Role.EMPLOYEE ? ApprovalStatus.DRAFT : existing.approvalStatus,
        },
      });

      await logAudit(req, 'UPDATE', 'PROPOSAL', id, existing, updated);

      res.json({ success: true, message: 'Proposal updated', data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update proposal' });
    }
  }

  static async submitForApproval(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { comments } = req.body;

      const proposal = await prisma.proposal.findUnique({ where: { id } });
      if (!proposal) {
        res.status(404).json({ success: false, message: 'Proposal not found' });
        return;
      }

      const updated = await prisma.proposal.update({
        where: { id },
        data: {
          approvalStatus: ApprovalStatus.SUBMITTED,
          status: DocumentStatus.SUBMITTED,
        },
      });

      await prisma.approvalLog.create({
        data: {
          entityType: 'PROPOSAL',
          entityId: id,
          proposalId: id,
          status: ApprovalStatus.SUBMITTED,
          comments: comments || 'Submitted proposal draft for management review',
          requestedById: req.user!.userId,
        },
      });

      res.json({ success: true, message: 'Proposal submitted for review', data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to submit proposal for approval' });
    }
  }

  static async reviewApproval(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { action, comments } = req.body; // action: 'APPROVE', 'REJECT', 'REQUEST_MODIFICATION'

      if (!action || !['APPROVE', 'REJECT', 'REQUEST_MODIFICATION'].includes(action)) {
        res.status(400).json({ success: false, message: 'Valid action (APPROVE, REJECT, REQUEST_MODIFICATION) required' });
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

      const updated = await prisma.proposal.update({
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
          entityType: 'PROPOSAL',
          entityId: id,
          proposalId: id,
          status: newStatus,
          comments,
          requestedById: updated.createdById,
          reviewerId: req.user!.userId,
        },
      });

      await logAudit(req, `PROPOSAL_${action}`, 'PROPOSAL', id, null, { action, comments });

      res.json({
        success: true,
        message: `Proposal ${action.toLowerCase()} successfully`,
        data: updated,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to process proposal review' });
    }
  }

  static async generatePDF(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const proposal = await prisma.proposal.findUnique({
        where: { id },
        include: { lead: true, client: true },
      });

      if (!proposal) {
        res.status(404).json({ success: false, message: 'Proposal not found' });
        return;
      }

      const brand = await SettingsService.getBrandInfo();
      const filename = await PDFService.generateProposalPDF(proposal, brand);

      await prisma.proposal.update({
        where: { id },
        data: { pdfPath: filename, pdfGeneratedAt: new Date() },
      });

      res.json({
        success: true,
        message: 'Proposal PDF generated successfully',
        downloadUrl: `/api/proposals/download/${filename}`,
        filename,
      });
    } catch (error: any) {
      console.error('Proposal PDF error:', error);
      res.status(500).json({ success: false, message: 'Failed to generate PDF' });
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

  static async sendProposal(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { channel, recipientEmail, recipientPhone, customMessage } = req.body; // channel: 'EMAIL' | 'WHATSAPP'

      const proposal = await prisma.proposal.findUnique({
        where: { id },
        include: { lead: true, client: true },
      });

      if (!proposal) {
        res.status(404).json({ success: false, message: 'Proposal not found' });
        return;
      }

      // CRITICAL BUSINESS RULE: Do not send unapproved proposals!
      if (proposal.approvalStatus !== ApprovalStatus.APPROVED) {
        res.status(400).json({
          success: false,
          message: 'Policy Enforcement: Only APPROVED proposals can be transmitted to clients.',
        });
        return;
      }

      // Ensure PDF is generated
      let pdfFilename = proposal.pdfPath;
      if (!pdfFilename) {
        pdfFilename = await PDFService.generateProposalPDF(proposal);
        await prisma.proposal.update({ where: { id }, data: { pdfPath: pdfFilename } });
      }

      const pdfFullPath = path.resolve(__dirname, '../../storage', pdfFilename);

      const targetEmail = recipientEmail || proposal.client?.email || proposal.lead?.email;
      const targetPhone = recipientPhone || proposal.client?.phone || proposal.lead?.phone;
      const contactPerson = proposal.client?.contactPerson || proposal.lead?.contactPerson || 'Client';

      if (channel === 'WHATSAPP') {
        if (!targetPhone) {
          res.status(400).json({ success: false, message: 'Recipient phone number is required for WhatsApp transmission' });
          return;
        }

        const result = await WhatsAppService.sendMessage({
          toPhone: targetPhone,
          templateName: 'PROPOSAL_DELIVERY',
          customText: `Hello ${contactPerson}, your project proposal for "${proposal.title}" (Ref: ${proposal.proposalId}) has been finalized by CodesSeven Technologies. Total: INR ${Number(proposal.totalAmount).toLocaleString('en-IN')}. Please check your email or portal for full documentation.`,
          leadId: proposal.leadId || undefined,
          clientId: proposal.clientId || undefined,
          proposalId: proposal.id,
          userId: req.user!.userId,
        });

        if (!result.success) {
          res.status(400).json({ success: false, message: `WhatsApp transmission failed: ${result.error}` });
          return;
        }
      } else {
        // Default EMAIL
        if (!targetEmail) {
          res.status(400).json({ success: false, message: 'Recipient email is required for Email transmission' });
          return;
        }

        const template = EmailService.renderTemplate('PROPOSAL', {
          contactPerson,
          projectTitle: proposal.title,
          proposalId: proposal.proposalId,
          totalAmount: proposal.totalAmount,
          senderName: req.user!.name,
        });

        const result = await EmailService.sendEmail({
          to: targetEmail,
          subject: template.subject,
          htmlContent: template.html,
          attachmentPath: pdfFullPath,
          attachmentName: `Proposal_${proposal.proposalId}.pdf`,
          leadId: proposal.leadId || undefined,
          clientId: proposal.clientId || undefined,
          proposalId: proposal.id,
          userId: req.user!.userId,
        });

        if (!result.success) {
          res.status(400).json({ success: false, message: `Email transmission failed: ${result.error}` });
          return;
        }
      }

      // Mark proposal as SENT
      const updated = await prisma.proposal.update({
        where: { id },
        data: {
          status: DocumentStatus.SENT,
          sentAt: new Date(),
          sentVia: channel,
        },
      });

      res.json({
        success: true,
        message: `Proposal successfully sent via ${channel}`,
        data: updated,
      });
    } catch (error: any) {
      console.error('Send proposal error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to send proposal' });
    }
  }
}
