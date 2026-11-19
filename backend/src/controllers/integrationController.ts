import { Request, Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { WhatsAppService } from '../services/whatsappService';
import { EmailService } from '../services/emailService';

export class IntegrationController {
  /**
   * WhatsApp Webhook Verification GET
   */
  static verifyWhatsAppWebhook(req: Request, res: Response): void {
    const mode = req.query['hub.mode'] as string;
    const token = req.query['hub.verify_token'] as string;
    const challenge = req.query['hub.challenge'] as string;

    const verification = WhatsAppService.verifyWebhook(mode, token, challenge);
    if (verification.valid) {
      res.status(200).send(verification.challenge);
    } else {
      res.sendStatus(403);
    }
  }

  /**
   * WhatsApp Webhook Inbound Event POST
   */
  static async handleWhatsAppWebhookEvent(req: Request, res: Response): Promise<void> {
    try {
      await WhatsAppService.handleWebhookEvent(req.body);
      res.status(200).send('EVENT_RECEIVED');
    } catch (error) {
      console.error('Webhook error:', error);
      res.status(500).send('Internal Error');
    }
  }

  /**
   * List communication logs
   */
  static async listCommunicationLogs(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { channel, status, limit = '50' } = req.query;
      const where: any = {};
      if (channel) where.channel = channel;
      if (status) where.status = status;

      const logs = await prisma.communicationLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: parseInt(String(limit), 10) || 50,
      });

      res.json({ success: true, data: logs });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve communication logs' });
    }
  }

  /**
   * Send test email
   */
  static async sendTestEmail(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { to } = req.body;
      if (!to) {
        res.status(400).json({ success: false, message: 'Recipient email required' });
        return;
      }

      const result = await EmailService.sendEmail({
        to,
        subject: 'CodesSeven Technologies - Live CRM Email Integration Test',
        htmlContent: '<p>This is a verified test email sent from the CodesSeven CRM platform.</p>',
        userId: req.user!.userId,
      });

      res.json(result);
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  }

  /**
   * Send test WhatsApp message
   */
  static async sendTestWhatsApp(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { toPhone } = req.body;
      if (!toPhone) {
        res.status(400).json({ success: false, message: 'Recipient phone number required' });
        return;
      }

      const result = await WhatsAppService.sendMessage({
        toPhone,
        templateName: 'CUSTOM_TEXT',
        customText: 'CodesSeven Technologies: Official WhatsApp Business API Integration Verified.',
        userId: req.user!.userId,
      });

      res.json(result);
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
}
