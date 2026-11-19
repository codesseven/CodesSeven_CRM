import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { DocumentStatus, Priority } from '@prisma/client';

export class ClientPortalController {
  private static async getClientForUser(userId: string) {
    return prisma.client.findFirst({
      where: { userId },
    });
  }

  static async getPortalDashboard(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'No client profile associated with this account' });
        return;
      }

      const [proposals, quotations, invoices, projects, tickets] = await Promise.all([
        prisma.proposal.findMany({
          where: { clientId: client.id, status: { in: [DocumentStatus.SENT, DocumentStatus.ACCEPTED] } },
          select: { id: true, proposalId: true, title: true, totalAmount: true, status: true, validUntil: true, createdAt: true, pdfPath: true },
        }),
        prisma.quotation.findMany({
          where: { clientId: client.id, status: { in: [DocumentStatus.SENT, DocumentStatus.ACCEPTED] } },
          select: { id: true, quotationId: true, title: true, totalAmount: true, status: true, validUntil: true, createdAt: true, pdfPath: true },
        }),
        prisma.invoice.findMany({
          where: { clientId: client.id },
          select: { id: true, invoiceId: true, invoiceDate: true, dueDate: true, totalAmount: true, paidAmount: true, balanceAmount: true, status: true, pdfPath: true },
        }),
        prisma.project.findMany({
          where: { clientId: client.id },
          select: { id: true, projectId: true, title: true, progressPercent: true, status: true, startDate: true, targetEndDate: true, stagingUrl: true, liveUrl: true },
        }),
        prisma.supportTicket.findMany({
          where: { clientId: client.id },
          orderBy: { createdAt: 'desc' },
        }),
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
          },
          financialSummary: {
            totalBilled,
            totalPaid,
            totalOutstanding,
          },
          proposals,
          quotations,
          invoices,
          projects,
          tickets,
        },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve client portal dashboard' });
    }
  }

  static async getProjectDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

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
          milestones: {
            select: { id: true, title: true, description: true, dueDate: true, status: true, order: true },
            orderBy: { order: 'asc' },
          },
          documents: {
            where: { isClientVisible: true },
            select: { id: true, title: true, fileName: true, filePath: true, fileSize: true, createdAt: true },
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

  static async createSupportTicket(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const client = await ClientPortalController.getClientForUser(req.user!.userId);
      if (!client) {
        res.status(403).json({ success: false, message: 'Access denied' });
        return;
      }

      const { subject, description, priority = 'MEDIUM' } = req.body;
      if (!subject || !description) {
        res.status(400).json({ success: false, message: 'Subject and description are required' });
        return;
      }

      const ticketId = await generateEntityId('TICKET');

      const ticket = await prisma.supportTicket.create({
        data: {
          ticketId,
          clientId: client.id,
          subject,
          description,
          priority: priority as Priority,
          status: 'OPEN',
          createdById: req.user!.userId,
        },
      });

      res.status(201).json({
        success: true,
        message: `Support ticket ${ticketId} submitted successfully`,
        data: ticket,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to submit ticket' });
    }
  }
}
