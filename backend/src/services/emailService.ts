import nodemailer from 'nodemailer';
import axios from 'axios';
import path from 'path';
import fs from 'fs';
import { prisma } from '../config/prisma';
import { CommunicationChannel, CommunicationStatus } from '@prisma/client';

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

export class EmailService {
  // Returns a real SMTP transporter if credentials exist, otherwise creates
  // a free Ethereal (https://ethereal.email) test account for demo purposes.
  private static async getTransporterWithFallback(): Promise<{ transporter: nodemailer.Transporter; from: string }> {
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;
    const fromAddress = process.env.EMAIL_FROM || 'CodesSeven CRM <info@codesseven.com>';

    if (smtpUser && smtpPass) {
      // Real SMTP configured — use it
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: Number(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_SECURE === 'true',
        auth: { user: smtpUser, pass: smtpPass },
      });
      return { transporter, from: fromAddress };
    }

    // No SMTP credentials — auto-create a free Ethereal demo account
    console.log('\n📧 [DEMO] No SMTP credentials found. Creating Ethereal demo email account...');
    const testAccount = await nodemailer.createTestAccount();
    const transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: { user: testAccount.user, pass: testAccount.pass },
    });
    console.log(`📧 [DEMO] Ethereal account: ${testAccount.user}`);
    return { transporter, from: `CodesSeven CRM <${testAccount.user}>` };
  }

  /** @deprecated Use getTransporterWithFallback instead */
  private static getTransporter() {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }

  static async sendEmail(options: EmailOptions): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const provider = process.env.EMAIL_PROVIDER || 'resend';
    const fromAddress = process.env.EMAIL_FROM || 'CodesSeven CRM <info@codesseven.com>';

    // Prepare log record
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

      if (provider === 'resend' && process.env.RESEND_API_KEY) {
        // Send via Resend API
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
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
        });

        externalId = response.data?.id || 'resend-ok';
      } else {
        // SMTP with Ethereal fallback for demo (auto-creates free test account)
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

        // If Ethereal was used, print preview URL in console
        const previewUrl = nodemailer.getTestMessageUrl(info);
        if (previewUrl) {
          console.log(`\n📬 [DEMO] Email Preview URL (open in browser):\n👉  ${previewUrl}\n`);
        }
      }

      // Update log to SENT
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

  // Pre-configured email templates
  static renderTemplate(templateName: string, data: Record<string, any>): { subject: string; html: string } {
    const brandName = 'CodesSeven Technologies';
    const brandTagline = 'We Engineer Scalable Software, Cloud & AI Systems.';
    const headerHtml = `
      <div style="background-color: #0f172a; padding: 24px; text-align: center; border-radius: 8px 8px 0 0;">
        <h1 style="color: #ffffff; margin: 0; font-family: 'Segoe UI', Tahoma, sans-serif; font-size: 24px;">${brandName}</h1>
        <p style="color: #00d2ff; margin: 6px 0 0 0; font-size: 13px;">${brandTagline}</p>
      </div>
    `;
    const footerHtml = `
      <div style="background-color: #f1f5f9; padding: 20px; text-align: center; font-size: 12px; color: #64748b; border-radius: 0 0 8px 8px; margin-top: 24px;">
        <p style="margin: 0;"><strong>CodesSeven Technologies</strong> • Pune, India</p>
        <p style="margin: 4px 0 0 0;">Web: <a href="https://codesseven.com" style="color: #1575f7;">codesseven.com</a> | CRM Portal: <a href="https://crm.codesseven.com" style="color: #1575f7;">crm.codesseven.com</a></p>
      </div>
    `;

    switch (templateName) {
      case 'INTRODUCTION':
        return {
          subject: `Introduction to CodesSeven Technologies - Software & Cloud Engineering`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
              ${headerHtml}
              <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
                <p>Dear <strong>${data.contactPerson || 'Partner'}</strong>,</p>
                <p>Greetings from CodesSeven Technologies!</p>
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
          subject: `Proposal: ${data.projectTitle} - CodesSeven Technologies (${data.proposalId})`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
              ${headerHtml}
              <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
                <p>Dear <strong>${data.contactPerson}</strong>,</p>
                <p>Thank you for considering CodesSeven Technologies. We have finalized the project proposal for <strong>${data.projectTitle}</strong>.</p>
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
          subject: `Quotation: ${data.quotationId} from CodesSeven Technologies`,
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
          subject: `Tax Invoice: ${data.invoiceId} from CodesSeven Technologies`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
              ${headerHtml}
              <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
                <p>Dear <strong>${data.contactPerson}</strong>,</p>
                <p>Please find attached Tax Invoice <strong>${data.invoiceId}</strong> for services rendered by CodesSeven Technologies.</p>
                <div style="background-color: #f8fafc; border-left: 4px solid #1575f7; padding: 12px 16px; margin: 16px 0;">
                  <p style="margin: 0;"><strong>Invoice Number:</strong> ${data.invoiceId}</p>
                  <p style="margin: 4px 0 0 0;"><strong>Total Amount:</strong> ₹${Number(data.totalAmount).toLocaleString('en-IN')}</p>
                  <p style="margin: 4px 0 0 0;"><strong>Due Date:</strong> ${data.dueDate}</p>
                  <p style="margin: 4px 0 0 0;"><strong>Balance Due:</strong> ₹${Number(data.balanceAmount).toLocaleString('en-IN')}</p>
                </div>
                <p>Payment can be made via Direct Bank Transfer (NEFT/RTGS/IMPS) or UPI as detailed in the invoice.</p>
                <p style="margin-top: 20px;">Thank you for your business,<br/><strong>CodesSeven Finance & Accounts</strong></p>
              </div>
              ${footerHtml}
            </div>
          `,
        };

      case 'PAYMENT_REMINDER':
        return {
          subject: `Payment Reminder: Invoice ${data.invoiceId} - CodesSeven Technologies`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
              ${headerHtml}
              <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
                <p>Dear <strong>${data.contactPerson}</strong>,</p>
                <p>This is a gentle reminder that payment for Invoice <strong>${data.invoiceId}</strong> is due on <strong>${data.dueDate}</strong>.</p>
                <p><strong>Outstanding Balance:</strong> ₹${Number(data.balanceAmount).toLocaleString('en-IN')}</p>
                <p>If you have already processed this transaction, please share the transaction reference / UTR number for verification.</p>
                <p style="margin-top: 20px;">Regards,<br/><strong>Accounts Team - CodesSeven Technologies</strong></p>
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
          subject: data.subject || 'Communication from CodesSeven Technologies',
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
