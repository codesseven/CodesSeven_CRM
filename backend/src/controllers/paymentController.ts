import fs from 'fs';
import path from 'path';
import ExcelJS from 'exceljs';
import { Response } from 'express';
import {
  InvoiceStatus,
  PaymentMethod,
  PaymentStatus,
  Role,
} from '@prisma/client';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { logAudit } from '../middleware/auditMiddleware';
import { generateEntityId } from '../services/idGeneratorService';
import { PDFService } from '../services/pdfService';
import { SettingsService } from '../services/settingsService';

const VALID_COLLECTION_STATUSES: PaymentStatus[] = [
  PaymentStatus.PENDING_VERIFICATION,
  PaymentStatus.CONFIRMED,
  PaymentStatus.RECONCILED,
  PaymentStatus.UNMATCHED,
];

const RECONCILIATION_ALLOWED_TARGET_STATUSES: PaymentStatus[] = [
  PaymentStatus.PENDING_VERIFICATION,
  PaymentStatus.CONFIRMED,
  PaymentStatus.RECONCILED,
  PaymentStatus.UNMATCHED,
  PaymentStatus.REJECTED,
];

export class PaymentController {
  private static isFinanceReconciler(role?: Role): boolean {
    return role === Role.SUPER_ADMIN || role === Role.ADMIN || role === Role.ACCOUNTS;
  }

  private static buildRoleScopeWhere(req: AuthenticatedRequest): any {
    if (!req.user) return { id: 'FORBIDDEN_ANON' };
    if (
      req.user.role === Role.SUPER_ADMIN ||
      req.user.role === Role.ADMIN ||
      req.user.role === Role.ACCOUNTS ||
      req.user.role === Role.SALES_MANAGER
    ) {
      return {};
    }

    if (req.user.role === Role.EMPLOYEE) {
      return {
        OR: [
          { recordedById: req.user.userId },
          { invoice: { createdById: req.user.userId } },
          { client: { assignedToId: req.user.userId } },
          { invoice: { project: { managerId: req.user.userId } } },
          { invoice: { project: { members: { some: { userId: req.user.userId } } } } },
        ],
      };
    }

    return { id: 'FORBIDDEN_CLIENT' };
  }

  private static async canAccessPayment(
    req: AuthenticatedRequest,
    payment: any
  ): Promise<boolean> {
    if (!req.user) return false;
    if (
      req.user.role === Role.SUPER_ADMIN ||
      req.user.role === Role.ADMIN ||
      req.user.role === Role.ACCOUNTS ||
      req.user.role === Role.SALES_MANAGER
    ) {
      return true;
    }

    if (req.user.role === Role.EMPLOYEE) {
      if (payment.recordedById === req.user.userId) return true;
      if (payment.invoice?.createdById === req.user.userId) return true;
      if (payment.client?.assignedToId === req.user.userId) return true;
      if (payment.invoice?.project?.managerId === req.user.userId) return true;
      if (payment.invoice?.projectId) {
        const membership = await prisma.projectMember.findUnique({
          where: {
            projectId_userId: {
              projectId: payment.invoice.projectId,
              userId: req.user.userId,
            },
          },
          select: { id: true },
        });
        if (membership) return true;
      }
      return false;
    }

    return false;
  }

