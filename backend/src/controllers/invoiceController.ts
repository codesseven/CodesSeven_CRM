import { Response } from 'express';
import path from 'path';
import fs from 'fs';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { PDFService } from '../services/pdfService';
import { SettingsService } from '../services/settingsService';
import { EmailService } from '../services/emailService';
import { WhatsAppService } from '../services/whatsappService';
import { logAudit } from '../middleware/auditMiddleware';
import { InvoiceStatus, PaymentMethod, PaymentStatus, Role, AdjustmentType, ClientStatus } from '@prisma/client';

export class InvoiceController {
  /**
   * Helper: Determine Place of Supply (Intra MH vs Inter-State)
   */
  private static determineInterState(client: any, explicitFlag?: boolean): boolean {
    if (explicitFlag !== undefined && explicitFlag !== null) {
      return Boolean(explicitFlag);
    }
    if (!client) return false;
    const gstin = (client.gstin || '').trim();
    if (gstin.length >= 2) {
      return !gstin.startsWith('27');
    }
    const state = (client.billingAddress || client.state || client.city || '').toLowerCase();
    return !(state.includes('maharashtra') || state.includes('pune') || state.includes('mumbai'));
  }

  private static async canAccessInvoice(req: AuthenticatedRequest, invoice: any): Promise<boolean> {
    if (!req.user) return false;

    if (
      req.user.role === Role.SUPER_ADMIN ||
      req.user.role === Role.ADMIN ||
      req.user.role === Role.ACCOUNTS ||
      req.user.role === Role.SALES_MANAGER
    ) {
      return true;
    }

    if (req.user.role === Role.CLIENT) {
      const clientRec = await prisma.client.findFirst({
        where: {
          userId: req.user.userId,
          status: { not: ClientStatus.INACTIVE },
          user: { isActive: true },
        },
        select: { id: true },
      });
      return Boolean(clientRec && clientRec.id === invoice.clientId);
    }

    if (req.user.role === Role.EMPLOYEE) {
      if (invoice.createdById === req.user.userId) return true;
      if (invoice.client?.assignedToId === req.user.userId) return true;
      if (invoice.project?.managerId === req.user.userId) return true;
      if (invoice.quotation?.assignedToId === req.user.userId) return true;
      if (invoice.projectId) {
        const member = await prisma.projectMember.findUnique({
          where: {
            projectId_userId: {
              projectId: invoice.projectId,
              userId: req.user.userId,
            },
          },
          select: { id: true },
        });
        if (member) return true;
      }
      return false;
    }

    return false;
  }

  /**
   * 1. List Invoices with Search & Advanced Filters
   */
  static async listInvoices(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        status,
        clientId,
        projectId,
        overdue,
        search,
        startDate,
        endDate,
        minAmount,
        maxAmount,
        paymentStatus,
      } = req.query;

      const where: any = {};

      // Role check: If CLIENT, only show their own active account invoices
      if (req.user?.role === Role.CLIENT) {
        const clientRec = await prisma.client.findFirst({
          where: {
            userId: req.user.userId,
            status: { not: ClientStatus.INACTIVE },
            user: { isActive: true },
          },
        });
        if (clientRec) {
          where.clientId = clientRec.id;
        } else {
          res.status(403).json({ success: false, message: 'No active client profile associated with this account' });
          return;
        }
      } else if (req.user?.role === Role.EMPLOYEE) {
        where.AND = [
          {
            OR: [
              { createdById: req.user.userId },
              { client: { assignedToId: req.user.userId } },
              { project: { managerId: req.user.userId } },
              { project: { members: { some: { userId: req.user.userId } } } },
              { quotation: { assignedToId: req.user.userId } },
            ],
          },
        ];
        if (clientId) {
          where.AND.push({ clientId: String(clientId) });
        }
      } else if (clientId) {
        where.clientId = String(clientId);
      }

      if (status && status !== 'ALL') where.status = status as InvoiceStatus;
      if (projectId) where.projectId = String(projectId);

      if (overdue === 'true') {
        where.dueDate = { lt: new Date() };
        where.status = { notIn: [InvoiceStatus.PAID, InvoiceStatus.CANCELLED] };
      }

      if (paymentStatus === 'PAID') {
        where.status = InvoiceStatus.PAID;
      } else if (paymentStatus === 'PARTIALLY_PAID') {
        where.status = InvoiceStatus.PARTIALLY_PAID;
      } else if (paymentStatus === 'UNPAID') {
        where.status = { in: [InvoiceStatus.DRAFT, InvoiceStatus.ISSUED] };
      }

      if (search) {
        const query = String(search).trim();
        where.OR = [
          { invoiceId: { contains: query, mode: 'insensitive' } },
          { client: { companyName: { contains: query, mode: 'insensitive' } } },
          { client: { contactPerson: { contains: query, mode: 'insensitive' } } },
          { client: { gstin: { contains: query, mode: 'insensitive' } } },
        ];
      }

      if (startDate || endDate) {
        where.invoiceDate = {};
        if (startDate) where.invoiceDate.gte = new Date(String(startDate));
        if (endDate) {
          const eDate = new Date(String(endDate));
          eDate.setHours(23, 59, 59, 999);
          where.invoiceDate.lte = eDate;
        }
      }

