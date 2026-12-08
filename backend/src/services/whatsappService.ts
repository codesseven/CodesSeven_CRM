import axios from 'axios';
import { prisma } from '../config/prisma';
import { CommunicationChannel, CommunicationStatus } from '@prisma/client';
import { SettingsService } from './settingsService';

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
   * Test live WhatsApp Business Cloud API connectivity against Meta Graph API
   */
  static async testConnection(): Promise<{
    success: boolean;
    status: 'CONNECTED' | 'DISABLED' | 'NOT_CONFIGURED' | 'ERROR';
    message: string;
    details?: {
      phoneNumberId?: string;
      wabaId?: string;
      displayPhoneNumber?: string;
      verifiedName?: string;
      qualityRating?: string;
    };
  }> {
    const cfg = await SettingsService.getWhatsAppConfig();

    const saveTestStatus = async (status: string) => {
      try {
        await prisma.systemSetting.upsert({
          where: { key: 'WHATSAPP_LAST_TEST_STATUS' },
          update: { value: status },
          create: { key: 'WHATSAPP_LAST_TEST_STATUS', value: status, category: 'WHATSAPP', isPublic: false },
        });
        await prisma.systemSetting.upsert({
          where: { key: 'WHATSAPP_LAST_TEST_AT' },
          update: { value: new Date().toISOString() },
          create: { key: 'WHATSAPP_LAST_TEST_AT', value: new Date().toISOString(), category: 'WHATSAPP', isPublic: false },
        });
      } catch {
        // non-fatal status update
      }
    };

    if (!cfg.enabled) {
      await saveTestStatus('DISABLED');
      return {
        success: false,
        status: 'DISABLED',
        message: 'WhatsApp Business Cloud API integration is currently disabled. Enable it and save settings first.',
      };
    }

    if (!cfg.phoneNumberId || !cfg.accessToken) {
      await saveTestStatus('NOT_CONFIGURED');
      return {
        success: false,
        status: 'NOT_CONFIGURED',
        message: 'Phone Number ID and Permanent Access Token are required to verify Meta Cloud API connectivity.',
      };
    }

    try {
      const url = `https://graph.facebook.com/${cfg.apiVersion}/${encodeURIComponent(cfg.phoneNumberId)}`;
      const response = await axios.get(url, {
        params: { fields: 'display_phone_number,verified_name,quality_rating' },
        headers: { Authorization: `Bearer ${cfg.accessToken}` },
        timeout: 12000,
      });

      await saveTestStatus('CONNECTED');

      return {
        success: true,
        status: 'CONNECTED',
        message: `Connected to Meta WhatsApp Cloud API (${response.data?.verified_name || cfg.phoneNumberId}).`,
        details: {
          phoneNumberId: cfg.phoneNumberId,
          wabaId: cfg.wabaId || undefined,
          displayPhoneNumber: response.data?.display_phone_number,
          verifiedName: response.data?.verified_name,
          qualityRating: response.data?.quality_rating,
        },
      };
    } catch (error: any) {
      const errMsg =
        error?.response?.data?.error?.message ||
        error?.message ||
        'Unable to reach Meta Graph API.';
      await saveTestStatus('ERROR');
      return {
        success: false,
        status: 'ERROR',
        message: `Connection verification failed: ${errMsg}`,
      };
    }
  }

  /**
   * Send WhatsApp template or text message via Official WhatsApp Business Cloud API
   */
  static async sendMessage(options: WhatsAppMessageOptions): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const cfg = await SettingsService.getWhatsAppConfig();
    const isEnabled = cfg.enabled;
    const phoneNumberId = cfg.phoneNumberId;
    const accessToken = cfg.accessToken;
    const apiVersion = cfg.apiVersion || 'v21.0';

    const normalizedRecipient = this.cleanPhoneNumber(options.toPhone);

    const log = await prisma.communicationLog.create({
      data: {
        channel: CommunicationChannel.WHATSAPP,
        recipient: normalizedRecipient,
        templateName: options.templateName,
        payload: JSON.stringify({
          toPhone: normalizedRecipient,
          templateName: options.templateName,
          templateLanguage: options.templateLanguage,
        }),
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
      const errorMsg =
        'WhatsApp Business Cloud API is not configured or disabled in Settings. Configure Phone Number ID, Access Token, and enable the integration.';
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
      const url = `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(phoneNumberId)}/messages`;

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
        timeout: 15000,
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
      console.error('WhatsApp API sending failed:', errorDetail);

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
  static async verifyWebhook(mode: string, token: string, challenge: string): Promise<{ valid: boolean; challenge?: string }> {
    const cfg = await SettingsService.getWhatsAppConfig();
    const verifyToken = cfg.verifyToken || 'codesseven_crm_whatsapp_verify_token_2026';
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

      if (value?.statuses && value.statuses.length > 0) {
        for (const statusObj of value.statuses) {
          const wamid = statusObj.id;
          const status = statusObj.status;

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
