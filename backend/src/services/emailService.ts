import nodemailer from 'nodemailer';
import axios from 'axios';
import path from 'path';
import fs from 'fs';
import { prisma } from '../config/prisma';
import { CommunicationChannel, CommunicationStatus } from '@prisma/client';
import { SettingsService } from './settingsService';

export interface EmailOptions {
  to: string;
  subject: string;
  templateName?: string;
  htmlContent: string;
  cc?: string[];
  bcc?: string[];
  attachmentPath?: string;
  attachmentName?: string;
  leadId?: string;
  clientId?: string;
  proposalId?: string;
  quotationId?: string;
  invoiceId?: string;
  userId?: string;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function interpolateTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key) => {
    return key in vars ? vars[key] : '';
  });
}

export class EmailService {
  private static async getTransporterWithFallback(): Promise<{
    transporter: nodemailer.Transporter;
    from: string;
    isDemoFallback: boolean;
  }> {
    const emailCfg = await SettingsService.getEmailConfig();
    const smtpUser = emailCfg.smtpUser;
    const smtpPass = emailCfg.smtpPass;
    const fromAddress = `${emailCfg.senderName} <${emailCfg.senderEmail}>`;

    if (smtpUser && smtpPass && emailCfg.smtpHost) {
      const transporter = nodemailer.createTransport({
        host: emailCfg.smtpHost,
        port: emailCfg.smtpPort,
        secure: emailCfg.smtpSecure || emailCfg.smtpPort === 465,
        auth: { user: smtpUser, pass: smtpPass },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
      });
      return { transporter, from: fromAddress, isDemoFallback: false };
    }

    console.log('\n📧 [DEMO] No SMTP credentials found. Creating Ethereal demo email account...');
    const testAccount = await nodemailer.createTestAccount();
    const transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: { user: testAccount.user, pass: testAccount.pass },
    });
    return { transporter, from: `${emailCfg.senderName} <${testAccount.user}>`, isDemoFallback: true };
  }

  /**
   * Verify real SMTP connection and send a live test email (never fakes success when SMTP is missing).
   */
  static async testSmtpConnection(
    recipientEmail: string,
    userId?: string
  ): Promise<{ success: boolean; message: string; messageId?: string }> {
    const emailCfg = await SettingsService.getEmailConfig();
    const brand = await SettingsService.getBrandInfo();

    if (!emailCfg.smtpHost || !emailCfg.smtpUser || !emailCfg.smtpPass) {
      return {
        success: false,
        message: 'SMTP Host, SMTP Username, and SMTP Password must be configured and saved before testing.',
      };
    }

    const transporter = nodemailer.createTransport({
      host: emailCfg.smtpHost,
      port: emailCfg.smtpPort,
      secure: emailCfg.smtpSecure || emailCfg.smtpPort === 465,
      auth: { user: emailCfg.smtpUser, pass: emailCfg.smtpPass },
      connectionTimeout: 12000,
      greetingTimeout: 12000,
    });

    try {
      await transporter.verify();

      const fromAddress = `${emailCfg.senderName} <${emailCfg.senderEmail}>`;
      const info = await transporter.sendMail({
        from: fromAddress,
        to: recipientEmail,
        subject: `${brand.name} — SMTP Email Integration Verified`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 560px; margin: auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
            <div style="background-color: #0f172a; padding: 20px; text-align: center;">
              <h2 style="color: #ffffff; margin: 0; font-size: 18px;">${escapeHtml(brand.name)}</h2>
              <p style="color: #00d2ff; margin: 4px 0 0 0; font-size: 12px;">SMTP Configuration Test</p>
            </div>
            <div style="padding: 24px; color: #1e293b; font-size: 13px; line-height: 1.6;">
              <p>Hello,</p>
              <p>Your CRM SMTP configuration on <strong>${escapeHtml(emailCfg.smtpHost)}:${emailCfg.smtpPort}</strong> has been verified and is ready to deliver invoices, quotations, and alerts.</p>
              <p style="color: #64748b; font-size: 11px; margin-top: 16px;">Tested at ${new Date().toISOString()}</p>
            </div>
          </div>
        `,
      });

      await prisma.communicationLog.create({
        data: {
          channel: CommunicationChannel.EMAIL,
          recipient: recipientEmail,
          subject: `${brand.name} — SMTP Email Integration Verified`,
          templateName: 'SMTP_TEST',
          payload: JSON.stringify({ to: recipientEmail, host: emailCfg.smtpHost, port: emailCfg.smtpPort }),
          status: CommunicationStatus.SENT,
          externalMessageId: info.messageId,
          sentById: userId || null,
          sentAt: new Date(),
        },
      });

      return {
        success: true,
        message: `SMTP verified and test email sent to ${recipientEmail}.`,
        messageId: info.messageId,
      };
    } catch (error: any) {
      const errorMsg = error?.message || 'SMTP verification or delivery failed.';
      await prisma.communicationLog.create({
        data: {
          channel: CommunicationChannel.EMAIL,
          recipient: recipientEmail,
          subject: `${brand.name} — SMTP Email Integration Test`,
          templateName: 'SMTP_TEST',
          payload: JSON.stringify({ to: recipientEmail, host: emailCfg.smtpHost, port: emailCfg.smtpPort }),
          status: CommunicationStatus.FAILED,
          errorReason: errorMsg,
          sentById: userId || null,
        },
      });
      return { success: false, message: `SMTP Test Failed: ${errorMsg}` };
    }
  }

  static async sendEmail(options: EmailOptions): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const emailCfg = await SettingsService.getEmailConfig();
    const provider = emailCfg.provider || 'smtp';
    const fromAddress = `${emailCfg.senderName} <${emailCfg.senderEmail}>`;

    const log = await prisma.communicationLog.create({
      data: {
        channel: CommunicationChannel.EMAIL,
        recipient: options.to,
        subject: options.subject,
        templateName: options.templateName || 'CUSTOM',
        payload: JSON.stringify({ to: options.to, subject: options.subject, cc: options.cc }),
        status: CommunicationStatus.PENDING,
        leadId: options.leadId || null,
        clientId: options.clientId || null,
        proposalId: options.proposalId || null,
        quotationId: options.quotationId || null,
        invoiceId: options.invoiceId || null,
        sentById: options.userId || null,
      },
    });

    try {
      let externalId = '';

      if (provider === 'resend' && emailCfg.resendApiKey) {
        const payload: any = {
          from: fromAddress,
          to: [options.to],
          subject: options.subject,
          html: options.htmlContent,
        };
        if (options.cc && options.cc.length > 0) payload.cc = options.cc;
        if (options.bcc && options.bcc.length > 0) payload.bcc = options.bcc;

        if (options.attachmentPath && fs.existsSync(options.attachmentPath)) {
          const fileContent = fs.readFileSync(options.attachmentPath);
          payload.attachments = [
            {
              filename: options.attachmentName || path.basename(options.attachmentPath),
              content: fileContent.toString('base64'),
            },
          ];
        }

        const response = await axios.post('https://api.resend.com/emails', payload, {
          headers: {
            Authorization: `Bearer ${emailCfg.resendApiKey}`,
            'Content-Type': 'application/json',
          },
        });

        externalId = response.data?.id || 'resend-ok';
      } else {
        const { transporter, from } = await EmailService.getTransporterWithFallback();
        const mailOptions: any = {
          from,
          to: options.to,
          subject: options.subject,
          html: options.htmlContent,
          cc: options.cc,
          bcc: options.bcc,
        };

        if (options.attachmentPath && fs.existsSync(options.attachmentPath)) {
          mailOptions.attachments = [
            {
              filename: options.attachmentName || path.basename(options.attachmentPath),
              path: options.attachmentPath,
            },
          ];
        }

        const info = await transporter.sendMail(mailOptions);
        externalId = info.messageId;

        const previewUrl = nodemailer.getTestMessageUrl(info);
        if (previewUrl) {
          console.log(`\n📬 [DEMO] Email Preview URL:\n👉  ${previewUrl}\n`);
        }
      }

      await prisma.communicationLog.update({
        where: { id: log.id },
        data: {
          status: CommunicationStatus.SENT,
          externalMessageId: externalId,
          sentAt: new Date(),
        },
      });

      return { success: true, messageId: externalId };
    } catch (error: any) {
      console.error('Email sending error:', error?.response?.data || error?.message);
      await prisma.communicationLog.update({
        where: { id: log.id },
        data: {
          status: CommunicationStatus.FAILED,
          errorReason: error?.response?.data?.message || error?.message || 'Unknown email failure',
        },
      });
      return { success: false, error: error?.message };
    }
  }

  /**
   * Render email template using persisted SystemSetting branding and customizable Invoice Email Template.
   */
  static async renderTemplateWithSettings(
    templateName: string,
    data: Record<string, any>
  ): Promise<{ subject: string; html: string }> {
    const [brand, emailCfg] = await Promise.all([
      SettingsService.getBrandInfo(),
      SettingsService.getEmailConfig(),
    ]);

    if (templateName === 'INVOICE') {
      const vars: Record<string, string> = {
        contactPerson: escapeHtml(data.contactPerson || 'Client'),
        invoiceId: escapeHtml(data.invoiceId || ''),
        totalAmount: escapeHtml(Number(data.totalAmount || 0).toLocaleString('en-IN')),
        dueDate: escapeHtml(data.dueDate || ''),
        balanceAmount: escapeHtml(Number(data.balanceAmount || 0).toLocaleString('en-IN')),
        companyName: escapeHtml(brand.name),
      };

      const subject = interpolateTemplate(emailCfg.invoiceSubjectTemplate, vars);
      const bodyHtml = interpolateTemplate(emailCfg.invoiceBodyTemplate, vars);

      const headerHtml = `
        <div style="background-color: #0f172a; padding: 24px; text-align: center; border-radius: 8px 8px 0 0;">
          <h1 style="color: #ffffff; margin: 0; font-family: 'Segoe UI', Tahoma, sans-serif; font-size: 24px;">${escapeHtml(brand.name)}</h1>
          <p style="color: #00d2ff; margin: 6px 0 0 0; font-size: 13px;">${escapeHtml(brand.tagline)}</p>
        </div>
      `;
      const footerHtml = `
        <div style="background-color: #f1f5f9; padding: 20px; text-align: center; font-size: 12px; color: #64748b; border-radius: 0 0 8px 8px; margin-top: 24px;">
          <p style="margin: 0;"><strong>${escapeHtml(brand.name)}</strong> • ${escapeHtml(brand.address)}</p>
          <p style="margin: 4px 0 0 0;">Web: <a href="${escapeHtml(brand.website)}" style="color: #1575f7;">${escapeHtml(brand.website)}</a></p>
        </div>
      `;

      return {
        subject,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
            ${headerHtml}
            <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
              ${bodyHtml}
            </div>
            ${footerHtml}
          </div>
        `,
      };
    }

    return this.renderTemplate(templateName, {
      ...data,
      brandName: brand.name,
      brandTagline: brand.tagline,
      brandWebsite: brand.website,
      brandAddress: brand.address,
      crmUrl: brand.crmUrl,
    });
  }

  static renderTemplate(templateName: string, data: Record<string, any>): { subject: string; html: string } {
    const brandName = data.brandName || 'CodesSeven Technologies';
    const brandTagline = data.brandTagline || 'We Engineer Scalable Software, Cloud & AI Systems.';
    const brandWebsite = data.brandWebsite || 'https://codesseven.com';
    const brandAddress = data.brandAddress || 'Pune, India';
    const crmUrl = data.crmUrl || 'https://crm.codesseven.com';

    const headerHtml = `
      <div style="background-color: #0f172a; padding: 24px; text-align: center; border-radius: 8px 8px 0 0;">
        <h1 style="color: #ffffff; margin: 0; font-family: 'Segoe UI', Tahoma, sans-serif; font-size: 24px;">${brandName}</h1>
        <p style="color: #00d2ff; margin: 6px 0 0 0; font-size: 13px;">${brandTagline}</p>
      </div>
    `;
    const footerHtml = `
      <div style="background-color: #f1f5f9; padding: 20px; text-align: center; font-size: 12px; color: #64748b; border-radius: 0 0 8px 8px; margin-top: 24px;">
        <p style="margin: 0;"><strong>${brandName}</strong> • ${brandAddress}</p>
        <p style="margin: 4px 0 0 0;">Web: <a href="${brandWebsite}" style="color: #1575f7;">${brandWebsite}</a> | CRM Portal: <a href="${crmUrl}" style="color: #1575f7;">${crmUrl}</a></p>
      </div>
    `;

    switch (templateName) {
      case 'INTRODUCTION':
        return {
          subject: `Introduction to ${brandName} - Software & Cloud Engineering`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
              ${headerHtml}
              <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
                <p>Dear <strong>${data.contactPerson || 'Partner'}</strong>,</p>
                <p>Greetings from ${brandName}!</p>
                <p>We build robust, cloud-native web applications, mobile apps, ERPs, and custom enterprise systems tailored to accelerate business operations.</p>
                <p>We would love to discuss your technology requirements for <strong>${data.companyName || 'your organization'}</strong>.</p>
                <p style="margin-top: 20px;">Best regards,<br/><strong>${data.senderName || 'CodesSeven Team'}</strong></p>
              </div>
              ${footerHtml}
            </div>
          `,
        };

      case 'PROPOSAL':
        return {
          subject: `Proposal: ${data.projectTitle} - ${brandName} (${data.proposalId})`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
              ${headerHtml}
              <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
                <p>Dear <strong>${data.contactPerson}</strong>,</p>
                <p>Thank you for considering ${brandName}. We have finalized the project proposal for <strong>${data.projectTitle}</strong>.</p>
                <div style="background-color: #f8fafc; border-left: 4px solid #1575f7; padding: 12px 16px; margin: 16px 0;">
                  <p style="margin: 0;"><strong>Proposal Reference:</strong> ${data.proposalId}</p>
                  <p style="margin: 4px 0 0 0;"><strong>Proposed Investment:</strong> ₹${Number(data.totalAmount).toLocaleString('en-IN')}</p>
                </div>
                <p>The detailed technical and commercial proposal document is attached with this email.</p>
                <p>Please review and let us know if you require any modifications.</p>
                <p style="margin-top: 20px;">Sincerely,<br/><strong>${data.senderName || 'CodesSeven Business Team'}</strong></p>
              </div>
              ${footerHtml}
            </div>
          `,
        };

      case 'QUOTATION':
        return {
          subject: `Quotation: ${data.quotationId} from ${brandName}`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
              ${headerHtml}
              <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
                <p>Dear <strong>${data.contactPerson}</strong>,</p>
                <p>Please find attached our official quotation <strong>${data.quotationId}</strong> for your review.</p>
                <div style="background-color: #f8fafc; border-left: 4px solid #1575f7; padding: 12px 16px; margin: 16px 0;">
                  <p style="margin: 0;"><strong>Quotation #:</strong> ${data.quotationId}</p>
                  <p style="margin: 4px 0 0 0;"><strong>Total Amount:</strong> ₹${Number(data.totalAmount).toLocaleString('en-IN')} (incl. GST)</p>
                  <p style="margin: 4px 0 0 0;"><strong>Validity:</strong> 15 Days</p>
                </div>
                <p>Kindly confirm your acceptance to proceed with project onboarding.</p>
                <p style="margin-top: 20px;">Best regards,<br/><strong>${data.senderName || 'CodesSeven Sales Group'}</strong></p>
              </div>
              ${footerHtml}
            </div>
          `,
        };

      case 'INVOICE':
        return {
          subject: `Tax Invoice: ${data.invoiceId} from ${brandName}`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
              ${headerHtml}
              <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
                <p>Dear <strong>${data.contactPerson}</strong>,</p>
                <p>Please find attached Tax Invoice <strong>${data.invoiceId}</strong> for services rendered by ${brandName}.</p>
                <div style="background-color: #f8fafc; border-left: 4px solid #1575f7; padding: 12px 16px; margin: 16px 0;">
                  <p style="margin: 0;"><strong>Invoice Number:</strong> ${data.invoiceId}</p>
                  <p style="margin: 4px 0 0 0;"><strong>Total Amount:</strong> ₹${Number(data.totalAmount).toLocaleString('en-IN')}</p>
                  <p style="margin: 4px 0 0 0;"><strong>Due Date:</strong> ${data.dueDate}</p>
                  <p style="margin: 4px 0 0 0;"><strong>Balance Due:</strong> ₹${Number(data.balanceAmount).toLocaleString('en-IN')}</p>
                </div>
                <p>Payment can be made via Direct Bank Transfer (NEFT/RTGS/IMPS) or UPI as detailed in the invoice.</p>
                <p style="margin-top: 20px;">Thank you for your business,<br/><strong>${brandName} Finance & Accounts</strong></p>
              </div>
              ${footerHtml}
            </div>
          `,
        };

      case 'INVOICE_REMINDER':
      case 'PAYMENT_REMINDER':
        return {
          subject: `Payment Reminder: Invoice ${data.invoiceId} - ${brandName}`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
              ${headerHtml}
              <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
                <p>Dear <strong>${data.contactPerson}</strong>,</p>
                <p>This is a gentle reminder that payment for Invoice <strong>${data.invoiceId}</strong> is due on <strong>${data.dueDate}</strong>.</p>
                <p><strong>Outstanding Balance:</strong> ₹${Number(data.balanceAmount).toLocaleString('en-IN')}</p>
                <p>If you have already processed this transaction, please share the transaction reference / UTR number for verification.</p>
                <p style="margin-top: 20px;">Regards,<br/><strong>Accounts Team - ${brandName}</strong></p>
              </div>
              ${footerHtml}
            </div>
          `,
        };

      case 'PASSWORD_RESET':
        return {
          subject: `Reset Your Password — CodesSeven CRM`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
              ${headerHtml}
              <div style="padding: 32px 24px; color: #1e293b; line-height: 1.7;">
                <h2 style="margin: 0 0 8px 0; font-size: 20px; color: #0f172a;">Password Reset Request</h2>
                <p style="margin: 0 0 16px 0;">Hello <strong>${data.name || 'User'}</strong>,</p>
                <p style="margin: 0 0 16px 0;">We received a request to reset the password for your <strong>CodesSeven CRM</strong> account associated with this email address.</p>
                <p style="margin: 0 0 24px 0;">Click the button below to set a new password. This link is valid for <strong>${data.expiresInHours || 1} hour</strong> and can only be used once.</p>
                <div style="text-align: center; margin: 28px 0;">
                  <a href="${data.resetUrl}" style="display: inline-block; padding: 14px 36px; background: linear-gradient(135deg, #1575f7, #00d2ff); color: #ffffff; font-weight: 700; font-size: 15px; text-decoration: none; border-radius: 8px; letter-spacing: 0.3px;">
                    Reset My Password
                  </a>
                </div>
                <div style="background: #f8fafc; border-left: 4px solid #f59e0b; padding: 12px 16px; border-radius: 4px; margin: 20px 0;">
                  <p style="margin: 0; font-size: 13px; color: #92400e;">
                    <strong>⚠ Security Notice:</strong> If you did not request this password reset, please ignore this email. Your account remains secure and no changes have been made.
                  </p>
                </div>
                <p style="font-size: 12px; color: #64748b; margin: 16px 0 0 0;">
                  If the button doesn't work, copy and paste this link into your browser:<br/>
                  <a href="${data.resetUrl}" style="color: #1575f7; word-break: break-all;">${data.resetUrl}</a>
                </p>
              </div>
              ${footerHtml}
            </div>
          `,
        };

      default:
        return {
          subject: data.subject || `Communication from ${brandName}`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
              ${headerHtml}
              <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
                ${data.message || data.body || ''}
              </div>
              ${footerHtml}
            </div>
          `,
        };
    }
  }
}