      if (minAmount || maxAmount) {
        where.totalAmount = {};
        if (minAmount) where.totalAmount.gte = parseFloat(String(minAmount)) || 0;
        if (maxAmount) where.totalAmount.lte = parseFloat(String(maxAmount)) || 0;
      }

      const invoices = await prisma.invoice.findMany({
        where,
        include: {
          client: {
            select: {
              id: true,
              clientId: true,
              companyName: true,
              contactPerson: true,
              email: true,
              phone: true,
              gstin: true,
              city: true,
            },
          },
          project: { select: { id: true, projectId: true, title: true } },
          items: { orderBy: { itemOrder: 'asc' } },
          payments: { orderBy: { paymentDate: 'desc' } },
          adjustments: { orderBy: { createdAt: 'desc' } },
          reminders: { orderBy: { sentAt: 'desc' } },
        },
        orderBy: { invoiceDate: 'desc' },
      });

      res.json({ success: true, count: invoices.length, data: invoices });
    } catch (error: any) {
      console.error('List invoices error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve invoices' });
    }
  }

  /**
   * 2. Get Invoice by ID
   */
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
          payments: {
            include: {
              recordedBy: { select: { id: true, name: true } },
              confirmedBy: { select: { id: true, name: true } },
            },
            orderBy: { paymentDate: 'desc' },
          },
          adjustments: {
            include: { createdBy: { select: { id: true, name: true } } },
            orderBy: { createdAt: 'desc' },
          },
          reminders: { orderBy: { sentAt: 'desc' } },
          communicationLogs: { orderBy: { createdAt: 'desc' } },
        },
      });

      if (!invoice) {
        res.status(404).json({ success: false, message: 'Invoice not found' });
        return;
      }

      const allowed = await InvoiceController.canAccessInvoice(req, invoice);
      if (!allowed) {
        res.status(403).json({ success: false, message: 'Access denied to this invoice.' });
        return;
      }

      res.json({ success: true, data: invoice });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve invoice' });
    }
  }

  /**
   * 3. Create Tax Invoice
   */
  static async createInvoice(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        clientId,
        projectId,
        quotationId,
        items,
        dueDate,
        invoiceDate,
        discount = 0,
        isInterState,
        taxRate,
        templateName = 'PREMIUM_BUSINESS',
        notes,
        terms,
      } = req.body;

      if (!clientId || !dueDate || !Array.isArray(items) || items.length === 0) {
        res.status(400).json({ success: false, message: 'Client ID, due date and at least one line item are required' });
        return;
      }

      const client = await prisma.client.findUnique({ where: { id: clientId } });
      if (!client) {
        res.status(404).json({ success: false, message: 'Client not found' });
        return;
      }

      const interStateComputed = InvoiceController.determineInterState(client, isInterState);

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

      const defaultGstRate = await SettingsService.getDefaultGstRate();
      const disc = Math.min(subtotal, Math.max(0, parseFloat(discount) || 0));
      const taxableValue = Math.max(0, subtotal - disc);
      const parsedRate = taxRate !== undefined && taxRate !== null && taxRate !== '' ? parseFloat(taxRate) : defaultGstRate;
      const taxRateNum = Number.isFinite(parsedRate) ? parsedRate : defaultGstRate;
      const totalTax = Math.round(((taxableValue * taxRateNum) / 100) * 100) / 100;

      let cgst = 0;
      let sgst = 0;
      let igst = 0;

      if (interStateComputed) {
        igst = totalTax;
      } else {
        cgst = Math.round((totalTax / 2) * 100) / 100;
        sgst = Math.round((totalTax - cgst) * 100) / 100;
      }

      const totalAmount = Math.round((taxableValue + totalTax) * 100) / 100;
      const invoiceId = await generateEntityId('INVOICE');

      const invoice = await prisma.invoice.create({
        data: {
          invoiceId,
          clientId,
          projectId: projectId || null,
          quotationId: quotationId || null,
          invoiceDate: invoiceDate ? new Date(invoiceDate) : new Date(),
          dueDate: new Date(dueDate),
          subtotal,
          discount: disc,
          taxRate: taxRateNum,
          cgst,
          sgst,
          igst,
          isInterState: interStateComputed,
          totalAmount,
          paidAmount: 0,
          balanceAmount: totalAmount,
          status: InvoiceStatus.ISSUED,
          templateName: templateName || 'PREMIUM_BUSINESS',
          notes: notes || 'Thank you for choosing CodesSeven Technologies.',
          terms:
            terms ||
            '1. Payment due within 15 days of invoice issue date.\n2. Late payment attracts interest @ 18% p.a.\n3. Digital tax invoice generated in compliance with CGST Act 2017.',
          createdById: req.user!.userId,
          items: {
            create: formattedItems,
          },
        },
        include: { items: true, client: true },
      });

      await logAudit(req, 'CREATE', 'INVOICE', invoice.id, null, { invoiceId, totalAmount, clientId });

      res.status(201).json({
        success: true,
        message: `Tax Invoice created with ID ${invoiceId}`,
        data: invoice,
      });
    } catch (error: any) {
      console.error('Create invoice error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to create invoice' });
    }
  }

  /**
   * 4. Update Invoice (Only Draft or Unpaid without payments)
   */
  static async updateInvoice(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { items, dueDate, notes, terms, templateName, discount = 0, isInterState, taxRate = 18 } = req.body;

      const existing = await prisma.invoice.findUnique({
        where: { id },
        include: { payments: true },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Invoice not found' });
        return;
      }

      if (existing.paidAmount > 0) {
        res.status(400).json({
          success: false,
          message: 'Cannot modify invoice line items because payments have already been received. Please issue a Credit Note or Debit Note instead.',
        });
        return;
      }

      let subtotal = 0;
      const formattedItems = (items || []).map((it: any, idx: number) => {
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

      const defaultGstRate = await SettingsService.getDefaultGstRate();
      const disc = Math.min(subtotal, Math.max(0, parseFloat(discount) || 0));
      const taxableValue = Math.max(0, subtotal - disc);
      const parsedRate = taxRate !== undefined && taxRate !== null && taxRate !== '' ? parseFloat(taxRate) : defaultGstRate;
      const taxRateNum = Number.isFinite(parsedRate) ? parsedRate : defaultGstRate;
      const totalTax = Math.round(((taxableValue * taxRateNum) / 100) * 100) / 100;

      const interStateVal = isInterState !== undefined ? Boolean(isInterState) : existing.isInterState;
      let cgst = 0;
      let sgst = 0;
      let igst = 0;

      if (interStateVal) {
        igst = totalTax;
      } else {
        cgst = Math.round((totalTax / 2) * 100) / 100;
        sgst = Math.round((totalTax - cgst) * 100) / 100;
      }

      const totalAmount = Math.round((taxableValue + totalTax) * 100) / 100;

      await prisma.invoiceItem.deleteMany({ where: { invoiceId: id } });

      const updated = await prisma.invoice.update({
        where: { id },
        data: {
          dueDate: dueDate ? new Date(dueDate) : existing.dueDate,
          subtotal,
          discount: disc,
          taxRate: taxRateNum,
          cgst,
          sgst,
          igst,
          isInterState: interStateVal,
          totalAmount,
          balanceAmount: totalAmount,
          notes: notes !== undefined ? notes : existing.notes,
          terms: terms !== undefined ? terms : existing.terms,
          templateName: templateName || existing.templateName,
          items: { create: formattedItems },
        },
        include: { items: true, client: true },
      });

      await logAudit(req, 'UPDATE', 'INVOICE', id, null, { totalAmount });

      res.json({ success: true, message: 'Invoice updated successfully', data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to update invoice' });
    }
  }

  /**
   * 5. Record Payment (Advance / Partial / Multiple Payments with Duplicate Prevention)
   */
  static async recordPayment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { amount, paymentDate, method, referenceNumber, utrNumber, notes } = req.body;

      if (!amount || Number(amount) <= 0) {
        res.status(400).json({ success: false, message: 'Valid payment amount is required' });
        return;
      }

      const invoice = await prisma.invoice.findUnique({
        where: { id },
        include: { payments: true },
      });

      if (!invoice) {
        res.status(404).json({ success: false, message: 'Invoice not found' });
        return;
      }

      const payAmount = Math.round(Number(amount) * 100) / 100;
      const validExistingPaid = invoice.payments
        .filter((p) => p.status !== PaymentStatus.REJECTED && p.status !== PaymentStatus.FAILED)
        .reduce((sum, p) => sum + Number(p.amount || 0), 0);

      if (payAmount > invoice.balanceAmount + 0.01 || validExistingPaid + payAmount > invoice.totalAmount + 0.01) {
        res.status(400).json({
          success: false,
          message: `Payment amount (₹${payAmount}) cannot exceed remaining invoice balance (₹${Math.max(
            0,
            Math.round((invoice.totalAmount - validExistingPaid) * 100) / 100
          )})`,
        });
        return;
      }

      // Duplicate Payment Protection (check UTR across non-rejected payments)
      if (utrNumber && utrNumber.trim()) {
        const existingUtr = await prisma.payment.findFirst({
          where: {
            utrNumber: utrNumber.trim(),
            status: { notIn: [PaymentStatus.REJECTED, PaymentStatus.FAILED] },
          },
        });
        if (existingUtr) {
          res.status(400).json({
            success: false,
            message: `A payment with UTR Number "${utrNumber}" is already recorded (Payment ID: ${existingUtr.paymentId}). Duplicate entries are rejected.`,
          });
          return;
        }
      }

      const paymentId = await generateEntityId('PAYMENT');
      const selectedMethod = method ? (method as PaymentMethod) : PaymentMethod.BANK_TRANSFER;
      // Do NOT automatically mark bank/UTR payments as verified/reconciled merely because UTR was entered
      const initialPaymentStatus =
        selectedMethod === PaymentMethod.CASH
          ? PaymentStatus.CONFIRMED
          : PaymentStatus.PENDING_VERIFICATION;

      const payment = await prisma.$transaction(async (tx) => {
        const p = await tx.payment.create({
          data: {
            paymentId,
            invoiceId: invoice.id,
            clientId: invoice.clientId,
            amount: payAmount,
            paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
            method: selectedMethod,
            referenceNumber: referenceNumber?.trim() || null,
            utrNumber: utrNumber?.trim() || null,
            notes: notes?.trim() || null,
            status: initialPaymentStatus,
            recordedById: req.user!.userId,
            confirmedById:
              initialPaymentStatus === PaymentStatus.CONFIRMED ? req.user!.userId : null,
          },
        });

        const newPaidAmount = Math.round((validExistingPaid + payAmount) * 100) / 100;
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

        // Create BankTransaction as UNMATCHED awaiting explicit Accounts/Super Admin reconciliation
        if (utrNumber && utrNumber.trim()) {
          await tx.bankTransaction.upsert({
            where: { utrNumber: utrNumber.trim() },
            update: {
              amount: payAmount,
              description: `Pending reconciliation: ${invoice.invoiceId} (${paymentId})`,
            },
            create: {
              transactionId: `TXN-${Date.now()}`,
              transactionDate: paymentDate ? new Date(paymentDate) : new Date(),
              amount: payAmount,
              type: 'CREDIT',
              utrNumber: utrNumber.trim(),
              description: `Pending reconciliation: ${invoice.invoiceId} via ${selectedMethod}`,
              matchStatus: 'UNMATCHED',
            },
          });
        }

        return p;
      });

      await logAudit(req, 'RECORD_PAYMENT', 'PAYMENT', payment.id, null, {
        paymentId,
        amount: payAmount,
        invoiceId: invoice.invoiceId,
      });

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

  /**
   * 6. Issue Credit Note or Debit Note against Invoice
   */
  static async createAdjustmentNote(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { noteType = 'CREDIT_NOTE', amount, reason, notes } = req.body;

      if (!amount || Number(amount) <= 0 || !reason) {
        res.status(400).json({ success: false, message: 'Valid adjustment amount and reason are required' });
        return;
      }

      const invoice = await prisma.invoice.findUnique({
        where: { id },
        include: { client: true },
      });

      if (!invoice) {
        res.status(404).json({ success: false, message: 'Invoice not found' });
        return;
      }

      const isCreditNote = noteType === 'CREDIT_NOTE';
      const adjAmount = Math.round(Number(amount) * 100) / 100;
      const taxRateNum = invoice.taxRate || 18;
      const adjTax = Math.round(((adjAmount * taxRateNum) / 100) * 100) / 100;

      let cgst = 0;
      let sgst = 0;
      let igst = 0;

      if (invoice.isInterState) {
        igst = adjTax;
      } else {
        cgst = Math.round((adjTax / 2) * 100) / 100;
        sgst = Math.round((adjTax - cgst) * 100) / 100;
      }

      const totalAdjAmount = Math.round((adjAmount + adjTax) * 100) / 100;
      const noteNumber = await generateEntityId(isCreditNote ? 'CREDIT_NOTE' : 'DEBIT_NOTE');

      const adjustment = await prisma.$transaction(async (tx) => {
        const note = await tx.invoiceAdjustment.create({
          data: {
            noteNumber,
            noteType: isCreditNote ? AdjustmentType.CREDIT_NOTE : AdjustmentType.DEBIT_NOTE,
            invoiceId: invoice.id,
            clientId: invoice.clientId,
            amount: adjAmount,
            taxRate: taxRateNum,
            cgst,
            sgst,
            igst,
            totalAmount: totalAdjAmount,
            reason: reason.trim(),
            notes: notes?.trim() || null,
            createdById: req.user!.userId,
          },
          include: { invoice: true, client: true },
        });

        // Adjust Invoice Balance
        let newTotal = invoice.totalAmount;
        let newBalance = invoice.balanceAmount;

        if (isCreditNote) {
          newTotal = Math.max(0, Math.round((invoice.totalAmount - totalAdjAmount) * 100) / 100);
          newBalance = Math.max(0, Math.round((invoice.balanceAmount - totalAdjAmount) * 100) / 100);
        } else {
          newTotal = Math.round((invoice.totalAmount + totalAdjAmount) * 100) / 100;
          newBalance = Math.round((invoice.balanceAmount + totalAdjAmount) * 100) / 100;
        }

        const newStatus =
          newBalance <= 0.01 && invoice.paidAmount > 0
            ? InvoiceStatus.PAID
            : invoice.paidAmount > 0
            ? InvoiceStatus.PARTIALLY_PAID
            : InvoiceStatus.ISSUED;

        await tx.invoice.update({
          where: { id: invoice.id },
          data: {
            totalAmount: newTotal,
            balanceAmount: newBalance,
            status: newStatus,
          },
        });

        return note;
      });

      // Generate PDF for the Credit / Debit Note
      const brand = await SettingsService.getBrandInfo();
      const pdfFilename = await PDFService.generateAdjustmentNotePDF(adjustment, brand);
      await prisma.invoiceAdjustment.update({
        where: { id: adjustment.id },
        data: { pdfPath: pdfFilename },
      });

      await logAudit(req, `CREATE_${noteType}`, 'INVOICE_ADJUSTMENT', adjustment.id, null, {
        noteNumber,
        totalAdjAmount,
        invoiceId: invoice.invoiceId,
      });

      res.status(201).json({
        success: true,
        message: `${isCreditNote ? 'Credit Note' : 'Debit Note'} ${noteNumber} issued successfully`,
        data: { ...adjustment, pdfPath: pdfFilename },
      });
    } catch (error: any) {
      console.error('Adjustment note error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to issue adjustment note' });
    }
  }

  /**
   * 7. Send Payment Reminder (Email & WhatsApp)
   */
  static async sendPaymentReminder(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { channel = 'EMAIL', reminderType = 'MANUAL', customMessage } = req.body;

      const invoice = await prisma.invoice.findUnique({
        where: { id },
        include: { client: true },
      });

      if (!invoice) {
        res.status(404).json({ success: false, message: 'Invoice not found' });
        return;
      }

      if (invoice.balanceAmount <= 0) {
        res.status(400).json({ success: false, message: 'Invoice is already fully paid. No reminder needed.' });
        return;
      }

      const client = invoice.client;
      const contactPerson = client.contactPerson;
      const dueDateStr = new Date(invoice.dueDate).toLocaleDateString('en-IN');
      const balanceStr = Number(invoice.balanceAmount).toLocaleString('en-IN');

      const reminderId = await generateEntityId('REMINDER');
      const defaultMessage = `Dear ${contactPerson}, this is a gentle reminder regarding Tax Invoice ${invoice.invoiceId} from CodesSeven Technologies. Outstanding Balance: INR ${balanceStr}, Due Date: ${dueDateStr}. Kindly expedite the payment to our HDFC Bank account or via UPI (codesseven@upi). Thank you for your continued partnership!`;

      const msgToSend = customMessage || defaultMessage;
      let deliverySuccess = false;

      if (channel === 'WHATSAPP') {
        if (!client.phone) {
          res.status(400).json({ success: false, message: 'Client phone number required for WhatsApp reminder' });
          return;
        }

        const result = await WhatsAppService.sendMessage({
          toPhone: client.phone,
          templateName: 'PAYMENT_REMINDER',
          customText: msgToSend,
          clientId: client.id,
          invoiceId: invoice.id,
          userId: req.user!.userId,
        });

        deliverySuccess = result.success;
      } else {
        if (!client.email) {
          res.status(400).json({ success: false, message: 'Client email required for Email reminder' });
          return;
        }

        const template = EmailService.renderTemplate('INVOICE_REMINDER', {
          contactPerson,
          invoiceId: invoice.invoiceId,
          dueDate: dueDateStr,
          balanceAmount: invoice.balanceAmount,
        });

        const result = await EmailService.sendEmail({
          to: client.email,
          subject: `Payment Reminder: Tax Invoice ${invoice.invoiceId} (CodesSeven Technologies)`,
          htmlContent: customMessage ? `<div style="font-family:sans-serif;">${customMessage.replace(/\n/g, '<br/>')}</div>` : template.html,
          clientId: client.id,
          invoiceId: invoice.id,
          userId: req.user!.userId,
        });

        deliverySuccess = result.success;
      }

      // Record reminder in database
      const reminder = await prisma.paymentReminder.create({
        data: {
          reminderId,
          invoiceId: invoice.id,
          channel,
          recipient: channel === 'WHATSAPP' ? client.phone : client.email,
          reminderType,
          status: deliverySuccess ? 'SENT' : 'FAILED',
          message: msgToSend,
          createdById: req.user!.userId,
        },
      });

      res.json({
        success: true,
        message: `Payment reminder dispatched via ${channel}`,
        data: reminder,
      });
    } catch (error: any) {
      console.error('Reminder error:', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to send payment reminder' });
    }
  }

  /**
   * 8. Recurring Invoice Profile Management
   */
  static async listRecurringProfiles(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const profiles = await prisma.recurringInvoice.findMany({
        include: {
          client: { select: { companyName: true, contactPerson: true, email: true } },
          createdBy: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      res.json({ success: true, count: profiles.length, data: profiles });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve recurring profiles' });
    }
  }

  static async createRecurringProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { title, clientId, frequency = 'MONTHLY', startDate, nextRunDate, endDate, items, taxRate = 18, isInterState = false, notes, terms } = req.body;

      if (!title || !clientId || !startDate || !items || !Array.isArray(items)) {
        res.status(400).json({ success: false, message: 'Title, client, start date, and line items are required' });
        return;
      }

      let subtotal = 0;
      items.forEach((it: any) => {
        subtotal += (Number(it.quantity) || 1) * (Number(it.unitPrice) || 0);
      });

      const taxRateNum = parseFloat(taxRate) || 18;
      const totalTax = (subtotal * taxRateNum) / 100;
      const totalAmount = Math.round((subtotal + totalTax) * 100) / 100;
      const profileId = await generateEntityId('RECURRING_INVOICE');

      const profile = await prisma.recurringInvoice.create({
        data: {
          profileId,
          title,
          clientId,
          frequency,
          startDate: new Date(startDate),
          nextRunDate: nextRunDate ? new Date(nextRunDate) : new Date(startDate),
          endDate: endDate ? new Date(endDate) : null,
          subtotal,
          taxRate: taxRateNum,
          isInterState: Boolean(isInterState),
          totalAmount,
          itemsData: items,
          notes,
          terms,
          createdById: req.user!.userId,
        },
        include: { client: true },
      });

      res.status(201).json({
        success: true,
        message: `Recurring billing schedule created with ID ${profileId}`,
        data: profile,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to create recurring profile' });
    }
  }

  static async toggleRecurringProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const profile = await prisma.recurringInvoice.findUnique({ where: { id } });
      if (!profile) {
        res.status(404).json({ success: false, message: 'Recurring profile not found' });
        return;
      }

      const newStatus = profile.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
      const updated = await prisma.recurringInvoice.update({
        where: { id },
        data: { status: newStatus },
      });

      res.json({ success: true, message: `Recurring profile is now ${newStatus}`, data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update recurring profile' });
    }
  }

  static async generateRecurringInvoiceNow(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const profile = await prisma.recurringInvoice.findUnique({ where: { id } });
      if (!profile) {
        res.status(404).json({ success: false, message: 'Recurring profile not found' });
        return;
      }

      const items: any = profile.itemsData || [];
      const invoiceId = await generateEntityId('INVOICE');
      const dueDate = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);

      const formattedItems = items.map((it: any, idx: number) => ({
        itemOrder: idx + 1,
        description: it.description || 'Recurring Subscription Service',
        hsnSac: it.hsnSac || '998313',
        quantity: it.quantity || 1,
        unitPrice: it.unitPrice || 0,
        amount: (it.quantity || 1) * (it.unitPrice || 0),
      }));

      const totalTax = (profile.subtotal * profile.taxRate) / 100;
      let cgst = 0;
      let sgst = 0;
      let igst = 0;

      if (profile.isInterState) {
        igst = totalTax;
      } else {
        cgst = totalTax / 2;
        sgst = totalTax / 2;
      }

      const invoice = await prisma.invoice.create({
        data: {
          invoiceId,
          clientId: profile.clientId,
          recurringInvoiceId: profile.id,
          invoiceDate: new Date(),
          dueDate,
          subtotal: profile.subtotal,
          taxRate: profile.taxRate,
          cgst,
          sgst,
          igst,
          isInterState: profile.isInterState,
          totalAmount: profile.totalAmount,
          paidAmount: 0,
          balanceAmount: profile.totalAmount,
          status: InvoiceStatus.ISSUED,
          notes: profile.notes || `Recurring Invoice generated under ${profile.profileId}`,
          terms: profile.terms,
          createdById: req.user!.userId,
          items: { create: formattedItems },
        },
        include: { items: true, client: true },
      });

      // Calculate next run date based on frequency
      const nextRun = new Date(profile.nextRunDate);
      if (profile.frequency === 'WEEKLY') nextRun.setDate(nextRun.getDate() + 7);
      else if (profile.frequency === 'QUARTERLY') nextRun.setMonth(nextRun.getMonth() + 3);
      else if (profile.frequency === 'YEARLY') nextRun.setFullYear(nextRun.getFullYear() + 1);
      else nextRun.setMonth(nextRun.getMonth() + 1);

      await prisma.recurringInvoice.update({
        where: { id: profile.id },
        data: { nextRunDate: nextRun },
      });

      res.status(201).json({
        success: true,
        message: `Recurring invoice ${invoiceId} generated successfully`,
        data: invoice,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to generate recurring invoice' });
    }
  }

  /**
   * 9. Bank Reconciliation (Match UTRs against payments)
   */
  static async getBankTransactions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const transactions = await prisma.bankTransaction.findMany({
        orderBy: { transactionDate: 'desc' },
      });
      res.json({ success: true, count: transactions.length, data: transactions });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve bank transactions' });
    }
  }

  static async matchBankTransaction(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { transactionId, paymentId, invoiceId } = req.body;
      const updated = await prisma.bankTransaction.update({
        where: { transactionId },
        data: {
          matchStatus: 'MATCHED',
          matchedPaymentId: paymentId || null,
          matchedInvoiceId: invoiceId || null,
          matchedAt: new Date(),
          matchedById: req.user!.userId,
        },
      });
      res.json({ success: true, message: 'Bank transaction successfully matched & reconciled', data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to match bank transaction' });
    }
  }

  /**
   * 10. GST Reporting & GSTR-1 / GSTR-3B Summary
   */
  static async getGSTReport(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { month, year, format } = req.query;

      const currentYear = year ? parseInt(String(year), 10) : new Date().getFullYear();
      let dateFilter: any = {};

      if (month && month !== 'ALL') {
        const m = parseInt(String(month), 10);
        const startDate = new Date(currentYear, m - 1, 1);
        const endDate = new Date(currentYear, m, 0, 23, 59, 59, 999);
        dateFilter = { gte: startDate, lte: endDate };
      } else {
        dateFilter = {
          gte: new Date(currentYear, 0, 1),
          lte: new Date(currentYear, 11, 31, 23, 59, 59, 999),
        };
      }

      const invoices = await prisma.invoice.findMany({
        where: {
          invoiceDate: dateFilter,
          status: { not: InvoiceStatus.CANCELLED },
        },
        include: {
          client: { select: { companyName: true, gstin: true, state: true, city: true } },
          adjustments: true,
        },
        orderBy: { invoiceDate: 'asc' },
      });

      let totalTaxable = 0;
      let totalCGST = 0;
      let totalSGST = 0;
      let totalIGST = 0;
      let totalInvoiceValue = 0;

      const b2bInvoices: any[] = [];
      const b2cInvoices: any[] = [];

      invoices.forEach((inv) => {
        totalTaxable += inv.subtotal;
        totalCGST += inv.cgst;
        totalSGST += inv.sgst;
        totalIGST += inv.igst;
        totalInvoiceValue += inv.totalAmount;

        const row = {
          invoiceId: inv.invoiceId,
          date: new Date(inv.invoiceDate).toLocaleDateString('en-IN'),
          clientName: inv.client.companyName,
          gstin: inv.client.gstin || 'URP',
          placeOfSupply: inv.isInterState ? 'Inter-State (IGST)' : 'Maharashtra (27)',
          taxableValue: inv.subtotal,
          taxRate: inv.taxRate,
          cgst: inv.cgst,
          sgst: inv.sgst,
          igst: inv.igst,
          totalAmount: inv.totalAmount,
        };

        if (inv.client.gstin && inv.client.gstin.trim().length >= 15) {
          b2bInvoices.push(row);
        } else {
          b2cInvoices.push(row);
        }
      });

      // CSV Export if requested
      if (format === 'csv') {
        const headers = [
          'Invoice Number',
          'Invoice Date',
          'Customer Name',
          'Customer GSTIN',
          'Place of Supply',
          'Taxable Value (INR)',
          'Rate (%)',
          'CGST (INR)',
          'SGST (INR)',
          'IGST (INR)',
          'Invoice Total (INR)',
        ];

        const rows = [...b2bInvoices, ...b2cInvoices].map((r) => [
          `"${r.invoiceId}"`,
          `"${r.date}"`,
          `"${r.clientName.replace(/"/g, '""')}"`,
          `"${r.gstin}"`,
          `"${r.placeOfSupply}"`,
          r.taxableValue,
          r.taxRate,
          r.cgst,
          r.sgst,
          r.igst,
          r.totalAmount,
        ]);

        const csvContent = [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="CodesSeven-GST-Report-${currentYear}.csv"`);
        res.send(csvContent);
        return;
      }

      res.json({
        success: true,
        data: {
          period: { month: month || 'Full Year', year: currentYear },
          summary: {
            totalInvoicesCount: invoices.length,
            totalTaxableValue: Math.round(totalTaxable * 100) / 100,
            totalCGST: Math.round(totalCGST * 100) / 100,
            totalSGST: Math.round(totalSGST * 100) / 100,
            totalIGST: Math.round(totalIGST * 100) / 100,
            totalTaxCollected: Math.round((totalCGST + totalSGST + totalIGST) * 100) / 100,
            totalInvoiceValue: Math.round(totalInvoiceValue * 100) / 100,
          },
          b2bInvoices,
          b2cInvoices,
        },
      });
    } catch (error: any) {
      console.error('GST Report error:', error);
      res.status(500).json({ success: false, message: 'Failed to generate GST report' });
    }
  }

  /**
   * 11. Dashboard Analytics (From Actual PostgreSQL Records)
   */
  static async getInvoiceAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const allInvoices = await prisma.invoice.findMany({
        select: {
          id: true,
          totalAmount: true,
          paidAmount: true,
          balanceAmount: true,
          status: true,
          invoiceDate: true,
          dueDate: true,
          cgst: true,
          sgst: true,
          igst: true,
        },
      });

      const totalInvoices = allInvoices.length;
      let totalValue = 0;
      let totalReceived = 0;
      let totalBalance = 0;
      let overdueAmount = 0;
      let overdueCount = 0;
      let totalGST = 0;

      const now = new Date();
      const monthlyMap: Record<string, { month: string; billed: number; collected: number }> = {};

      allInvoices.forEach((inv) => {
        const tot = Number(inv.totalAmount || 0);
        const paid = Number(inv.paidAmount || 0);
        const bal = Number(inv.balanceAmount || 0);

        totalValue += tot;
        totalReceived += paid;
        totalBalance += bal;
        totalGST += Number(inv.cgst || 0) + Number(inv.sgst || 0) + Number(inv.igst || 0);

        if (new Date(inv.dueDate) < now && inv.status !== InvoiceStatus.PAID && inv.status !== InvoiceStatus.CANCELLED) {
          overdueAmount += bal;
          overdueCount++;
        }

        const dateObj = new Date(inv.invoiceDate);
        const monthKey = dateObj.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        if (!monthlyMap[monthKey]) {
          monthlyMap[monthKey] = { month: monthKey, billed: 0, collected: 0 };
        }
        monthlyMap[monthKey].billed += tot;
        monthlyMap[monthKey].collected += paid;
      });

      const collectionRate = totalValue > 0 ? Math.round((totalReceived / totalValue) * 100 * 10) / 10 : 0;

      res.json({
        success: true,
        data: {
          totalInvoices,
          totalValue: Math.round(totalValue * 100) / 100,
          totalReceived: Math.round(totalReceived * 100) / 100,
          totalBalance: Math.round(totalBalance * 100) / 100,
          overdueAmount: Math.round(overdueAmount * 100) / 100,
          overdueCount,
          totalGST: Math.round(totalGST * 100) / 100,
          collectionRate,
          monthlyTrends: Object.values(monthlyMap),
        },
      });
    } catch (error: any) {
      console.error('Invoice analytics error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve invoice analytics' });
    }
  }

  /**
   * 12. Delete Invoice (Safety rules: only draft or unpaid without transactions)
   */
  static async deleteInvoice(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const invoice = await prisma.invoice.findUnique({
        where: { id },
        include: { payments: true, adjustments: true },
      });

      if (!invoice) {
        res.status(404).json({ success: false, message: 'Invoice not found' });
        return;
      }

      if (invoice.payments.length > 0 || invoice.paidAmount > 0) {
        res.status(400).json({
          success: false,
          message: 'Cannot delete invoice with recorded payments. Please cancel the invoice or issue a Credit Note.',
        });
        return;
      }

      if (invoice.adjustments.length > 0) {
        res.status(400).json({
          success: false,
          message: 'Cannot delete invoice with active Credit or Debit Notes.',
        });
        return;
      }

      await prisma.invoiceItem.deleteMany({ where: { invoiceId: id } });
      await prisma.paymentReminder.deleteMany({ where: { invoiceId: id } });
      await prisma.invoice.delete({ where: { id } });

      await logAudit(req, 'DELETE', 'INVOICE', id, null, { invoiceId: invoice.invoiceId });

      res.json({ success: true, message: `Invoice ${invoice.invoiceId} deleted successfully` });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to delete invoice' });
    }
  }

  /**
   * 13. Authenticated PDF Generation & Streaming Download
   */
  static async generatePDF(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required. No token provided.' });
        return;
      }

      const { id } = req.params;
      const invoice = await prisma.invoice.findFirst({
        where: { OR: [{ id }, { invoiceId: id }] },
        include: { client: true, items: { orderBy: { itemOrder: 'asc' } }, project: true, quotation: true },
      });

      if (!invoice) {
        res.status(404).json({ success: false, message: 'Invoice not found' });
        return;
      }

      const allowed = await InvoiceController.canAccessInvoice(req, invoice);
      if (!allowed) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permission to download this invoice PDF.',
        });
        return;
      }

      const brand = await SettingsService.getBrandInfo();
      const filename = await PDFService.generateInvoicePDF(invoice, brand);

      await prisma.invoice.update({
        where: { id: invoice.id },
        data: { pdfPath: filename, pdfGeneratedAt: new Date() },
      });

      const safeFile = path.basename(filename);
      const pdfFilePath = path.resolve(__dirname, '../../storage', safeFile);
      if (!fs.existsSync(pdfFilePath)) {
        res.status(500).json({ success: false, message: 'Generated invoice PDF could not be located on disk' });
        return;
      }

      const downloadFilename = `${invoice.invoiceId.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadFilename}"`);
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(pdfFilePath);
    } catch (error: any) {
      console.error('Invoice PDF error:', error);
      res.status(500).json({ success: false, message: 'Failed to generate invoice PDF' });
    }
  }

  static async downloadPDF(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required. No token provided.' });
        return;
      }

      const { filename } = req.params;
      const safeFilename = path.basename(filename);
      const derivedInvoiceId = safeFilename.replace(/^Invoice-/i, '').replace(/\.pdf$/i, '');

      const invoice = await prisma.invoice.findFirst({
        where: {
          OR: [{ pdfPath: safeFilename }, { invoiceId: derivedInvoiceId }],
        },
        include: { client: true, project: true, quotation: true },
      });

      if (!invoice) {
        res.status(404).json({ success: false, message: 'Invoice record not found for requested PDF' });
        return;
      }

      const allowed = await InvoiceController.canAccessInvoice(req, invoice);
      if (!allowed) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permission to download this invoice PDF.',
        });
        return;
      }

      const filePath = path.resolve(__dirname, '../../storage', safeFilename);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ success: false, message: 'Invoice file not found' });
        return;
      }

      const downloadFilename = `${invoice.invoiceId.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadFilename}"`);
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(filePath);
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Error downloading invoice' });
    }
  }

  static async downloadAdjustmentPDF(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { filename } = req.params;
      const safeFilename = path.basename(filename);
      const filePath = path.resolve(__dirname, '../../storage', safeFilename);

      if (!fs.existsSync(filePath)) {
        res.status(404).json({ success: false, message: 'Adjustment note file not found' });
        return;
      }

      res.download(filePath, safeFilename);
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Error downloading adjustment note' });
    }
  }

  /**
   * 14. Send Invoice via Email or WhatsApp
   */
  static async sendInvoice(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { channel, recipientEmail, recipientPhone, customMessage } = req.body;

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
        const brand = await SettingsService.getBrandInfo();
        pdfFilename = await PDFService.generateInvoicePDF(invoice, brand);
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

        const msgText =
          customMessage ||
          `Hello ${contactPerson}, Tax Invoice ${invoice.invoiceId} from CodesSeven Technologies has been issued.\nTotal: INR ${Number(invoice.totalAmount).toLocaleString('en-IN')}.\nDue Date: ${new Date(invoice.dueDate).toLocaleDateString('en-IN')}.\nBalance: INR ${Number(invoice.balanceAmount).toLocaleString('en-IN')}.\n\nThank you for choosing CodesSeven Technologies!`;

        const result = await WhatsAppService.sendMessage({
          toPhone: targetPhone,
          templateName: 'INVOICE_DELIVERY',
          customText: msgText,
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

        const template = await EmailService.renderTemplateWithSettings('INVOICE', {
          contactPerson,
          invoiceId: invoice.invoiceId,
          totalAmount: invoice.totalAmount,
          dueDate: new Date(invoice.dueDate).toLocaleDateString('en-IN'),
          balanceAmount: invoice.balanceAmount,
        });

        const result = await EmailService.sendEmail({
          to: targetEmail,
          subject: template.subject,
          htmlContent: customMessage ? `<div style="font-family:sans-serif;">${customMessage.replace(/\n/g, '<br/>')}</div>` : template.html,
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
