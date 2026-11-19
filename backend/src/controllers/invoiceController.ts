import { Response } from 'express';
import path from 'path';
import fs from 'fs';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { PDFService } from '../services/pdfService';
import { EmailService } from '../services/emailService';
import { WhatsAppService } from '../services/whatsappService';
import { logAudit } from '../middleware/auditMiddleware';
import { InvoiceStatus, PaymentMethod, PaymentStatus, Role } from '@prisma/client';

export class InvoiceController {
  static async listInvoices(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { status, clientId, projectId, overdue } = req.query;
      const where: any = {};

      if (status) where.status = status as InvoiceStatus;
      if (clientId) where.clientId = String(clientId);
      if (projectId) where.projectId = String(projectId);

      if (overdue === 'true') {
        where.dueDate = { lt: new Date() };
        where.status = { notIn: [InvoiceStatus.PAID, InvoiceStatus.CANCELLED] };
      }

      const invoices = await prisma.invoice.findMany({
        where,
        include: {
          client: { select: { id: true, clientId: true, companyName: true, contactPerson: true, email: true, phone: true } },
          project: { select: { id: true, projectId: true, title: true } },
          items: true,
          payments: { orderBy: { paymentDate: 'desc' } },
        },
        orderBy: { invoiceDate: 'desc' },
      });

      res.json({ success: true, data: invoices });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve invoices' });
    }
  }

  static async getInvoiceById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const invoice = await prisma.invoice.findUnique({
        where: { id },
        include: {
          client: true,
          project: true,
          quotation: true,
          items: { orderBy: { itemOrder: 'asc' } },
          payments: { include: { recordedBy: { select: { id: true, name: true } }, confirmedBy: { select: { id: true, name: true } } }, orderBy: { paymentDate: 'desc' } },
          communicationLogs: { orderBy: { createdAt: 'desc' } },
        },
      });

      if (!invoice) {
        res.status(404).json({ success: false, message: 'Invoice not found' });
        return;
      }

      res.json({ success: true, data: invoice });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve invoice' });
    }
  }

  static async createInvoice(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        clientId,
        projectId,
        quotationId,
        items,
        dueDate,
        discount = 0,
        isInterState = false,
        taxRate = 18,
        notes,
        terms,
      } = req.body;

      if (!clientId || !dueDate || !Array.isArray(items) || items.length === 0) {
        res.status(400).json({ success: false, message: 'Client ID, due date and at least one line item are required' });
        return;
      }

      let subtotal = 0;
      const formattedItems = items.map((it: any, idx: number) => {
        const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
        const price = Math.max(0, parseFloat(it.unitPrice) || 0);
        const amount = qty * price;
        subtotal += amount;
        return {
          itemOrder: idx + 1,
          description: it.description || 'Professional IT Services',
          hsnSac: it.hsnSac || '998313',
          quantity: qty,
          unitPrice: price,
          amount,
        };
      });

      const disc = Math.min(subtotal, Math.max(0, parseFloat(discount) || 0));
      const taxableValue = Math.max(0, subtotal - disc);
      const taxRateNum = parseFloat(taxRate) || 18;
      const totalTax = (taxableValue * taxRateNum) / 100;

      let cgst = 0;
      let sgst = 0;
      let igst = 0;

      if (isInterState) {
        igst = totalTax;
      } else {
        cgst = totalTax / 2;
        sgst = totalTax / 2;
      }

      const totalAmount = Math.round((taxableValue + totalTax) * 100) / 100;
      const invoiceId = await generateEntityId('INVOICE');

      const invoice = await prisma.invoice.create({
        data: {
          invoiceId,
          clientId,
          projectId: projectId || null,
          quotationId: quotationId || null,
          dueDate: new Date(dueDate),
          subtotal,
          discount: disc,
          taxRate: taxRateNum,
          cgst,
          sgst,
          igst,
          isInterState: Boolean(isInterState),
          totalAmount,
          paidAmount: 0,
          balanceAmount: totalAmount,
          status: InvoiceStatus.ISSUED,
          notes: notes || 'Thank you for your business.',
          terms: terms || 'Payment due within 15 days of invoice date. Late payments subject to 18% p.a. interest.',
          createdById: req.user!.userId,
          items: {
            create: formattedItems,
          },
        },
        include: { items: true },
      });

      await logAudit(req, 'CREATE', 'INVOICE', invoice.id, null, { invoiceId, totalAmount, clientId });

      res.status(201).json({
        success: true,
        message: `Invoice created with ID ${invoiceId}`,
        data: invoice,
      });
    } catch (error: any) {
      console.error('Create invoice error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to create invoice' });
    }
  }

  static async recordPayment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { amount, paymentDate, method, referenceNumber, utrNumber, notes } = req.body;

      if (!amount || Number(amount) <= 0) {
        res.status(400).json({ success: false, message: 'Valid payment amount is required' });
        return;
      }

      const invoice = await prisma.invoice.findUnique({ where: { id } });
      if (!invoice) {
        res.status(404).json({ success: false, message: 'Invoice not found' });
        return;
      }

      const payAmount = Number(amount);
      if (payAmount > invoice.balanceAmount + 0.01) {
        res.status(400).json({ success: false, message: `Payment amount (${payAmount}) cannot exceed outstanding balance (${invoice.balanceAmount})` });
        return;
      }

      const paymentId = await generateEntityId('PAYMENT');

      const payment = await prisma.$transaction(async (tx) => {
        const p = await tx.payment.create({
          data: {
            paymentId,
            invoiceId: invoice.id,
            clientId: invoice.clientId,
            amount: payAmount,
            paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
            method: method ? (method as PaymentMethod) : PaymentMethod.BANK_TRANSFER,
            referenceNumber,
            utrNumber,
            notes,
            status: PaymentStatus.CONFIRMED,
            recordedById: req.user!.userId,
            confirmedById: req.user!.userId,
          },
        });

        const newPaidAmount = Math.round((invoice.paidAmount + payAmount) * 100) / 100;
        const newBalanceAmount = Math.max(0, Math.round((invoice.totalAmount - newPaidAmount) * 100) / 100);
        const newStatus = newBalanceAmount <= 0.01 ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID;

        await tx.invoice.update({
          where: { id: invoice.id },
          data: {
            paidAmount: newPaidAmount,
            balanceAmount: newBalanceAmount,
            status: newStatus,
          },
        });

        return p;
      });

      await logAudit(req, 'RECORD_PAYMENT', 'PAYMENT', payment.id, null, { paymentId, amount: payAmount, invoiceId: invoice.invoiceId });

      res.status(201).json({
        success: true,
        message: `Payment of ₹${payAmount.toLocaleString('en-IN')} recorded successfully`,
        data: payment,
      });
    } catch (error: any) {
      console.error('Payment error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to record payment' });
    }
  }

  static async generatePDF(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const invoice = await prisma.invoice.findUnique({
        where: { id },
        include: { client: true, items: true },
      });

      if (!invoice) {
        res.status(404).json({ success: false, message: 'Invoice not found' });
        return;
      }

      const filename = await PDFService.generateInvoicePDF(invoice);

      await prisma.invoice.update({
        where: { id },
        data: { pdfPath: filename, pdfGeneratedAt: new Date() },
      });

      res.json({
        success: true,
        message: 'Invoice PDF generated successfully',
        downloadUrl: `/api/finance/invoices/download/${filename}`,
        filename,
      });
    } catch (error: any) {
      console.error('Invoice PDF error:', error);
      res.status(500).json({ success: false, message: 'Failed to generate invoice PDF' });
    }
  }

  static async downloadPDF(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { filename } = req.params;
      const safeFilename = path.basename(filename);
      const filePath = path.resolve(__dirname, '../../storage', safeFilename);

      if (!fs.existsSync(filePath)) {
        res.status(404).json({ success: false, message: 'Invoice file not found' });
        return;
      }

      res.download(filePath, safeFilename);
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Error downloading invoice' });
    }
  }

  static async sendInvoice(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { channel, recipientEmail, recipientPhone } = req.body;

      const invoice = await prisma.invoice.findUnique({
        where: { id },
        include: { client: true, items: true },
      });

      if (!invoice) {
        res.status(404).json({ success: false, message: 'Invoice not found' });
        return;
      }

      let pdfFilename = invoice.pdfPath;
      if (!pdfFilename) {
        pdfFilename = await PDFService.generateInvoicePDF(invoice);
        await prisma.invoice.update({ where: { id }, data: { pdfPath: pdfFilename } });
      }

      const pdfFullPath = path.resolve(__dirname, '../../storage', pdfFilename);
      const targetEmail = recipientEmail || invoice.client.email;
      const targetPhone = recipientPhone || invoice.client.phone;
      const contactPerson = invoice.client.contactPerson;

      if (channel === 'WHATSAPP') {
        if (!targetPhone) {
          res.status(400).json({ success: false, message: 'Client phone number required for WhatsApp transmission' });
          return;
        }

        const result = await WhatsAppService.sendMessage({
          toPhone: targetPhone,
          templateName: 'INVOICE_DELIVERY',
          customText: `Hello ${contactPerson}, Tax Invoice ${invoice.invoiceId} from CodesSeven Technologies has been issued. Total: INR ${Number(invoice.totalAmount).toLocaleString('en-IN')}, Due Date: ${new Date(invoice.dueDate).toLocaleDateString('en-IN')}. Please check your email or portal for full breakdown.`,
          clientId: invoice.clientId,
          invoiceId: invoice.id,
          userId: req.user!.userId,
        });

        if (!result.success) {
          res.status(400).json({ success: false, message: `WhatsApp transmission failed: ${result.error}` });
          return;
        }
      } else {
        if (!targetEmail) {
          res.status(400).json({ success: false, message: 'Client email is required for Email transmission' });
          return;
        }

        const template = EmailService.renderTemplate('INVOICE', {
          contactPerson,
          invoiceId: invoice.invoiceId,
          totalAmount: invoice.totalAmount,
          dueDate: new Date(invoice.dueDate).toLocaleDateString('en-IN'),
          balanceAmount: invoice.balanceAmount,
        });

        const result = await EmailService.sendEmail({
          to: targetEmail,
          subject: template.subject,
          htmlContent: template.html,
          attachmentPath: pdfFullPath,
          attachmentName: `Invoice_${invoice.invoiceId}.pdf`,
          clientId: invoice.clientId,
          invoiceId: invoice.id,
          userId: req.user!.userId,
        });

        if (!result.success) {
          res.status(400).json({ success: false, message: `Email transmission failed: ${result.error}` });
          return;
        }
      }

      res.json({ success: true, message: `Invoice sent via ${channel}` });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to send invoice' });
    }
  }
}
