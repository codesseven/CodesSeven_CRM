import axios from 'axios';
import { prisma } from '../config/prisma';
import { CommunicationChannel, CommunicationStatus } from '@prisma/client';

export interface WhatsAppMessageOptions {
  toPhone: string;
  templateName: string;
  templateLanguage?: string;
  components?: any[];
  customText?: string;
  leadId?: string;
  clientId?: string;
  proposalId?: string;
  quotationId?: string;
  invoiceId?: string;
  userId?: string;
}

export class WhatsAppService {
  /**
   * Normalize phone number to E.164 without '+' or leading zeros
   */
  static cleanPhoneNumber(phone: string): string {
    let clean = phone.replace(/[^\d]/g, '');
    if (clean.length === 10) {
      clean = '91' + clean; // Default to India country code if 10 digits
    }
    return clean;
  }

  /**
   * Send WhatsApp template or text message via Official WhatsApp Business Cloud API
   */
  static async sendMessage(options: WhatsAppMessageOptions): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const isEnabled = process.env.WHATSAPP_API_ENABLED === 'true';
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const apiVersion = process.env.WHATSAPP_API_VERSION || 'v21.0';

    const normalizedRecipient = this.cleanPhoneNumber(options.toPhone);

    // Create log record
    const log = await prisma.communicationLog.create({
      data: {
        channel: CommunicationChannel.WHATSAPP,
        recipient: normalizedRecipient,
        templateName: options.templateName,
        payload: JSON.stringify(options),
        status: CommunicationStatus.PENDING,
        leadId: options.leadId || null,
        clientId: options.clientId || null,
        proposalId: options.proposalId || null,
        quotationId: options.quotationId || null,
        invoiceId: options.invoiceId || null,
        sentById: options.userId || null,
      },
    });

    if (!isEnabled || !phoneNumberId || !accessToken) {
      const errorMsg = 'WhatsApp Business Cloud API is not configured or disabled in settings. Set WHATSAPP_API_ENABLED=true and configure API credentials in Settings.';
      await prisma.communicationLog.update({
        where: { id: log.id },
        data: {
          status: CommunicationStatus.FAILED,
          errorReason: errorMsg,
        },
      });
      return { success: false, error: errorMsg };
    }

    try {
      const url = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;

      let body: any;
      if (options.templateName && options.templateName !== 'CUSTOM_TEXT') {
        body = {
          messaging_product: 'whatsapp',
          to: normalizedRecipient,
          type: 'template',
          template: {
            name: options.templateName.toLowerCase(),
            language: { code: options.templateLanguage || 'en' },
            components: options.components || [],
          },
        };
      } else {
        body = {
          messaging_product: 'whatsapp',
          to: normalizedRecipient,
          type: 'text',
          text: {
            preview_url: true,
            body: options.customText || '',
          },
        };
      }

      const response = await axios.post(url, body, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      });

      const messageId = response.data?.messages?.[0]?.id;

      await prisma.communicationLog.update({
        where: { id: log.id },
        data: {
          status: CommunicationStatus.SENT,
          externalMessageId: messageId,
          sentAt: new Date(),
        },
      });

      return { success: true, messageId };
    } catch (error: any) {
      const errorDetail = error?.response?.data?.error?.message || error?.message || 'Meta API error';
      console.error('WhatsApp API sending failed:', error?.response?.data || error?.message);

      await prisma.communicationLog.update({
        where: { id: log.id },
        data: {
          status: CommunicationStatus.FAILED,
          errorReason: errorDetail,
        },
      });

      return { success: false, error: errorDetail };
    }
  }

  /**
   * Handle Webhook Verification (Meta GET /webhook)
   */
  static verifyWebhook(mode: string, token: string, challenge: string): { valid: boolean; challenge?: string } {
    const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN || 'codesseven_crm_whatsapp_verify_token_2026';
    if (mode === 'subscribe' && token === verifyToken) {
      return { valid: true, challenge };
    }
    return { valid: false };
  }

  /**
   * Handle Inbound Webhook Status updates (POST /webhook)
   * Tracks SENT -> DELIVERED -> READ -> FAILED
   */
  static async handleWebhookEvent(eventBody: any): Promise<void> {
    try {
      const entry = eventBody.entry?.[0];
      const changes = entry?.changes?.[0];
      const value = changes?.value;

      // Status updates
      if (value?.statuses && value.statuses.length > 0) {
        for (const statusObj of value.statuses) {
          const wamid = statusObj.id;
          const status = statusObj.status; // sent, delivered, read, failed

          let mappedStatus: CommunicationStatus = CommunicationStatus.SENT;
          if (status === 'delivered') mappedStatus = CommunicationStatus.DELIVERED;
          if (status === 'read') mappedStatus = CommunicationStatus.READ;
          if (status === 'failed') mappedStatus = CommunicationStatus.FAILED;

          const errorReason = statusObj.errors?.[0]?.message;

          await prisma.communicationLog.updateMany({
            where: { externalMessageId: wamid },
            data: {
              status: mappedStatus,
              errorReason: errorReason || undefined,
            },
          });
        }
      }
    } catch (error) {
      console.error('Error handling WhatsApp webhook status:', error);
    }
  }
}