  private static buildFilteredWhere(req: AuthenticatedRequest): any {
    const { search, method, status, startDate, endDate, invoiceId } = req.query;
    const andConditions: any[] = [];

    const roleScope = PaymentController.buildRoleScopeWhere(req);
    if (Object.keys(roleScope).length > 0) {
      andConditions.push(roleScope);
    }

    if (method && method !== 'ALL') {
      andConditions.push({ method: String(method) as PaymentMethod });
    }

    if (status && status !== 'ALL') {
      andConditions.push({ status: String(status) as PaymentStatus });
    }

    if (invoiceId) {
      andConditions.push({ invoiceId: String(invoiceId) });
    }

    if (startDate || endDate) {
      const dateRange: any = {};
      if (startDate) {
        dateRange.gte = new Date(String(startDate));
      }
      if (endDate) {
        const end = new Date(String(endDate));
        end.setHours(23, 59, 59, 999);
        dateRange.lte = end;
      }
      andConditions.push({ paymentDate: dateRange });
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      andConditions.push({
        OR: [
          { paymentId: { contains: q, mode: 'insensitive' } },
          { utrNumber: { contains: q, mode: 'insensitive' } },
          { referenceNumber: { contains: q, mode: 'insensitive' } },
          { invoice: { invoiceId: { contains: q, mode: 'insensitive' } } },
          { client: { companyName: { contains: q, mode: 'insensitive' } } },
          { client: { gstin: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }

    return andConditions.length > 0 ? { AND: andConditions } : {};
  }

  /**
   * Compute exact Previous Outstanding & Remaining Balance for each receipt in an invoice's chronological stream.
   */
  private static async computeInvoiceBalancesMap(invoiceIds: string[]) {
    if (invoiceIds.length === 0) return new Map<string, { previousOutstanding: number; remainingBalance: number }>();

    const invoices = await prisma.invoice.findMany({
      where: { id: { in: Array.from(new Set(invoiceIds)) } },
      select: {
        id: true,
        totalAmount: true,
        payments: {
          orderBy: [{ paymentDate: 'asc' }, { createdAt: 'asc' }],
          select: { id: true, amount: true, status: true },
        },
      },
    });

    const map = new Map<string, { previousOutstanding: number; remainingBalance: number }>();

    invoices.forEach((inv) => {
      let runningPaid = 0;
      inv.payments.forEach((p) => {
        const prevOut = Math.max(0, Math.round((inv.totalAmount - runningPaid) * 100) / 100);
        const counts =
          p.status !== PaymentStatus.REJECTED && p.status !== PaymentStatus.FAILED;
        const afterPaid = counts ? runningPaid + Number(p.amount || 0) : runningPaid;
        const remBal = Math.max(0, Math.round((inv.totalAmount - afterPaid) * 100) / 100);
        map.set(p.id, {
          previousOutstanding: prevOut,
          remainingBalance: remBal,
        });
        if (counts) runningPaid = afterPaid;
      });
    });

    return map;
  }

  /**
   * 1. LIST PAYMENTS + DYNAMIC POSTGRESQL SUMMARY CARDS + PAGINATION
   */
  static async listPayments(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const pageNum = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
      const take = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '15'), 10) || 15));
      const skip = (pageNum - 1) * take;

      const filteredWhere = PaymentController.buildFilteredWhere(req);
      const roleScope = PaymentController.buildRoleScopeWhere(req);

      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

      const [
        payments,
        total,
        totalAgg,
        todayAgg,
        monthAgg,
        pendingRecAgg,
        reconciledAgg,
      ] = await Promise.all([
        prisma.payment.findMany({
          where: filteredWhere,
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
            client: {
              select: {
                id: true,
                clientId: true,
                companyName: true,
                contactPerson: true,
                gstin: true,
                email: true,
                phone: true,
              },
            },
            recordedBy: { select: { id: true, name: true, employeeId: true } },
            confirmedBy: { select: { id: true, name: true, employeeId: true } },
            reconciledBy: { select: { id: true, name: true, employeeId: true } },
          },
          orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }],
          skip,
          take,
        }),
        prisma.payment.count({ where: filteredWhere }),
        prisma.payment.aggregate({
          where: { ...roleScope, status: { in: VALID_COLLECTION_STATUSES } },
          _sum: { amount: true },
          _count: { id: true },
        }),
        prisma.payment.aggregate({
          where: {
            ...roleScope,
            status: { in: VALID_COLLECTION_STATUSES },
            paymentDate: { gte: startOfToday, lte: endOfToday },
          },
          _sum: { amount: true },
          _count: { id: true },
        }),
        prisma.payment.aggregate({
          where: {
            ...roleScope,
            status: { in: VALID_COLLECTION_STATUSES },
            paymentDate: { gte: startOfMonth, lte: endOfMonth },
          },
          _sum: { amount: true },
          _count: { id: true },
        }),
        prisma.payment.aggregate({
          where: {
            ...roleScope,
            status: {
              in: [
                PaymentStatus.PENDING_VERIFICATION,
                PaymentStatus.CONFIRMED,
                PaymentStatus.UNMATCHED,
              ],
            },
          },
          _sum: { amount: true },
          _count: { id: true },
        }),
        prisma.payment.aggregate({
          where: { ...roleScope, status: PaymentStatus.RECONCILED },
          _sum: { amount: true },
          _count: { id: true },
        }),
      ]);

      const balancesMap = await PaymentController.computeInvoiceBalancesMap(
        payments.map((p) => p.invoiceId)
      );

      const enriched = payments.map((p) => ({
        ...p,
        previousOutstanding: balancesMap.get(p.id)?.previousOutstanding ?? 0,
        remainingBalance: balancesMap.get(p.id)?.remainingBalance ?? p.invoice?.balanceAmount ?? 0,
      }));

      res.json({
        success: true,
        data: enriched,
        pagination: {
          total,
          page: pageNum,
          limit: take,
          totalPages: Math.max(1, Math.ceil(total / take)),
        },
        summary: {
          totalCollected: Math.round(Number(totalAgg._sum.amount || 0) * 100) / 100,
          totalReceiptsCount: totalAgg._count.id || 0,
          todayCollection: Math.round(Number(todayAgg._sum.amount || 0) * 100) / 100,
          todayReceiptsCount: todayAgg._count.id || 0,
          monthlyCollection: Math.round(Number(monthAgg._sum.amount || 0) * 100) / 100,
          monthlyReceiptsCount: monthAgg._count.id || 0,
          pendingReconciliationAmount:
            Math.round(Number(pendingRecAgg._sum.amount || 0) * 100) / 100,
          pendingReconciliationCount: pendingRecAgg._count.id || 0,
          reconciledAmount: Math.round(Number(reconciledAgg._sum.amount || 0) * 100) / 100,
          reconciledCount: reconciledAgg._count.id || 0,
        },
      });
    } catch (error: any) {
      console.error('List payments error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve payment records' });
    }
  }

  /**
   * 2. GET PAYMENT DETAILS + FULL INVOICE PAYMENT HISTORY + AUDIT LOGS
   */
  static async getPaymentById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const payment = await prisma.payment.findFirst({
        where: { OR: [{ id }, { paymentId: id }] },
        include: {
          invoice: {
            include: {
              project: { select: { id: true, projectId: true, title: true, managerId: true } },
              payments: {
                include: {
                  recordedBy: { select: { id: true, name: true, employeeId: true } },
                  reconciledBy: { select: { id: true, name: true, employeeId: true } },
                },
                orderBy: [{ paymentDate: 'asc' }, { createdAt: 'asc' }],
              },
            },
          },
          client: true,
          recordedBy: { select: { id: true, name: true, employeeId: true, email: true } },
          confirmedBy: { select: { id: true, name: true, employeeId: true, email: true } },
          reconciledBy: { select: { id: true, name: true, employeeId: true, email: true } },
        },
      });

      if (!payment) {
        res.status(404).json({ success: false, message: 'Payment receipt not found' });
        return;
      }

      const allowed = await PaymentController.canAccessPayment(req, payment);
      if (!allowed) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permission to view this payment receipt.',
        });
        return;
      }

      const balancesMap = await PaymentController.computeInvoiceBalancesMap([payment.invoiceId]);

      const [bankTransactions, auditHistory] = await Promise.all([
        prisma.bankTransaction.findMany({
          where: {
            OR: [
              ...(payment.utrNumber ? [{ utrNumber: payment.utrNumber }] : []),
              { matchedPaymentId: payment.id },
              { matchStatus: 'UNMATCHED' },
            ],
          },
          orderBy: { transactionDate: 'desc' },
          take: 25,
        }),
        prisma.auditLog.findMany({
          where: { entity: 'PAYMENT', entityId: payment.id },
          include: { user: { select: { id: true, name: true, employeeId: true, role: true } } },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
      ]);

      const invoiceHistory = payment.invoice.payments.map((hp) => ({
        ...hp,
        previousOutstanding: balancesMap.get(hp.id)?.previousOutstanding ?? 0,
        remainingBalance: balancesMap.get(hp.id)?.remainingBalance ?? 0,
      }));

      res.json({
        success: true,
        data: {
          ...payment,
          previousOutstanding: balancesMap.get(payment.id)?.previousOutstanding ?? 0,
          remainingBalance: balancesMap.get(payment.id)?.remainingBalance ?? payment.invoice.balanceAmount,
          invoicePaymentHistory: invoiceHistory,
          bankTransactions,
          auditHistory,
        },
      });
    } catch (error: any) {
      console.error('Get payment details error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve payment details' });
    }
  }

  /**
   * 3. AUTHENTICATED PAYMENT RECEIPT PDF STREAMING (CS-PAY-2026-XXXXXX.pdf)
   */
  static async generateReceiptPDF(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required. No token provided.' });
        return;
      }

      const { id } = req.params;
      const payment = await prisma.payment.findFirst({
        where: { OR: [{ id }, { paymentId: id }] },
        include: {
          invoice: {
            include: {
              project: { select: { id: true, managerId: true } },
            },
          },
          client: true,
          recordedBy: { select: { id: true, name: true, employeeId: true } },
          confirmedBy: { select: { id: true, name: true, employeeId: true } },
          reconciledBy: { select: { id: true, name: true, employeeId: true } },
        },
      });

      if (!payment) {
        res.status(404).json({ success: false, message: 'Payment receipt not found' });
        return;
      }

      const allowed = await PaymentController.canAccessPayment(req, payment);
      if (!allowed) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permission to download this payment receipt.',
        });
        return;
      }

      const balancesMap = await PaymentController.computeInvoiceBalancesMap([payment.invoiceId]);
      const balInfo = balancesMap.get(payment.id) || {
        previousOutstanding: Number(payment.invoice.balanceAmount || 0) + Number(payment.amount || 0),
        remainingBalance: Number(payment.invoice.balanceAmount || 0),
      };

      const brand = await SettingsService.getBrandInfo();
      const filename = await PDFService.generatePaymentReceiptPDF({
        ...payment,
        previousOutstanding: balInfo.previousOutstanding,
        remainingBalance: balInfo.remainingBalance,
      }, brand);

      await prisma.payment.update({
        where: { id: payment.id },
        data: { receiptPath: filename },
      });

      const pdfPath = path.resolve(__dirname, '../../storage', path.basename(filename));
      if (!fs.existsSync(pdfPath)) {
        res.status(500).json({ success: false, message: 'Generated payment receipt PDF missing from storage' });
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
      console.error('Payment PDF error:', error);
      res.status(500).json({ success: false, message: 'Failed to generate payment receipt PDF' });
    }
  }

  /**
   * 4. BANK RECONCILIATION & PAYMENT VERIFICATION (Accounts / Super Admin / Admin Only)
   */
  static async reconcilePayment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user || !PaymentController.isFinanceReconciler(req.user.role)) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only authorized Accounts or Super Admin users can reconcile payments.',
        });
        return;
      }

      const { id } = req.params;
      const { status, utrNumber, referenceNumber, bankTransactionId, remarks } = req.body;

      if (!status || !RECONCILIATION_ALLOWED_TARGET_STATUSES.includes(status as PaymentStatus)) {
        res.status(400).json({
          success: false,
          message:
            'Valid status required: PENDING_VERIFICATION, CONFIRMED, RECONCILED, UNMATCHED, or REJECTED',
        });
        return;
      }

      const targetStatus = status as PaymentStatus;
      const existing = await prisma.payment.findUnique({
        where: { id },
        include: { invoice: true },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Payment record not found' });
        return;
      }

      const cleanUtr =
        utrNumber !== undefined ? (utrNumber?.trim() || null) : existing.utrNumber;
      const cleanRef =
        referenceNumber !== undefined
          ? referenceNumber?.trim() || null
          : existing.referenceNumber;

      if (cleanUtr && cleanUtr !== existing.utrNumber) {
        const dup = await prisma.payment.findFirst({
          where: {
            id: { not: existing.id },
            utrNumber: cleanUtr,
            status: { notIn: [PaymentStatus.REJECTED, PaymentStatus.FAILED] },
          },
        });
        if (dup) {
          res.status(409).json({
            success: false,
            message: `UTR "${cleanUtr}" is already linked to receipt ${dup.paymentId}.`,
          });
          return;
        }
      }

      const actorId = req.user.userId;

      const updatedResult = await prisma.$transaction(async (tx) => {
        const inv = await tx.invoice.findUniqueOrThrow({
          where: { id: existing.invoiceId },
          include: { payments: true },
        });

        // Prevent restoring a previously rejected payment if it would overpay the invoice
        const wasExcluded =
          existing.status === PaymentStatus.REJECTED || existing.status === PaymentStatus.FAILED;
        const willBeIncluded =
          targetStatus !== PaymentStatus.REJECTED && targetStatus !== PaymentStatus.FAILED;

        if (wasExcluded && willBeIncluded) {
          const otherValidSum = inv.payments
            .filter(
              (p) =>
                p.id !== existing.id &&
                p.status !== PaymentStatus.REJECTED &&
                p.status !== PaymentStatus.FAILED
            )
            .reduce((sum, p) => sum + Number(p.amount || 0), 0);

          if (otherValidSum + existing.amount > inv.totalAmount + 0.01) {
            throw new Error(
              `OVERPAY_GUARD: Re-activating ₹${existing.amount} would exceed invoice total ₹${inv.totalAmount}`
            );
          }
        }

        const updatedPayment = await tx.payment.update({
          where: { id: existing.id },
          data: {
            status: targetStatus,
            utrNumber: cleanUtr,
            referenceNumber: cleanRef,
            bankTransactionId:
              bankTransactionId !== undefined
                ? bankTransactionId || null
                : existing.bankTransactionId,
            reconciledById: actorId,
            reconciledAt: new Date(),
            reconciliationRemarks:
              remarks !== undefined ? remarks?.trim() || null : existing.reconciliationRemarks,
            confirmedById:
              targetStatus === PaymentStatus.CONFIRMED || targetStatus === PaymentStatus.RECONCILED
                ? existing.confirmedById || actorId
                : existing.confirmedById,
          },
          include: {
            invoice: true,
            client: true,
            recordedBy: { select: { id: true, name: true, employeeId: true } },
            confirmedBy: { select: { id: true, name: true, employeeId: true } },
            reconciledBy: { select: { id: true, name: true, employeeId: true } },
          },
        });

        // Sync BankTransaction if linked or UTR provided
        const bankMatchStatus =
          targetStatus === PaymentStatus.RECONCILED
            ? 'MATCHED'
            : targetStatus === PaymentStatus.UNMATCHED
            ? 'FLAGGED'
            : 'UNMATCHED';

        if (bankTransactionId) {
          await tx.bankTransaction.update({
            where: { id: String(bankTransactionId) },
            data: {
              matchStatus: bankMatchStatus,
              matchedPaymentId: targetStatus === PaymentStatus.RECONCILED ? existing.id : null,
              matchedInvoiceId: targetStatus === PaymentStatus.RECONCILED ? existing.invoiceId : null,
              matchedAt: targetStatus === PaymentStatus.RECONCILED ? new Date() : null,
              matchedById: targetStatus === PaymentStatus.RECONCILED ? actorId : null,
            },
          });
        } else if (cleanUtr) {
          await tx.bankTransaction.upsert({
            where: { utrNumber: cleanUtr },
            update: {
              matchStatus: bankMatchStatus,
              matchedPaymentId: targetStatus === PaymentStatus.RECONCILED ? existing.id : null,
              matchedInvoiceId: targetStatus === PaymentStatus.RECONCILED ? existing.invoiceId : null,
              matchedAt: targetStatus === PaymentStatus.RECONCILED ? new Date() : null,
              matchedById: targetStatus === PaymentStatus.RECONCILED ? actorId : null,
            },
            create: {
              transactionId: `TXN-${Date.now()}`,
              transactionDate: existing.paymentDate,
              amount: existing.amount,
              type: 'CREDIT',
              utrNumber: cleanUtr,
              description: `${existing.paymentId} • ${inv.invoiceId}`,
              matchStatus: bankMatchStatus,
              matchedPaymentId: targetStatus === PaymentStatus.RECONCILED ? existing.id : null,
              matchedInvoiceId: targetStatus === PaymentStatus.RECONCILED ? existing.invoiceId : null,
              matchedAt: targetStatus === PaymentStatus.RECONCILED ? new Date() : null,
              matchedById: targetStatus === PaymentStatus.RECONCILED ? actorId : null,
            },
          });
        }

        // Recalculate parent invoice totals cleanly from all valid non-rejected/non-failed payments
        const refreshedPayments = await tx.payment.findMany({
          where: {
            invoiceId: inv.id,
            status: { notIn: [PaymentStatus.REJECTED, PaymentStatus.FAILED] },
          },
          select: { amount: true },
        });
        const totalPaid =
          Math.round(refreshedPayments.reduce((s, p) => s + Number(p.amount || 0), 0) * 100) / 100;
        const nextBalance = Math.max(0, Math.round((inv.totalAmount - totalPaid) * 100) / 100);
        const nextInvoiceStatus =
          nextBalance <= 0.01
            ? InvoiceStatus.PAID
            : totalPaid > 0
            ? InvoiceStatus.PARTIALLY_PAID
            : InvoiceStatus.ISSUED;

        await tx.invoice.update({
          where: { id: inv.id },
          data: {
            paidAmount: totalPaid,
            balanceAmount: nextBalance,
            status: nextInvoiceStatus,
          },
        });

        return updatedPayment;
      });

      const activityId = await generateEntityId('ACTIVITY');
      await prisma.activity.create({
        data: {
          activityId,
          type: 'PAYMENT_RECONCILED',
          summary: `Payment ${updatedResult.paymentId} marked ${targetStatus}`,
          details: remarks ? `Remarks: ${remarks}` : `Updated by ${req.user.name}`,
          clientId: updatedResult.clientId,
          userId: req.user.userId,
        },
      });

      await logAudit(
        req,
        'RECONCILE_PAYMENT',
        'PAYMENT',
        updatedResult.id,
        { status: existing.status, utrNumber: existing.utrNumber },
        {
          status: updatedResult.status,
          utrNumber: updatedResult.utrNumber,
          remarks: updatedResult.reconciliationRemarks,
        }
      );

      res.json({
        success: true,
        message: `Payment ${updatedResult.paymentId} updated to ${targetStatus.replace(/_/g, ' ')}`,
        data: updatedResult,
      });
    } catch (error: any) {
      if (error?.message?.startsWith('OVERPAY_GUARD:')) {
        res.status(400).json({ success: false, message: error.message.replace('OVERPAY_GUARD: ', '') });
        return;
      }
      console.error('Reconcile payment error:', error);
      res.status(500).json({ success: false, message: 'Failed to reconcile payment' });
    }
  }

  /**
   * 5. EXPORT PAYMENTS / COLLECTION REPORT (CSV & EXCEL)
   */
  static async exportPayments(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const format = String(req.query.format || 'xlsx').toLowerCase();
      const reportType = String(req.query.reportType || 'detailed').toLowerCase();
      const filteredWhere = PaymentController.buildFilteredWhere(req);

      const payments = await prisma.payment.findMany({
        where: filteredWhere,
        include: {
          invoice: {
            select: { invoiceId: true, totalAmount: true, balanceAmount: true, status: true },
          },
          client: {
            select: { companyName: true, gstin: true, clientId: true },
          },
          recordedBy: { select: { name: true } },
          reconciledBy: { select: { name: true } },
        },
        orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }],
      });

      const validPayments = payments.filter(
        (p) => p.status !== PaymentStatus.REJECTED && p.status !== PaymentStatus.FAILED
      );
      const totalAmt = validPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
      const reconciledAmt = payments
        .filter((p) => p.status === PaymentStatus.RECONCILED)
        .reduce((s, p) => s + Number(p.amount || 0), 0);
      const pendingRecAmt = validPayments
        .filter((p) => p.status !== PaymentStatus.RECONCILED)
        .reduce((s, p) => s + Number(p.amount || 0), 0);

      if (format === 'csv') {
        const lines: string[] = [];
        if (reportType === 'summary') {
          lines.push('Report Type,Filtered Payment Summary Report');
          lines.push(`Generated At,${new Date().toISOString()}`);
          lines.push(`Total Filtered Receipts,${payments.length}`);
          lines.push(`Total Valid Collected (INR),${totalAmt.toFixed(2)}`);
          lines.push(`Reconciled Amount (INR),${reconciledAmt.toFixed(2)}`);
          lines.push(`Pending Reconciliation (INR),${pendingRecAmt.toFixed(2)}`);
          lines.push('');
        }

        lines.push(
          [
            'Receipt #',
            'Invoice #',
            'Client Company',
            'GSTIN',
            'Payment Date',
            'Method',
            'Bank UTR / Ref',
            'Amount (INR)',
            'Status',
            'Invoice Balance (INR)',
            'Reconciled By',
            'Reconciliation Remarks',
          ].join(',')
        );

        payments.forEach((p) => {
          lines.push(
            [
              `"${p.paymentId}"`,
              `"${p.invoice?.invoiceId || ''}"`,
              `"${(p.client?.companyName || '').replace(/"/g, '""')}"`,
              `"${p.client?.gstin || 'URP'}"`,
              `"${new Date(p.paymentDate).toLocaleDateString('en-IN')}"`,
              `"${p.method}"`,
              `"${p.utrNumber || p.referenceNumber || ''}"`,
              Number(p.amount || 0).toFixed(2),
              `"${p.status}"`,
              Number(p.invoice?.balanceAmount || 0).toFixed(2),
              `"${p.reconciledBy?.name || ''}"`,
              `"${(p.reconciliationRemarks || '').replace(/"/g, '""')}"`,
            ].join(',')
          );
        });

        const fname =
          reportType === 'summary'
            ? `CodesSeven-Payment-Summary-${Date.now()}.csv`
            : `CodesSeven-Collection-Report-${Date.now()}.csv`;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${fname}"`);
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.send(lines.join('\n'));
        return;
      }

      // Excel Export via ExcelJS
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'CodesSeven CRM';

      if (reportType === 'summary') {
        const sumSheet = workbook.addWorksheet('Collection Summary');
        sumSheet.columns = [
          { header: 'Metric', key: 'metric', width: 34 },
          { header: 'Value', key: 'value', width: 28 },
        ];
        sumSheet.getRow(1).font = { bold: true };
        sumSheet.addRows([
          { metric: 'Generated Timestamp', value: new Date().toLocaleString('en-IN') },
          { metric: 'Total Receipts (Filtered)', value: payments.length },
          { metric: 'Total Collected (INR)', value: totalAmt },
          { metric: 'Reconciled Amount (INR)', value: reconciledAmt },
          { metric: 'Pending Reconciliation (INR)', value: pendingRecAmt },
        ]);
      }

      const sheet = workbook.addWorksheet('Payment Receipts');
      sheet.columns = [
        { header: 'Receipt #', key: 'paymentId', width: 20 },
        { header: 'Invoice #', key: 'invoiceId', width: 20 },
        { header: 'Client Company', key: 'companyName', width: 34 },
        { header: 'GSTIN', key: 'gstin', width: 18 },
        { header: 'Payment Date', key: 'paymentDate', width: 15 },
        { header: 'Method', key: 'method', width: 16 },
        { header: 'Bank UTR / Reference', key: 'utr', width: 24 },
        { header: 'Amount (INR)', key: 'amount', width: 16 },
        { header: 'Status', key: 'status', width: 20 },
        { header: 'Invoice Balance (INR)', key: 'balance', width: 18 },
        { header: 'Reconciled By', key: 'reconciledBy', width: 20 },
        { header: 'Remarks', key: 'remarks', width: 30 },
      ];
      sheet.getRow(1).font = { bold: true };

      payments.forEach((p) => {
        sheet.addRow({
          paymentId: p.paymentId,
          invoiceId: p.invoice?.invoiceId || '',
          companyName: p.client?.companyName || '',
          gstin: p.client?.gstin || 'URP',
          paymentDate: new Date(p.paymentDate).toLocaleDateString('en-IN'),
          method: p.method,
          utr: p.utrNumber || p.referenceNumber || '',
          amount: Number(p.amount || 0),
          status: p.status,
          balance: Number(p.invoice?.balanceAmount || 0),
          reconciledBy: p.reconciledBy?.name || 'Pending',
          remarks: p.reconciliationRemarks || p.notes || '',
        });
      });

      const fname =
        reportType === 'summary'
          ? `CodesSeven-Payment-Summary-${Date.now()}.xlsx`
          : `CodesSeven-Collection-Report-${Date.now()}.xlsx`;
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${fname}"`);
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
      await workbook.xlsx.write(res);
      res.end();
    } catch (error: any) {
      console.error('Export payments error:', error);
      res.status(500).json({ success: false, message: 'Failed to export payment report' });
    }
  }
}
