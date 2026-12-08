import fs from 'fs';
import path from 'path';
import { Response } from 'express';
import {
  ApprovalStatus,
  ClientStatus,
  DocumentStatus,
  PaymentMethod,
  PaymentStatus,
  Priority,
  Role,
} from '@prisma/client';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { ClientRbacService } from '../services/clientRbacService';
import { PDFService } from '../services/pdfService';
import { SettingsService } from '../services/settingsService';
import { AuthService } from '../services/authService';
import { logAudit } from '../middleware/auditMiddleware';
import { resolvePrivateProjectFilePath } from '../middleware/projectUploadMiddleware';
import {
  resolvePrivateTicketFilePath,
  savePrivateTicketFile,
} from '../middleware/ticketUploadMiddleware';

const CLIENT_VISIBLE_DOC_STATUSES: DocumentStatus[] = [
  DocumentStatus.SENT,
  DocumentStatus.ACCEPTED,
  DocumentStatus.DECLINED,
  DocumentStatus.EXPIRED,
];

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export class ClientPortalController {
  /**
   * Always resolve the authenticated user's own active Client record from PostgreSQL.
   * Never trusts any clientId supplied in request query, params, or body.
   */
  private static async getClientForUser(userId: string) {
    return prisma.client.findFirst({
      where: {
        userId,
        status: { not: ClientStatus.INACTIVE },
        user: { isActive: true, deletedAt: null },
      },
    });
  }

  private static async notifyAdmins(title: string, message: string, linkUrl: string) {
    try {
      const admins = await prisma.user.findMany({
        where: {
          role: { in: [Role.SUPER_ADMIN, Role.ADMIN] },
          isActive: true,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (admins.length > 0) {
        await prisma.notification.createMany({
          data: admins.map((a) => ({
            userId: a.id,
            title,
            message,
            type: 'APPROVAL',
            linkUrl,
          })),
        });
      }
    } catch {
      // non-blocking notification failure
    }
  }

  // ---------------------------------------------------------------------------
  // 1. PORTAL OVERVIEW DASHBOARD
  // ---------------------------------------------------------------------------
  static async getPortalDashboard(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({
          success: false,
          message: 'No active client profile associated with this account',
        });
        return;
      }

      const { effective } = await ClientRbacService.getEffectiveClientPermissions(req.user!.userId);
      const isSuperAdmin = req.user!.role === Role.SUPER_ADMIN;

      const canViewProposals =
        isSuperAdmin ||
        (effective.PORTAL_PROPOSALS.enabled &&
          effective.PORTAL_PROPOSALS.permissions.view === 'ALLOW');
      const canViewQuotations =
        isSuperAdmin ||
        (effective.PORTAL_QUOTATIONS.enabled &&
          effective.PORTAL_QUOTATIONS.permissions.view === 'ALLOW');
      const canViewInvoices =
        isSuperAdmin ||
        (effective.PORTAL_INVOICES_PAYMENTS.enabled &&
          effective.PORTAL_INVOICES_PAYMENTS.permissions.viewOwnInvoices === 'ALLOW');
      const canViewReceipts =
        isSuperAdmin ||
        (effective.PORTAL_INVOICES_PAYMENTS.enabled &&
          effective.PORTAL_INVOICES_PAYMENTS.permissions.viewPaymentReceipts === 'ALLOW');
      const canViewProjects =
        isSuperAdmin ||
        (effective.PORTAL_PROJECTS.enabled &&
          effective.PORTAL_PROJECTS.permissions.viewOwnProjects === 'ALLOW');
      const canViewMilestones =
        isSuperAdmin ||
        (canViewProjects && effective.PORTAL_PROJECTS.permissions.viewMilestones === 'ALLOW');
      const canDownloadDeliverables =
        isSuperAdmin ||
        (canViewProjects &&
          effective.PORTAL_PROJECTS.permissions.downloadDeliverables === 'ALLOW' &&
          effective.PORTAL_DELIVERABLES.enabled &&
          effective.PORTAL_DELIVERABLES.permissions.downloadDeliverables === 'ALLOW');
      const canViewTickets =
        isSuperAdmin ||
        (effective.PORTAL_SUPPORT_TICKETS.enabled &&
          effective.PORTAL_SUPPORT_TICKETS.permissions.viewOwnTickets === 'ALLOW');

      const [proposals, quotations, invoices, payments, projects, tickets] = await Promise.all([
        canViewProposals
          ? prisma.proposal.findMany({
              where: {
                clientId: client.id,
                status: { in: CLIENT_VISIBLE_DOC_STATUSES },
              },
              select: {
                id: true,
                proposalId: true,
                title: true,
                totalAmount: true,
                currency: true,
                status: true,
                approvalStatus: true,
                validUntil: true,
                rejectionReason: true,
                createdAt: true,
                pdfPath: true,
              },
              orderBy: { createdAt: 'desc' },
            })
          : Promise.resolve([]),
        canViewQuotations
          ? prisma.quotation.findMany({
              where: {
                clientId: client.id,
                status: { in: CLIENT_VISIBLE_DOC_STATUSES },
              },
              select: {
                id: true,
                quotationId: true,
                version: true,
                title: true,
                subtotal: true,
                cgstAmount: true,
                sgstAmount: true,
                igstAmount: true,
                totalAmount: true,
                status: true,
                approvalStatus: true,
                rejectionReason: true,
                validUntil: true,
                createdAt: true,
                pdfPath: true,
                items: { orderBy: { itemOrder: 'asc' } },
              },
              orderBy: { createdAt: 'desc' },
            })
          : Promise.resolve([]),
        canViewInvoices
          ? prisma.invoice.findMany({
              where: { clientId: client.id },
              select: {
                id: true,
                invoiceId: true,
                invoiceDate: true,
                dueDate: true,
                totalAmount: true,
                paidAmount: true,
                balanceAmount: true,
                status: true,
                pdfPath: true,
              },
              orderBy: { invoiceDate: 'desc' },
            })
          : Promise.resolve([]),
        canViewReceipts
          ? prisma.payment.findMany({
              where: { clientId: client.id },
              select: {
                id: true,
                paymentId: true,
                invoiceId: true,
                amount: true,
                paymentDate: true,
                method: true,
                utrNumber: true,
                referenceNumber: true,
                status: true,
                notes: true,
                invoice: { select: { id: true, invoiceId: true } },
              },
              orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }],
            })
          : Promise.resolve([]),
        canViewProjects
          ? prisma.project.findMany({
              where: { clientId: client.id },
              select: {
                id: true,
                projectId: true,
                title: true,
                description: true,
                progressPercent: true,
                status: true,
                startDate: true,
                targetEndDate: true,
                stagingUrl: true,
                liveUrl: true,
                milestones: canViewMilestones
                  ? {
                      select: {
                        id: true,
                        title: true,
                        description: true,
                        dueDate: true,
                        status: true,
                        progressPercent: true,
                        order: true,
                      },
                      orderBy: { order: 'asc' },
                    }
                  : false,
                documents: canDownloadDeliverables
                  ? {
                      where: { isClientVisible: true },
                      select: {
                        id: true,
                        title: true,
                        fileName: true,
                        fileSize: true,
                        mimeType: true,
                        category: true,
                        createdAt: true,
                      },
                      orderBy: { createdAt: 'desc' },
                    }
                  : false,
                activities: {
                  where: { type: 'CLIENT_FEEDBACK' },
                  select: {
                    id: true,
                    activityId: true,
                    summary: true,
                    details: true,
                    createdAt: true,
                  },
                  orderBy: { createdAt: 'desc' },
                  take: 10,
                },
              },
              orderBy: { createdAt: 'desc' },
            })
          : Promise.resolve([]),
        canViewTickets
          ? prisma.supportTicket.findMany({
              where: { clientId: client.id },
              include: {
                replies: {
                  where: { isInternal: false },
                  include: {
                    user: { select: { id: true, name: true, role: true } },
                    attachments: {
                      select: {
                        id: true,
                        originalName: true,
                        mimeType: true,
                        fileSize: true,
                        createdAt: true,
                      },
                    },
                  },
                  orderBy: { createdAt: 'asc' },
                },
                attachments: {
                  where: { replyId: null },
                  select: {
                    id: true,
                    originalName: true,
                    mimeType: true,
                    fileSize: true,
                    createdAt: true,
                  },
                },
              },
              orderBy: { createdAt: 'desc' },
            })
          : Promise.resolve([]),
      ]);

      const totalBilled = invoices.reduce((acc, inv) => acc + inv.totalAmount, 0);
      const totalPaid = invoices.reduce((acc, inv) => acc + inv.paidAmount, 0);
      const totalOutstanding = invoices.reduce((acc, inv) => acc + inv.balanceAmount, 0);

      res.json({
        success: true,
        data: {
          client: {
            id: client.id,
            clientId: client.clientId,
            companyName: client.companyName,
            contactPerson: client.contactPerson,
            email: client.email,
            phone: client.phone,
            gstin: client.gstin,
            city: client.city,
            state: client.state,
          },
          financialSummary: {
            totalBilled,
            totalPaid,
            totalOutstanding,
          },
          proposals,
          quotations,
          invoices,
          payments,
          projects,
          tickets,
          permissions: effective,
        },
      });
    } catch (error: any) {
      console.error('Portal dashboard error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve client portal dashboard' });
    }
  }

  // ---------------------------------------------------------------------------
  // 2 & 3. MY PROPOSALS & PROPOSAL ACCEPT / REJECT
  // ---------------------------------------------------------------------------
  static async listProposals(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const proposals = await prisma.proposal.findMany({
        where: {
          clientId: client.id,
          status: { in: CLIENT_VISIBLE_DOC_STATUSES },
        },
        select: {
          id: true,
          proposalId: true,
          version: true,
          title: true,
          scopeOfWork: true,
          features: true,
          deliverables: true,
          timeline: true,
          totalAmount: true,
          currency: true,
          validUntil: true,
          status: true,
          approvalStatus: true,
          rejectionReason: true,
          pdfPath: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ success: true, data: proposals });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to load client proposals' });
    }
  }

  static async getProposalById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { id } = req.params;
      const proposal = await prisma.proposal.findFirst({
        where: {
          id,
          clientId: client.id,
          status: { in: CLIENT_VISIBLE_DOC_STATUSES },
        },
        select: {
          id: true,
          proposalId: true,
          version: true,
          title: true,
          scopeOfWork: true,
          features: true,
          deliverables: true,
          timeline: true,
          termsAndConditions: true,
          totalAmount: true,
          currency: true,
          validUntil: true,
          status: true,
          approvalStatus: true,
          rejectionReason: true,
          pdfPath: true,
          createdAt: true,
        },
      });

      if (!proposal) {
        res.status(404).json({ success: false, message: 'Proposal not found or unauthorized' });
        return;
      }

      res.json({ success: true, data: proposal });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to load proposal' });
    }
  }

  static async generateProposalPDF(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { id } = req.params;
      const proposal = await prisma.proposal.findFirst({
        where: {
          id,
          clientId: client.id,
          status: { in: CLIENT_VISIBLE_DOC_STATUSES },
        },
        include: { client: true, lead: true },
      });

      if (!proposal) {
        res.status(404).json({ success: false, message: 'Proposal not found or unauthorized' });
        return;
      }

      const brand = await SettingsService.getBrandInfo();
      const filename = await PDFService.generateProposalPDF(proposal, brand);
      await prisma.proposal.update({
        where: { id: proposal.id },
        data: { pdfPath: filename, pdfGeneratedAt: new Date() },
      });

      const filePath = path.resolve(__dirname, '../../storage', path.basename(filename));
      if (!fs.existsSync(filePath)) {
        res.status(500).json({ success: false, message: 'Proposal PDF file missing on server' });
        return;
      }

      const downloadName = `${proposal.proposalId.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(filePath);
    } catch (error: any) {
      console.error('Portal proposal PDF error:', error);
      res.status(500).json({ success: false, message: 'Failed to generate proposal PDF' });
    }
  }

  static async respondToProposal(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { id } = req.params;
      const action = String(req.body?.action || '').toUpperCase();
      const comments = typeof req.body?.comments === 'string' ? req.body.comments.trim() : '';

      if (action !== 'ACCEPT' && action !== 'REJECT') {
        res.status(400).json({ success: false, message: 'Action must be ACCEPT or REJECT' });
        return;
      }

      const proposal = await prisma.proposal.findFirst({
        where: {
          id,
          clientId: client.id,
          status: { in: CLIENT_VISIBLE_DOC_STATUSES },
        },
      });

      if (!proposal) {
        res.status(404).json({ success: false, message: 'Proposal not found or unauthorized' });
        return;
      }

      if (proposal.status !== DocumentStatus.SENT) {
        res.status(400).json({
          success: false,
          message: `Proposal ${proposal.proposalId} has already been marked as ${proposal.status}.`,
        });
        return;
      }

      const nextStatus = action === 'ACCEPT' ? DocumentStatus.ACCEPTED : DocumentStatus.DECLINED;
      const updated = await prisma.proposal.update({
        where: { id: proposal.id },
        data: {
          status: nextStatus,
          rejectionReason: action === 'REJECT' ? comments || 'Declined by client via portal' : null,
        },
      });

      await prisma.approvalLog.create({
        data: {
          entityType: 'PROPOSAL',
          entityId: proposal.id,
          proposalId: proposal.id,
          status: action === 'ACCEPT' ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED,
          comments: comments || `Client ${action === 'ACCEPT' ? 'accepted' : 'declined'} proposal via portal`,
          requestedById: req.user!.userId,
          reviewerId: req.user!.userId,
        },
      });

      await logAudit(req, `CLIENT_PROPOSAL_${action}`, 'PROPOSAL', proposal.id, null, {
        proposalId: proposal.proposalId,
        status: nextStatus,
        comments,
      });

      await ClientPortalController.notifyAdmins(
        `Proposal ${action === 'ACCEPT' ? 'Accepted' : 'Declined'} by Client`,
        `${client.companyName} ${action === 'ACCEPT' ? 'accepted' : 'declined'} proposal ${proposal.proposalId}.`,
        '/proposals'
      );

      res.json({
        success: true,
        message: `Proposal ${proposal.proposalId} ${action === 'ACCEPT' ? 'accepted' : 'declined'} successfully.`,
        data: updated,
      });
    } catch (error: any) {
      console.error('Portal proposal respond error:', error);
      res.status(500).json({ success: false, message: 'Failed to submit proposal response' });
    }
  }

  static async deleteProposalDenied(_req: AuthenticatedRequest, res: Response): Promise<void> {
    res.status(403).json({
      success: false,
      message: 'Forbidden: Client accounts cannot delete proposals.',
    });
  }

  // ---------------------------------------------------------------------------
  // 4 & 5. MY QUOTATIONS & QUOTATION APPROVAL / REVISION REQUEST
  // ---------------------------------------------------------------------------
  static async listQuotations(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const quotations = await prisma.quotation.findMany({
        where: {
          clientId: client.id,
          status: { in: CLIENT_VISIBLE_DOC_STATUSES },
        },
        select: {
          id: true,
          quotationId: true,
          version: true,
          title: true,
          quotationDate: true,
          subtotal: true,
          discountAmount: true,
          additionalCharges: true,
          taxRate: true,
          cgstAmount: true,
          sgstAmount: true,
          igstAmount: true,
          isInterState: true,
          totalAmount: true,
          validUntil: true,
          status: true,
          approvalStatus: true,
          rejectionReason: true,
          termsAndConditions: true,
          pdfPath: true,
          createdAt: true,
          items: { orderBy: { itemOrder: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ success: true, data: quotations });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to load client quotations' });
    }
  }

  static async getQuotationById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { id } = req.params;
      const quotation = await prisma.quotation.findFirst({
        where: {
          id,
          clientId: client.id,
          status: { in: CLIENT_VISIBLE_DOC_STATUSES },
        },
        include: {
          items: { orderBy: { itemOrder: 'asc' } },
        },
      });

      if (!quotation) {
        res.status(404).json({ success: false, message: 'Quotation not found or unauthorized' });
        return;
      }

      if (!quotation.viewedAt) {
        await prisma.quotation.update({
          where: { id: quotation.id },
          data: { viewedAt: new Date() },
        }).catch(() => {});
      }

      res.json({ success: true, data: quotation });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to load quotation' });
    }
  }

  static async generateQuotationPDF(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { id } = req.params;
      const quotation = await prisma.quotation.findFirst({
        where: {
          id,
          clientId: client.id,
          status: { in: CLIENT_VISIBLE_DOC_STATUSES },
        },
        include: { client: true, lead: true, items: { orderBy: { itemOrder: 'asc' } } },
      });

      if (!quotation) {
        res.status(404).json({ success: false, message: 'Quotation not found or unauthorized' });
        return;
      }

      const brand = await SettingsService.getBrandInfo();
      const filename = await PDFService.generateQuotationPDF(quotation, brand);
      await prisma.quotation.update({
        where: { id: quotation.id },
        data: { pdfPath: filename, pdfGeneratedAt: new Date() },
      });

      const filePath = path.resolve(__dirname, '../../storage', path.basename(filename));
      if (!fs.existsSync(filePath)) {
        res.status(500).json({ success: false, message: 'Quotation PDF file missing on server' });
        return;
      }

      const downloadName = `${quotation.quotationId.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(filePath);
    } catch (error: any) {
      console.error('Portal quotation PDF error:', error);
      res.status(500).json({ success: false, message: 'Failed to generate quotation PDF' });
    }
  }

  static async approveQuotation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { id } = req.params;
      const comments = typeof req.body?.comments === 'string' ? req.body.comments.trim() : '';

      const quotation = await prisma.quotation.findFirst({
        where: {
          id,
          clientId: client.id,
          status: { in: CLIENT_VISIBLE_DOC_STATUSES },
        },
      });

      if (!quotation) {
        res.status(404).json({ success: false, message: 'Quotation not found or unauthorized' });
        return;
      }

      if (quotation.status === DocumentStatus.ACCEPTED) {
        res.status(400).json({ success: false, message: 'Quotation is already approved.' });
        return;
      }

      const updated = await prisma.quotation.update({
        where: { id: quotation.id },
        data: {
          status: DocumentStatus.ACCEPTED,
          approvalStatus: ApprovalStatus.APPROVED,
          rejectionReason: null,
        },
      });

      await prisma.approvalLog.create({
        data: {
          entityType: 'QUOTATION',
          entityId: quotation.id,
          quotationId: quotation.id,
          status: ApprovalStatus.APPROVED,
          comments: comments || 'Approved by client via Client Portal',
          requestedById: req.user!.userId,
          reviewerId: req.user!.userId,
        },
      });

      await logAudit(req, 'CLIENT_QUOTATION_APPROVE', 'QUOTATION', quotation.id, null, {
        quotationId: quotation.quotationId,
        comments,
      });

      await ClientPortalController.notifyAdmins(
        'Quotation Approved by Client',
        `${client.companyName} approved quotation ${quotation.quotationId}.`,
        '/quotations'
      );

      res.json({
        success: true,
        message: `Quotation ${quotation.quotationId} approved successfully.`,
        data: updated,
      });
    } catch (error: any) {
      console.error('Portal approve quotation error:', error);
      res.status(500).json({ success: false, message: 'Failed to approve quotation' });
    }
  }

  static async requestQuotationRevision(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { id } = req.params;
      const comments = typeof req.body?.comments === 'string' ? req.body.comments.trim() : '';
      if (!comments) {
        res.status(400).json({
          success: false,
          message: 'Please provide revision details or comments.',
        });
        return;
      }

      const quotation = await prisma.quotation.findFirst({
        where: {
          id,
          clientId: client.id,
          status: { in: CLIENT_VISIBLE_DOC_STATUSES },
        },
      });

      if (!quotation) {
        res.status(404).json({ success: false, message: 'Quotation not found or unauthorized' });
        return;
      }

      const updated = await prisma.quotation.update({
        where: { id: quotation.id },
        data: {
          approvalStatus: ApprovalStatus.MODIFICATION_REQUESTED,
          rejectionReason: comments,
        },
      });

      await prisma.approvalLog.create({
        data: {
          entityType: 'QUOTATION',
          entityId: quotation.id,
          quotationId: quotation.id,
          status: ApprovalStatus.MODIFICATION_REQUESTED,
          comments,
          requestedById: req.user!.userId,
          reviewerId: req.user!.userId,
        },
      });

      await logAudit(req, 'CLIENT_QUOTATION_REVISION_REQUEST', 'QUOTATION', quotation.id, null, {
        quotationId: quotation.quotationId,
        comments,
      });

      await ClientPortalController.notifyAdmins(
        'Quotation Revision Requested',
        `${client.companyName} requested a revision for ${quotation.quotationId}: ${comments}`,
        '/quotations'
      );

      res.json({
        success: true,
        message: `Revision request submitted for quotation ${quotation.quotationId}.`,
        data: updated,
      });
    } catch (error: any) {
      console.error('Portal quotation revision error:', error);
      res.status(500).json({ success: false, message: 'Failed to submit quotation revision request' });
    }
  }

  // ---------------------------------------------------------------------------
  // 6 & 7. INVOICES, PAYMENT RECEIPTS & UTR SUBMISSION
  // ---------------------------------------------------------------------------
  static async listPayments(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const payments = await prisma.payment.findMany({
        where: { clientId: client.id },
        include: {
          invoice: {
            select: {
              id: true,
              invoiceId: true,
              invoiceDate: true,
              dueDate: true,
              totalAmount: true,
              paidAmount: true,
              balanceAmount: true,
              status: true,
            },
          },
        },
        orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }],
      });

      res.json({ success: true, data: payments });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to load payment receipts' });
    }
  }

  static async generatePaymentReceiptPDF(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { id } = req.params;
      const payment = await prisma.payment.findFirst({
        where: {
          id,
          clientId: client.id,
        },
        include: {
          invoice: true,
          client: true,
          recordedBy: { select: { id: true, name: true, employeeId: true } },
          confirmedBy: { select: { id: true, name: true, employeeId: true } },
          reconciledBy: { select: { id: true, name: true, employeeId: true } },
        },
      });

      if (!payment) {
        res.status(404).json({ success: false, message: 'Payment receipt not found or unauthorized' });
        return;
      }

      const brand = await SettingsService.getBrandInfo();
      const filename = await PDFService.generatePaymentReceiptPDF(
        {
          ...payment,
          previousOutstanding:
            Number(payment.invoice.balanceAmount || 0) + Number(payment.amount || 0),
          remainingBalance: Number(payment.invoice.balanceAmount || 0),
        },
        brand
      );

      await prisma.payment.update({
        where: { id: payment.id },
        data: { receiptPath: filename },
      });

      const pdfPath = path.resolve(__dirname, '../../storage', path.basename(filename));
      if (!fs.existsSync(pdfPath)) {
        res.status(500).json({ success: false, message: 'Payment receipt PDF missing on storage' });
        return;
      }

      const downloadName = `${payment.paymentId.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(pdfPath);
    } catch (error: any) {
      console.error('Portal payment receipt PDF error:', error);
      res.status(500).json({ success: false, message: 'Failed to generate payment receipt PDF' });
    }
  }

  static async submitUtrPaymentConfirmation(
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { id } = req.params;
      const { amount, paymentDate, method = 'BANK_TRANSFER', utrNumber, referenceNumber, notes } =
        req.body || {};

      const cleanUtr = String(utrNumber || '').trim();
      const payAmount = Math.round(Number(amount) * 100) / 100;

      if (!Number.isFinite(payAmount) || payAmount <= 0) {
        res.status(400).json({ success: false, message: 'Valid payment amount is required' });
        return;
      }
      if (!cleanUtr) {
        res.status(400).json({ success: false, message: 'UTR / Transaction Reference number is required' });
        return;
      }

      // Strict ownership: invoice MUST belong to authenticated client
      const invoice = await prisma.invoice.findFirst({
        where: {
          id,
          clientId: client.id,
        },
        include: { payments: true },
      });

      if (!invoice) {
        res.status(404).json({ success: false, message: 'Invoice not found or unauthorized' });
        return;
      }

      if (payAmount > invoice.balanceAmount + 0.01) {
        res.status(400).json({
          success: false,
          message: `Payment amount cannot exceed remaining balance (INR ${invoice.balanceAmount})`,
        });
        return;
      }

      const duplicateUtr = await prisma.payment.findFirst({
        where: {
          utrNumber: cleanUtr,
          status: { notIn: [PaymentStatus.REJECTED, PaymentStatus.FAILED] },
        },
      });
      if (duplicateUtr) {
        res.status(400).json({
          success: false,
          message: `UTR "${cleanUtr}" has already been submitted (${duplicateUtr.paymentId}).`,
        });
        return;
      }

      const allowedMethods: PaymentMethod[] = [
        PaymentMethod.BANK_TRANSFER,
        PaymentMethod.UPI,
        PaymentMethod.NEFT_RTGS,
        PaymentMethod.CHEQUE,
        PaymentMethod.ONLINE_GATEWAY,
        PaymentMethod.OTHER,
      ];
      const selectedMethod = allowedMethods.includes(method as PaymentMethod)
        ? (method as PaymentMethod)
        : PaymentMethod.BANK_TRANSFER;

      const paymentId = await generateEntityId('PAYMENT');

      const payment = await prisma.$transaction(async (tx) => {
        const created = await tx.payment.create({
          data: {
            paymentId,
            invoiceId: invoice.id,
            clientId: client.id,
            amount: payAmount,
            paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
            method: selectedMethod,
            utrNumber: cleanUtr,
            referenceNumber: referenceNumber ? String(referenceNumber).trim() : cleanUtr,
            notes: notes ? String(notes).trim() : 'Submitted via Client Portal for finance verification',
            status: PaymentStatus.PENDING_VERIFICATION,
            recordedById: req.user!.userId,
          },
        });

        await tx.bankTransaction.upsert({
          where: { utrNumber: cleanUtr },
          update: {
            amount: payAmount,
            description: `Client portal UTR pending verification: ${invoice.invoiceId} (${paymentId})`,
          },
          create: {
            transactionId: `TXN-${Date.now()}`,
            transactionDate: paymentDate ? new Date(paymentDate) : new Date(),
            amount: payAmount,
            type: 'CREDIT',
            utrNumber: cleanUtr,
            description: `Client portal UTR pending verification: ${invoice.invoiceId} (${paymentId})`,
            matchStatus: 'UNMATCHED',
          },
        });

        return created;
      });

      await logAudit(req, 'CLIENT_SUBMIT_UTR', 'PAYMENT', payment.id, null, {
        paymentId,
        invoiceId: invoice.invoiceId,
        utrNumber: cleanUtr,
        amount: payAmount,
      });

      await ClientPortalController.notifyAdmins(
        'Client UTR Payment Confirmation Submitted',
        `${client.companyName} submitted UTR ${cleanUtr} (INR ${payAmount.toLocaleString('en-IN')}) for ${invoice.invoiceId}.`,
        '/payments'
      );

      res.status(201).json({
        success: true,
        message: `Payment confirmation ${paymentId} submitted for finance verification.`,
        data: payment,
      });
    } catch (error: any) {
      console.error('Portal UTR submission error:', error);
      res.status(500).json({ success: false, message: 'Failed to submit payment confirmation' });
    }
  }

  static async modifyPaymentDenied(_req: AuthenticatedRequest, res: Response): Promise<void> {
    res.status(403).json({
      success: false,
      message: 'Forbidden: Client accounts cannot edit or delete payment records.',
    });
  }

  // ---------------------------------------------------------------------------
  // 8 & 9. PROJECT PROGRESS, DELIVERABLES DOWNLOAD & FEEDBACK
  // ---------------------------------------------------------------------------
  static async listProjects(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { effective } = await ClientRbacService.getEffectiveClientPermissions(req.user!.userId);
      const isSuperAdmin = req.user!.role === Role.SUPER_ADMIN;
      const canViewMilestones =
        isSuperAdmin || effective.PORTAL_PROJECTS.permissions.viewMilestones === 'ALLOW';
      const canDownloadDeliverables =
        isSuperAdmin ||
        (effective.PORTAL_PROJECTS.permissions.downloadDeliverables === 'ALLOW' &&
          effective.PORTAL_DELIVERABLES.enabled &&
          effective.PORTAL_DELIVERABLES.permissions.downloadDeliverables === 'ALLOW');

      const projects = await prisma.project.findMany({
        where: { clientId: client.id },
        select: {
          id: true,
          projectId: true,
          title: true,
          description: true,
          progressPercent: true,
          status: true,
          startDate: true,
          targetEndDate: true,
          stagingUrl: true,
          liveUrl: true,
          milestones: canViewMilestones
            ? {
                select: {
                  id: true,
                  title: true,
                  description: true,
                  dueDate: true,
                  status: true,
                  progressPercent: true,
                  order: true,
                },
                orderBy: { order: 'asc' },
              }
            : false,
          documents: canDownloadDeliverables
            ? {
                where: { isClientVisible: true },
                select: {
                  id: true,
                  title: true,
                  fileName: true,
                  fileSize: true,
                  mimeType: true,
                  category: true,
                  createdAt: true,
                },
                orderBy: { createdAt: 'desc' },
              }
            : false,
          activities: {
            where: { type: 'CLIENT_FEEDBACK' },
            select: {
              id: true,
              activityId: true,
              summary: true,
              details: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 15,
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ success: true, data: projects });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve client projects' });
    }
  }

  static async getProjectDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { effective } = await ClientRbacService.getEffectiveClientPermissions(req.user!.userId);
      const isSuperAdmin = req.user!.role === Role.SUPER_ADMIN;
      const canViewMilestones =
        isSuperAdmin || effective.PORTAL_PROJECTS.permissions.viewMilestones === 'ALLOW';
      const canDownloadDeliverables =
        isSuperAdmin ||
        (effective.PORTAL_PROJECTS.permissions.downloadDeliverables === 'ALLOW' &&
          effective.PORTAL_DELIVERABLES.enabled &&
          effective.PORTAL_DELIVERABLES.permissions.downloadDeliverables === 'ALLOW');

      const { projectId } = req.params;
      const project = await prisma.project.findFirst({
        where: { id: projectId, clientId: client.id },
        select: {
          id: true,
          projectId: true,
          title: true,
          description: true,
          progressPercent: true,
          status: true,
          startDate: true,
          targetEndDate: true,
          stagingUrl: true,
          liveUrl: true,
          milestones: canViewMilestones
            ? {
                select: {
                  id: true,
                  title: true,
                  description: true,
                  dueDate: true,
                  status: true,
                  progressPercent: true,
                  order: true,
                },
                orderBy: { order: 'asc' },
              }
            : false,
          documents: canDownloadDeliverables
            ? {
                where: { isClientVisible: true },
                select: {
                  id: true,
                  title: true,
                  fileName: true,
                  fileSize: true,
                  mimeType: true,
                  category: true,
                  createdAt: true,
                },
                orderBy: { createdAt: 'desc' },
              }
            : false,
          activities: {
            where: { type: 'CLIENT_FEEDBACK' },
            select: {
              id: true,
              activityId: true,
              summary: true,
              details: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 15,
          },
        },
      });

      if (!project) {
        res.status(404).json({ success: false, message: 'Project not found or unauthorized' });
        return;
      }

      res.json({ success: true, data: project });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve project' });
    }
  }

  static async downloadDeliverable(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { projectId, docId } = req.params;
      const doc = await prisma.document.findFirst({
        where: {
          id: docId,
          projectId,
          isClientVisible: true,
          project: { clientId: client.id },
        },
      });

      if (!doc) {
        res.status(404).json({
          success: false,
          message: 'Approved deliverable not found or unauthorized',
        });
        return;
      }

      let absPath = resolvePrivateProjectFilePath(doc.filePath);
      if (!absPath || !fs.existsSync(absPath)) {
        const legacyUploadsRoot = path.resolve(__dirname, '../../uploads');
        const legacyCandidate = path.resolve(legacyUploadsRoot, path.basename(doc.filePath));
        if (legacyCandidate.startsWith(legacyUploadsRoot + path.sep) && fs.existsSync(legacyCandidate)) {
          absPath = legacyCandidate;
        } else {
          res.status(404).json({ success: false, message: 'Deliverable file not found on storage' });
          return;
        }
      }

      const safeName = path.basename(doc.fileName || doc.title || 'deliverable').replace(/[\r\n"]/g, '_');
      res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      fs.createReadStream(absPath).pipe(res);
    } catch (error: any) {
      console.error('Portal deliverable download error:', error);
      res.status(500).json({ success: false, message: 'Failed to download deliverable' });
    }
  }

  static async submitProjectFeedback(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { projectId } = req.params;
      const feedback = typeof req.body?.feedback === 'string' ? req.body.feedback.trim() : '';
      if (!feedback) {
        res.status(400).json({ success: false, message: 'Feedback message is required' });
        return;
      }

      const project = await prisma.project.findFirst({
        where: { id: projectId, clientId: client.id },
      });
      if (!project) {
        res.status(404).json({ success: false, message: 'Project not found or unauthorized' });
        return;
      }

      const activityId = await generateEntityId('ACTIVITY');
      const activity = await prisma.activity.create({
        data: {
          activityId,
          type: 'CLIENT_FEEDBACK',
          summary: `Client feedback on ${project.projectId}`,
          details: feedback,
          projectId: project.id,
          clientId: client.id,
          userId: req.user!.userId,
        },
      });

      await logAudit(req, 'CLIENT_PROJECT_FEEDBACK', 'PROJECT', project.id, null, {
        projectId: project.projectId,
        feedback,
      });

      res.status(201).json({
        success: true,
        message: 'Project feedback submitted successfully.',
        data: activity,
      });
    } catch (error: any) {
      console.error('Portal project feedback error:', error);
      res.status(500).json({ success: false, message: 'Failed to submit project feedback' });
    }
  }

  static async modifyProjectDenied(_req: AuthenticatedRequest, res: Response): Promise<void> {
    res.status(403).json({
      success: false,
      message: 'Forbidden: Client accounts cannot modify internal project records.',
    });
  }

  // ---------------------------------------------------------------------------
  // 10. SUPPORT TICKETS
  // ---------------------------------------------------------------------------
  static async listSupportTickets(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const tickets = await prisma.supportTicket.findMany({
        where: { clientId: client.id },
        include: {
          replies: {
            where: { isInternal: false },
            include: {
              user: { select: { id: true, name: true, role: true } },
              attachments: {
                select: {
                  id: true,
                  originalName: true,
                  mimeType: true,
                  fileSize: true,
                  createdAt: true,
                },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
          attachments: {
            where: { replyId: null },
            select: {
              id: true,
              originalName: true,
              mimeType: true,
              fileSize: true,
              createdAt: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ success: true, data: tickets });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to load support tickets' });
    }
  }

  static async getSupportTicketById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { id } = req.params;
      const ticket = await prisma.supportTicket.findFirst({
        where: { id, clientId: client.id },
        include: {
          replies: {
            where: { isInternal: false },
            include: {
              user: { select: { id: true, name: true, role: true } },
              attachments: {
                select: {
                  id: true,
                  originalName: true,
                  mimeType: true,
                  fileSize: true,
                  createdAt: true,
                },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
          attachments: {
            where: { replyId: null },
            select: {
              id: true,
              originalName: true,
              mimeType: true,
              fileSize: true,
              createdAt: true,
            },
          },
        },
      });

      if (!ticket) {
        res.status(404).json({ success: false, message: 'Support ticket not found or unauthorized' });
        return;
      }

      res.json({ success: true, data: ticket });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to load support ticket' });
    }
  }

  static async createSupportTicket(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { subject, description, priority = 'MEDIUM' } = req.body || {};
      if (!subject || !description) {
        res.status(400).json({ success: false, message: 'Subject and description are required' });
        return;
      }

      const uploadedFiles = (req.files as Express.Multer.File[]) || [];
      if (uploadedFiles.length > 0 && req.user!.role === Role.CLIENT) {
        const canUpload = await ClientRbacService.hasClientPermission(
          req.user!.userId,
          req.user!.role,
          'PORTAL_SUPPORT_TICKETS',
          'uploadAttachments'
        );
        if (!canUpload) {
          res.status(403).json({
            success: false,
            message: 'Forbidden: Uploading attachments to support tickets is disabled for your account.',
          });
          return;
        }
      }

      const ticketId = await generateEntityId('TICKET');
      const allowedPriorities: Priority[] = [
        Priority.LOW,
        Priority.MEDIUM,
        Priority.HIGH,
        Priority.URGENT,
      ];
      const safePriority = allowedPriorities.includes(priority as Priority)
        ? (priority as Priority)
        : Priority.MEDIUM;

      const ticket = await prisma.supportTicket.create({
        data: {
          ticketId,
          clientId: client.id,
          subject: String(subject).trim(),
          description: String(description).trim(),
          priority: safePriority,
          status: 'OPEN',
          createdById: req.user!.userId,
        },
      });

      if (uploadedFiles.length > 0) {
        for (const file of uploadedFiles) {
          const saved = await savePrivateTicketFile(ticket.id, file);
          await prisma.supportTicketAttachment.create({
            data: {
              ticketId: ticket.id,
              uploadedById: req.user!.userId,
              originalName: saved.originalName,
              storedName: saved.storedName,
              mimeType: saved.mimeType,
              fileSize: saved.fileSize,
              storagePath: saved.storagePath,
            },
          });
        }
      }

      const fullTicket = await prisma.supportTicket.findUnique({
        where: { id: ticket.id },
        include: {
          replies: true,
          attachments: {
            select: {
              id: true,
              originalName: true,
              mimeType: true,
              fileSize: true,
              createdAt: true,
            },
          },
        },
      });

      res.status(201).json({
        success: true,
        message: `Support ticket ${ticketId} submitted successfully`,
        data: fullTicket,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to submit ticket' });
    }
  }

  static async replySupportTicket(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { id } = req.params;
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (!message) {
        res.status(400).json({ success: false, message: 'Reply message is required' });
        return;
      }

      const ticket = await prisma.supportTicket.findFirst({
        where: { id, clientId: client.id },
      });
      if (!ticket) {
        res.status(404).json({ success: false, message: 'Support ticket not found or unauthorized' });
        return;
      }

      const uploadedFiles = (req.files as Express.Multer.File[]) || [];
      if (uploadedFiles.length > 0 && req.user!.role === Role.CLIENT) {
        const canUpload = await ClientRbacService.hasClientPermission(
          req.user!.userId,
          req.user!.role,
          'PORTAL_SUPPORT_TICKETS',
          'uploadAttachments'
        );
        if (!canUpload) {
          res.status(403).json({
            success: false,
            message: 'Forbidden: Uploading attachments to support tickets is disabled for your account.',
          });
          return;
        }
      }

      const reply = await prisma.supportTicketReply.create({
        data: {
          ticketId: ticket.id,
          userId: req.user!.userId,
          message,
          isInternal: false,
        },
      });

      if (uploadedFiles.length > 0) {
        for (const file of uploadedFiles) {
          const saved = await savePrivateTicketFile(ticket.id, file);
          await prisma.supportTicketAttachment.create({
            data: {
              ticketId: ticket.id,
              replyId: reply.id,
              uploadedById: req.user!.userId,
              originalName: saved.originalName,
              storedName: saved.storedName,
              mimeType: saved.mimeType,
              fileSize: saved.fileSize,
              storagePath: saved.storagePath,
            },
          });
        }
      }

      const fullReply = await prisma.supportTicketReply.findUnique({
        where: { id: reply.id },
        include: {
          user: { select: { id: true, name: true, role: true } },
          attachments: {
            select: {
              id: true,
              originalName: true,
              mimeType: true,
              fileSize: true,
              createdAt: true,
            },
          },
        },
      });

      res.status(201).json({
        success: true,
        message: 'Reply posted to support ticket.',
        data: fullReply,
      });
    } catch (error: any) {
      console.error('Portal ticket reply error:', error);
      res.status(500).json({ success: false, message: 'Failed to post ticket reply' });
    }
  }

  static async downloadTicketAttachment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { id, attachmentId } = req.params;
      const attachment = await prisma.supportTicketAttachment.findFirst({
        where: {
          id: attachmentId,
          ticketId: id,
          ticket: { clientId: client.id },
        },
      });

      if (!attachment) {
        res.status(404).json({ success: false, message: 'Attachment not found or unauthorized' });
        return;
      }

      const absPath = resolvePrivateTicketFilePath(attachment.storagePath);
      if (!absPath || !fs.existsSync(absPath)) {
        res.status(404).json({ success: false, message: 'Attachment file missing on storage' });
        return;
      }

      const safeName = path.basename(attachment.originalName || 'attachment').replace(/[\r\n"]/g, '_');
      res.setHeader('Content-Type', attachment.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      fs.createReadStream(absPath).pipe(res);
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to download attachment' });
    }
  }

  static async deleteTicketDenied(_req: AuthenticatedRequest, res: Response): Promise<void> {
    res.status(403).json({
      success: false,
      message: 'Forbidden: Client accounts cannot delete support tickets.',
    });
  }

  // ---------------------------------------------------------------------------
  // 11. MY PROFILE (VIEW, EDIT CONTACT, CHANGE PASSWORD, LEGAL/GST REQUEST)
  // ---------------------------------------------------------------------------
  static async getProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const [changeRequests, access] = await Promise.all([
        prisma.clientProfileChangeRequest.findMany({
          where: { clientId: client.id },
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
        ClientRbacService.getEffectiveClientPermissions(req.user!.userId),
      ]);

      res.json({
        success: true,
        data: {
          profile: {
            id: client.id,
            clientId: client.clientId,
            companyName: client.companyName,
            clientType: client.clientType,
            industryName: client.industryName,
            contactPerson: client.contactPerson,
            designation: client.designation,
            phone: client.phone,
            whatsappNumber: client.whatsappNumber,
            alternatePhone: client.alternatePhone,
            email: client.email,
            website: client.website,
            billingAddress: client.billingAddress,
            shippingAddress: client.shippingAddress,
            city: client.city,
            state: client.state,
            country: client.country,
            postalCode: client.postalCode,
            gstin: client.gstin,
            panNumber: client.panNumber,
            preferredPaymentMode: client.preferredPaymentMode,
          },
          changeRequests,
          permissions: access.effective.PORTAL_PROFILE,
        },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve client profile' });
    }
  }

  static async updatePermittedContactDetails(
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const {
        contactPerson,
        designation,
        phone,
        whatsappNumber,
        alternatePhone,
        website,
        shippingAddress,
        preferredPaymentMode,
      } = req.body || {};

      const updateData: Record<string, unknown> = {};
      if (typeof contactPerson === 'string' && contactPerson.trim()) {
        updateData.contactPerson = contactPerson.trim();
      }
      if (designation !== undefined) {
        updateData.designation = designation ? String(designation).trim() : null;
      }
      if (typeof phone === 'string' && phone.trim()) {
        updateData.phone = phone.trim();
      }
      if (whatsappNumber !== undefined) {
        updateData.whatsappNumber = whatsappNumber ? String(whatsappNumber).trim() : null;
      }
      if (alternatePhone !== undefined) {
        updateData.alternatePhone = alternatePhone ? String(alternatePhone).trim() : null;
      }
      if (website !== undefined) {
        updateData.website = website ? String(website).trim() : null;
      }
      if (shippingAddress !== undefined) {
        updateData.shippingAddress = shippingAddress ? String(shippingAddress).trim() : null;
      }
      if (preferredPaymentMode !== undefined) {
        updateData.preferredPaymentMode = preferredPaymentMode
          ? String(preferredPaymentMode).trim()
          : null;
      }

      if (Object.keys(updateData).length === 0) {
        res.status(400).json({ success: false, message: 'No permitted contact fields provided' });
        return;
      }

      const updated = await prisma.client.update({
        where: { id: client.id },
        data: updateData,
      });

      if (updateData.contactPerson || updateData.phone) {
        await prisma.user.update({
          where: { id: req.user!.userId },
          data: {
            ...(updateData.contactPerson ? { name: String(updateData.contactPerson) } : {}),
            ...(updateData.phone ? { phone: String(updateData.phone) } : {}),
          },
        }).catch(() => {});
      }

      await logAudit(req, 'CLIENT_UPDATE_CONTACT', 'CLIENT', client.id, null, updateData);

      res.json({
        success: true,
        message: 'Contact details updated successfully.',
        data: updated,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update contact details' });
    }
  }

  static async requestLegalGstInfoChange(
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const decision = await ClientRbacService.getClientPermissionDecision(
        req.user!.userId,
        req.user!.role,
        'PORTAL_PROFILE',
        'changeLegalGstInfo'
      );

      if (decision === 'DENY') {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Updating GST or legal company information is disabled for your account.',
        });
        return;
      }

      const {
        companyName,
        gstin,
        panNumber,
        billingAddress,
        city,
        state,
        postalCode,
        country,
        reason,
      } = req.body || {};

      const cleanGst = gstin !== undefined ? String(gstin).trim().toUpperCase() : undefined;
      if (cleanGst && !GSTIN_REGEX.test(cleanGst)) {
        res.status(400).json({
          success: false,
          message: 'Invalid GSTIN format. Expected 15-character Indian GSTIN.',
        });
        return;
      }

      const requestedChanges: Record<string, string | null> = {};
      const previousValues: Record<string, string | null> = {};

      const fields: Array<[string, unknown, string | null]> = [
        ['companyName', companyName, client.companyName],
        ['gstin', cleanGst, client.gstin],
        [
          'panNumber',
          panNumber !== undefined ? String(panNumber).trim().toUpperCase() : undefined,
          client.panNumber,
        ],
        ['billingAddress', billingAddress, client.billingAddress],
        ['city', city, client.city],
        ['state', state, client.state],
        ['postalCode', postalCode, client.postalCode],
        ['country', country, client.country],
      ];

      for (const [field, rawNew, oldVal] of fields) {
        if (rawNew !== undefined && String(rawNew).trim() !== String(oldVal ?? '').trim()) {
          requestedChanges[field] = String(rawNew).trim();
          previousValues[field] = oldVal ?? null;
        }
      }

      if (Object.keys(requestedChanges).length === 0) {
        res.status(400).json({
          success: false,
          message: 'No changes to GST or legal company information detected.',
        });
        return;
      }

      if (decision === 'ALLOW') {
        const updated = await prisma.client.update({
          where: { id: client.id },
          data: requestedChanges,
        });

        await logAudit(
          req,
          'CLIENT_UPDATE_LEGAL_INFO',
          'CLIENT',
          client.id,
          previousValues,
          requestedChanges
        );

        res.json({
          success: true,
          requiresAdminApproval: false,
          message: 'GST & legal company information updated successfully.',
          data: updated,
        });
        return;
      }

      // Default: REQUIRE_ADMIN_APPROVAL
      const requestRec = await prisma.clientProfileChangeRequest.create({
        data: {
          clientId: client.id,
          requestedById: req.user!.userId,
          requestedChanges,
          previousValues,
          reason: reason
            ? String(reason).trim()
            : 'Client requested GST / legal information update',
          status: ApprovalStatus.SUBMITTED,
        },
      });

      await logAudit(
        req,
        'CLIENT_LEGAL_INFO_CHANGE_REQUEST',
        'CLIENT',
        client.id,
        previousValues,
        requestedChanges
      );

      await ClientPortalController.notifyAdmins(
        'Client GST / Legal Info Change Request',
        `${client.companyName} (${client.clientId}) requested a GST / legal company profile update requiring Admin approval.`,
        '/clients'
      );

      res.status(202).json({
        success: true,
        requiresAdminApproval: true,
        message:
          'Change request submitted for Admin approval. Live billing records remain unchanged until approved.',
        data: requestRec,
      });
    } catch (error: any) {
      console.error('Portal legal info change request error:', error);
      res.status(500).json({ success: false, message: 'Failed to process GST / legal info update' });
    }
  }

  static async changePassword(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { oldPassword, newPassword } = req.body || {};
      if (!oldPassword || !newPassword || String(newPassword).length < 6) {
        res.status(400).json({
          success: false,
          message: 'Current password and new password (min 6 characters) are required',
        });
        return;
      }

      const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
      if (!user) {
        res.status(404).json({ success: false, message: 'User not found' });
        return;
      }

      const isMatch = await AuthService.verifyPassword(String(oldPassword), user.passwordHash);
      if (!isMatch) {
        res.status(400).json({ success: false, message: 'Current password does not match' });
        return;
      }

      const newHash = await AuthService.hashPassword(String(newPassword));
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash },
      });

      await logAudit(req, 'CLIENT_CHANGE_PASSWORD', 'USER', user.id, null, { email: user.email });

      res.json({ success: true, message: 'Password updated successfully.' });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to change password' });
    }
  }
}
