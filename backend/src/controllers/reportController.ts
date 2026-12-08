import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { PDFService } from '../services/pdfService';
import { SettingsService } from '../services/settingsService';
import * as xlsx from 'xlsx';
import path from 'path';
import fs from 'fs';

function parseFilters(query: any) {
  const startDate = query.startDate as string | undefined;
  const endDate = query.endDate as string | undefined;
  const module = ((query.module as string) || (query.entity as string) || 'all').toLowerCase();
  const status = (query.status as string || '').trim();
  const industry = (query.industry as string || '').trim();

  let gte: Date | undefined;
  let lte: Date | undefined;

  if (startDate) {
    const d = new Date(startDate);
    if (!isNaN(d.getTime())) {
      d.setHours(0, 0, 0, 0);
      gte = d;
    }
  }

  if (endDate) {
    const d = new Date(endDate);
    if (!isNaN(d.getTime())) {
      d.setHours(23, 59, 59, 999);
      lte = d;
    }
  }

  const dateRange = gte || lte ? { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) } : undefined;

  // Enum validation arrays
  const LEAD_STATUSES = ['NEW', 'CONTACTED', 'INTERESTED', 'FOLLOW_UP', 'PROPOSAL_SENT', 'NEGOTIATION', 'WON', 'LOST', 'ON_HOLD'];
  const CLIENT_STATUSES = ['ACTIVE', 'ONBOARDING', 'PROJECT_ONGOING', 'COMPLETED', 'INACTIVE', 'ON_HOLD'];
  const INVOICE_STATUSES = ['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED'];
  const DOC_STATUSES = ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'SENT', 'ACCEPTED', 'DECLINED', 'EXPIRED'];
  const PROJECT_STATUSES = ['PLANNING', 'IN_PROGRESS', 'TESTING', 'ON_HOLD', 'COMPLETED', 'CANCELLED'];
  const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED', 'CANCELLED'];
  const FOLLOWUP_STATUSES = ['PENDING', 'COMPLETED', 'OVERDUE', 'CANCELLED', 'RESCHEDULED'];

  // Lead Where
  const leadWhere: any = {};
  if (dateRange) leadWhere.createdAt = dateRange;
  if (industry && industry !== 'ALL') leadWhere.industryName = industry;
  if (status && status !== 'ALL' && LEAD_STATUSES.includes(status)) leadWhere.status = status;

  // Client Where
  const clientWhere: any = {};
  if (dateRange) clientWhere.createdAt = dateRange;
  if (status && status !== 'ALL' && CLIENT_STATUSES.includes(status)) clientWhere.status = status;

  // Invoice Where
  const invoiceWhere: any = {};
  if (dateRange) invoiceWhere.invoiceDate = dateRange;
  if (status && status !== 'ALL' && INVOICE_STATUSES.includes(status)) invoiceWhere.status = status;

  // Quotation Where
  const quotationWhere: any = {};
  if (dateRange) quotationWhere.createdAt = dateRange;
  if (status && status !== 'ALL' && DOC_STATUSES.includes(status)) quotationWhere.status = status;

  // Proposal Where
  const proposalWhere: any = {};
  if (dateRange) proposalWhere.createdAt = dateRange;
  if (status && status !== 'ALL' && DOC_STATUSES.includes(status)) proposalWhere.status = status;

  // Project Where
  const projectWhere: any = {};
  if (dateRange) projectWhere.createdAt = dateRange;
  if (status && status !== 'ALL' && PROJECT_STATUSES.includes(status)) projectWhere.status = status;

  // Task Where
  const taskWhere: any = {};
  if (dateRange) taskWhere.createdAt = dateRange;
  if (status && status !== 'ALL' && TASK_STATUSES.includes(status)) taskWhere.status = status;

  // FollowUp Where
  const followUpWhere: any = {};
  if (dateRange) followUpWhere.scheduledAt = dateRange;
  if (status && status !== 'ALL' && FOLLOWUP_STATUSES.includes(status)) followUpWhere.status = status;

  // Payment Where
  const paymentWhere: any = {};
  if (dateRange) paymentWhere.paymentDate = dateRange;

  return {
    startDate,
    endDate,
    module,
    status,
    industry,
    leadWhere,
    clientWhere,
    invoiceWhere,
    quotationWhere,
    proposalWhere,
    projectWhere,
    taskWhere,
    followUpWhere,
    paymentWhere,
  };
}

export class ReportController {
  /**
   * Get real-time entity counts and KPI metrics for Master Export with Date & Filters
   */
  static async getMasterExportStats(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const filters = parseFilters(req.query);

      const [
        totalLeads,
        wonLeads,
        totalClients,
        totalInvoices,
        totalQuotations,
        totalProposals,
        totalProjects,
        totalTasks,
        totalPayments,
      ] = await Promise.all([
        prisma.lead.count({ where: filters.leadWhere }),
        prisma.lead.count({ where: { ...filters.leadWhere, status: 'WON' } }),
        prisma.client.count({ where: filters.clientWhere }),
        prisma.invoice.count({ where: filters.invoiceWhere }),
        prisma.quotation.count({ where: filters.quotationWhere }),
        prisma.proposal.count({ where: filters.proposalWhere }),
        prisma.project.count({ where: filters.projectWhere }),
        prisma.task.count({ where: filters.taskWhere }),
        prisma.payment.count({ where: filters.paymentWhere }),
      ]);

      const invoices = await prisma.invoice.findMany({
        where: filters.invoiceWhere,
        select: { totalAmount: true, paidAmount: true, balanceAmount: true, status: true },
      });

      const totalBilled = invoices.reduce((sum, inv) => sum + Number(inv.totalAmount || 0), 0);
      const totalRevenue = invoices.reduce((sum, inv) => sum + Number(inv.paidAmount || 0), 0);
      const outstandingPayments = invoices.reduce((sum, inv) => sum + Number(inv.balanceAmount || 0), 0);
      const conversionRate = totalLeads > 0 ? `${((wonLeads / totalLeads) * 100).toFixed(1)}%` : '0%';

      res.json({
        success: true,
        data: {
          filters: {
            startDate: filters.startDate,
            endDate: filters.endDate,
            module: filters.module,
            status: filters.status,
            industry: filters.industry,
          },
          metrics: {
            totalLeads,
            wonLeads,
            conversionRate,
            totalBilled,
            totalRevenue,
            outstandingPayments,
            activeClients: totalClients,
            ongoingProjects: totalProjects,
            totalQuotations,
            totalProposals,
            totalTasks,
            totalPayments,
          },
          summary: {
            totalRecords:
              totalLeads +
              totalClients +
              totalInvoices +
              totalQuotations +
              totalProposals +
              totalProjects +
              totalTasks +
              totalPayments,
            leads: totalLeads,
            clients: totalClients,
            invoices: totalInvoices,
            quotations: totalQuotations,
            proposals: totalProposals,
            projects: totalProjects,
            tasks: totalTasks,
            payments: totalPayments,
          },
        },
      });
    } catch (error: any) {
      console.error('Error fetching export stats:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve master export statistics' });
    }
  }

  /**
   * Export Master Multi-Tab Excel Workbook (.xlsx) with Date & Filter Support
   */
  static async exportMasterExcel(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const filters = parseFilters(req.query);

      const [leads, clients, invoices, quotations, proposals, projects, tasks, followUps, payments] =
        await Promise.all([
          prisma.lead.findMany({
            where: filters.leadWhere,
            include: { assignedTo: { select: { name: true, email: true } } },
            orderBy: { createdAt: 'desc' },
          }),
          prisma.client.findMany({
            where: filters.clientWhere,
            include: { assignedTo: { select: { name: true, email: true } } },
            orderBy: { createdAt: 'desc' },
          }),
          prisma.invoice.findMany({
            where: filters.invoiceWhere,
            include: { client: true, items: true },
            orderBy: { invoiceDate: 'desc' },
          }),
          prisma.quotation.findMany({
            where: filters.quotationWhere,
            include: { lead: true, client: true, items: true },
            orderBy: { createdAt: 'desc' },
          }),
          prisma.proposal.findMany({
            where: filters.proposalWhere,
            include: { lead: true, client: true },
            orderBy: { createdAt: 'desc' },
          }),
          prisma.project.findMany({
            where: filters.projectWhere,
            include: { client: true, milestones: true },
            orderBy: { createdAt: 'desc' },
          }),
          prisma.task.findMany({
            where: filters.taskWhere,
            include: { assignedTo: { select: { name: true, email: true } } },
            orderBy: { createdAt: 'desc' },
          }),
          prisma.followUp.findMany({
            where: filters.followUpWhere,
            include: {
              lead: { select: { companyName: true, contactPerson: true } },
              client: { select: { companyName: true, contactPerson: true } },
              assignedTo: { select: { name: true } },
            },
            orderBy: { scheduledAt: 'desc' },
          }),
          prisma.payment.findMany({
            where: filters.paymentWhere,
            include: {
              invoice: {
                select: {
                  invoiceId: true,
                  client: { select: { companyName: true } },
                },
              },
            },
            orderBy: { paymentDate: 'desc' },
          }),
        ]);

      const wonLeads = leads.filter((l) => l.status === 'WON').length;
      const totalBilled = invoices.reduce((sum, inv) => sum + Number(inv.totalAmount || 0), 0);
      const totalRevenue = invoices.reduce((sum, inv) => sum + Number(inv.paidAmount || 0), 0);
      const outstandingPayments = invoices.reduce((sum, inv) => sum + Number(inv.balanceAmount || 0), 0);
      const totalRecords =
        leads.length +
        clients.length +
        invoices.length +
        quotations.length +
        proposals.length +
        projects.length +
        tasks.length +
        followUps.length +
        payments.length;

      const wb = xlsx.utils.book_new();

      // Sheet 1: Executive KPI Summary
      const summaryRows = [
        { Metric: 'Organization', Value: 'CodesSeven Technologies Pvt Ltd', Category: 'Enterprise' },
        { Metric: 'Report Type', Value: 'Master CRM Operations & Financial Export', Category: 'Audit' },
        { Metric: 'Export Timestamp', Value: new Date().toISOString(), Category: 'System' },
        { Metric: 'Filter Date Range', Value: filters.startDate ? `${filters.startDate} to ${filters.endDate || 'Now'}` : 'All Time History', Category: 'Filter' },
        { Metric: 'Filter Module Scope', Value: filters.module.toUpperCase(), Category: 'Filter' },
        { Metric: 'Filter Industry', Value: filters.industry || 'All Industries', Category: 'Filter' },
        { Metric: 'Filter Status', Value: filters.status || 'All Statuses', Category: 'Filter' },
        { Metric: 'Total Matching Records Exported', Value: totalRecords, Category: 'Filter' },
        { Metric: 'Export Generated By', Value: req.user?.email || 'Admin', Category: 'System' },
        { Metric: 'Filtered Leads Found', Value: leads.length, Category: 'Pipeline' },
        { Metric: 'Won Leads (Converted)', Value: wonLeads, Category: 'Pipeline' },
        { Metric: 'Lead Conversion Rate', Value: `${((wonLeads / (leads.length || 1)) * 100).toFixed(1)}%`, Category: 'Pipeline' },
        { Metric: 'Filtered Active Clients', Value: clients.length, Category: 'Clients' },
        { Metric: 'Filtered Total Billed (₹)', Value: totalBilled, Category: 'Finance' },
        { Metric: 'Filtered Bank Collections (₹)', Value: totalRevenue, Category: 'Finance' },
        { Metric: 'Filtered Outstanding Balance (₹)', Value: outstandingPayments, Category: 'Finance' },
        { Metric: 'Filtered Invoices', Value: invoices.length, Category: 'Finance' },
        { Metric: 'Filtered Quotations', Value: quotations.length, Category: 'Commercial' },
        { Metric: 'Filtered Proposals', Value: proposals.length, Category: 'Commercial' },
        { Metric: 'Filtered Projects', Value: projects.length, Category: 'Deliveries' },
        { Metric: 'Filtered Operational Tasks', Value: tasks.length, Category: 'Operations' },
        { Metric: 'Filtered Client Follow-ups', Value: followUps.length, Category: 'Operations' },
        { Metric: 'Filtered Recorded Payments', Value: payments.length, Category: 'Finance' },
      ];
      const wsSummary = xlsx.utils.json_to_sheet(summaryRows);
      xlsx.utils.book_append_sheet(wb, wsSummary, 'Executive Summary');

      // Sheet 2: Leads
      if (filters.module === 'all' || filters.module === 'leads') {
        const leadRows = leads.map((l) => ({
          'Lead ID': l.leadId,
          'Company Name': l.companyName,
          'Contact Person': l.contactPerson,
          'Phone': l.phone,
          'Email': l.email,
          'City': l.city,
          'State': l.state,
          'Industry': l.industryName,
          'Service Requirement': l.serviceRequirement,
          'Source': l.leadSource,
          'Estimated Budget (₹)': Number(l.budget || 0),
          'Priority': l.priority,
          'Status': l.status,
          'Assigned To': l.assignedTo?.name || 'Unassigned',
          'Date Added': l.createdAt ? new Date(l.createdAt).toLocaleDateString('en-IN') : '',
          'Next Follow-Up': l.nextFollowUpDate ? new Date(l.nextFollowUpDate).toLocaleDateString('en-IN') : '',
          'Notes': l.notes || '',
        }));
        const wsLeads = xlsx.utils.json_to_sheet(leadRows.length > 0 ? leadRows : [{ 'Notice': 'No leads match the specified date/filter criteria' }]);
        xlsx.utils.book_append_sheet(wb, wsLeads, 'Master Leads');
      }

      // Sheet 3: Clients
      if (filters.module === 'all' || filters.module === 'clients') {
        const clientRows = clients.map((c) => ({
          'Client ID': c.clientId,
          'Company Name': c.companyName,
          'Contact Person': c.contactPerson,
          'Phone': c.phone,
          'Email': c.email,
          'City': c.city,
          'State': c.state,
          'Billing Address': c.billingAddress,
          'GSTIN': c.gstin || 'Unregistered',
          'PAN': c.panNumber || '',
          'Status': c.status,
          'Account Manager': c.assignedTo?.name || 'Unassigned',
          'Date Onboarded': c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-IN') : '',
        }));
        const wsClients = xlsx.utils.json_to_sheet(clientRows.length > 0 ? clientRows : [{ 'Notice': 'No clients match the specified date/filter criteria' }]);
        xlsx.utils.book_append_sheet(wb, wsClients, 'Master Clients');
      }

      // Sheet 4: Invoices
      if (filters.module === 'all' || filters.module === 'invoices') {
        const invoiceRows = invoices.map((inv) => ({
          'Invoice ID': inv.invoiceId,
          'Client Company': inv.client?.companyName || 'N/A',
          'Client GSTIN': inv.client?.gstin || 'Unregistered',
          'Invoice Date': inv.invoiceDate ? new Date(inv.invoiceDate).toLocaleDateString('en-IN') : '',
          'Due Date': inv.dueDate ? new Date(inv.dueDate).toLocaleDateString('en-IN') : '',
          'Subtotal (₹)': Number(inv.subtotal || 0),
          'CGST (₹)': Number(inv.cgst || 0),
          'SGST (₹)': Number(inv.sgst || 0),
          'IGST (₹)': Number(inv.igst || 0),
          'Total Amount (₹)': Number(inv.totalAmount || 0),
          'Paid Amount (₹)': Number(inv.paidAmount || 0),
          'Balance Due (₹)': Number(inv.balanceAmount || 0),
          'Payment Status': inv.status,
          'Line Items Count': inv.items?.length || 0,
          'Notes': inv.notes || '',
        }));
        const wsInvoices = xlsx.utils.json_to_sheet(invoiceRows.length > 0 ? invoiceRows : [{ 'Notice': 'No invoices match the specified date/filter criteria' }]);
        xlsx.utils.book_append_sheet(wb, wsInvoices, 'Master Invoices');
      }

      // Sheet 5: Quotations
      if (filters.module === 'all' || filters.module === 'quotations') {
        const quotationRows = quotations.map((q) => ({
          'Quote ID': q.quotationId,
          'Title / Subject': q.title,
          'Client / Lead': q.client?.companyName || q.lead?.companyName || 'N/A',
          'Subtotal (₹)': Number(q.subtotal || 0),
          'Discount (₹)': Number(q.discountAmount || 0),
          'CGST (₹)': Number(q.cgstAmount || 0),
          'SGST (₹)': Number(q.sgstAmount || 0),
          'IGST (₹)': Number(q.igstAmount || 0),
          'Grand Total (₹)': Number(q.totalAmount || 0),
          'Status': q.status,
          'Valid Until': q.validUntil ? new Date(q.validUntil).toLocaleDateString('en-IN') : '',
          'Date Created': q.createdAt ? new Date(q.createdAt).toLocaleDateString('en-IN') : '',
        }));
        const wsQuotes = xlsx.utils.json_to_sheet(quotationRows.length > 0 ? quotationRows : [{ 'Notice': 'No quotations match the specified date/filter criteria' }]);
        xlsx.utils.book_append_sheet(wb, wsQuotes, 'Master Quotations');
      }

      // Sheet 6: Proposals
      if (filters.module === 'all' || filters.module === 'proposals') {
        const proposalRows = proposals.map((p) => ({
          'Proposal ID': p.proposalId,
          'Title': p.title,
          'Client / Lead': p.client?.companyName || p.lead?.companyName || 'N/A',
          'Proposed Total (₹)': Number(p.totalAmount || 0),
          'Status': p.status,
          'Valid Until': p.validUntil ? new Date(p.validUntil).toLocaleDateString('en-IN') : '',
          'Scope Summary': p.scopeOfWork ? p.scopeOfWork.slice(0, 150) : '',
          'Date Created': p.createdAt ? new Date(p.createdAt).toLocaleDateString('en-IN') : '',
        }));
        const wsProposals = xlsx.utils.json_to_sheet(proposalRows.length > 0 ? proposalRows : [{ 'Notice': 'No proposals match the specified date/filter criteria' }]);
        xlsx.utils.book_append_sheet(wb, wsProposals, 'Master Proposals');
      }

      // Sheet 7: Projects
      if (filters.module === 'all' || filters.module === 'projects') {
        const projectRows = projects.map((p) => ({
          'Project ID': p.projectId,
          'Project Title': p.title,
          'Client Company': p.client?.companyName || 'N/A',
          'Budget (₹)': Number(p.budget || 0),
          'Progress (%)': `${p.progressPercent || 0}%`,
          'Status': p.status,
          'Milestones Count': p.milestones?.length || 0,
          'Start Date': p.startDate ? new Date(p.startDate).toLocaleDateString('en-IN') : '',
          'Target End Date': p.targetEndDate ? new Date(p.targetEndDate).toLocaleDateString('en-IN') : '',
          'Description': p.description || '',
        }));
        const wsProjects = xlsx.utils.json_to_sheet(projectRows.length > 0 ? projectRows : [{ 'Notice': 'No projects match the specified date/filter criteria' }]);
        xlsx.utils.book_append_sheet(wb, wsProjects, 'Master Projects');
      }

      // Sheet 8: Tasks & Followups
      if (filters.module === 'all') {
        const taskRows = [
          ...tasks.map((t) => ({
            'ID': t.taskId || t.id,
            'Type': 'OPERATIONAL_TASK',
            'Title / Subject': t.title,
            'Priority': t.priority,
            'Status': t.status,
            'Due / Scheduled Date': t.dueDate ? new Date(t.dueDate).toLocaleDateString('en-IN') : '',
            'Assigned To': t.assignedTo?.name || 'Unassigned',
            'Details': t.description || '',
          })),
          ...followUps.map((f) => ({
            'ID': f.followupId || f.id,
            'Type': `FOLLOWUP_${f.type}`,
            'Title / Subject': f.lead?.companyName || f.client?.companyName || 'Client Follow-up',
            'Priority': 'MEDIUM',
            'Status': f.status,
            'Due / Scheduled Date': f.scheduledAt ? new Date(f.scheduledAt).toLocaleDateString('en-IN') : '',
            'Assigned To': f.assignedTo?.name || 'Staff',
            'Details': f.remarks || f.outcome || '',
          })),
        ];
        const wsTasks = xlsx.utils.json_to_sheet(taskRows.length > 0 ? taskRows : [{ 'Notice': 'No tasks match criteria' }]);
        xlsx.utils.book_append_sheet(wb, wsTasks, 'Tasks & Operations');

        // Sheet 9: Payments
        const paymentRows = payments.map((pmt) => ({
          'Payment ID': pmt.paymentId,
          'Invoice ID': pmt.invoice?.invoiceId || 'N/A',
          'Client Company': pmt.invoice?.client?.companyName || 'N/A',
          'Amount Received (₹)': Number(pmt.amount || 0),
          'Payment Method': pmt.method,
          'UTR / Reference': pmt.referenceNumber || pmt.utrNumber || 'N/A',
          'Date Received': pmt.paymentDate ? new Date(pmt.paymentDate).toLocaleDateString('en-IN') : '',
          'Notes': pmt.notes || '',
        }));
        const wsPayments = xlsx.utils.json_to_sheet(paymentRows.length > 0 ? paymentRows : [{ 'Notice': 'No payments match criteria' }]);
        xlsx.utils.book_append_sheet(wb, wsPayments, 'Recorded Payments');
      }

      const excelBuffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
      const dateTag = filters.startDate ? `_${filters.startDate}_to_${filters.endDate || 'now'}` : '';

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=CodesSeven_Master_CRM${dateTag}_${Date.now()}.xlsx`);
      res.send(excelBuffer);
    } catch (error: any) {
      console.error('Master Excel Export Error:', error);
      res.status(500).json({ success: false, message: 'Failed to generate Master Excel Export' });
    }
  }

  /**
   * Export Master CSV (.csv) with Date & Filter Support
   */
  static async exportMasterCSV(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const filters = parseFilters(req.query);
      const entity = filters.module;
      const dateTag = filters.startDate ? `_${filters.startDate}_to_${filters.endDate || 'now'}` : '';

      if (entity === 'leads') {
        const leads = await prisma.lead.findMany({ where: filters.leadWhere, orderBy: { createdAt: 'desc' } });
        const leadRows = leads.map((l) => ({
          'Lead ID': l.leadId,
          'Company Name': l.companyName,
          'Contact Person': l.contactPerson,
          'Phone': l.phone,
          'Email': l.email,
          'City': l.city,
          'State': l.state,
          'Industry': l.industryName,
          'Requirement': l.serviceRequirement,
          'Source': l.leadSource,
          'Budget (INR)': l.budget,
          'Priority': l.priority,
          'Status': l.status,
          'Date Added': l.createdAt ? new Date(l.createdAt).toLocaleDateString('en-IN') : '',
          'Notes': l.notes || '',
        }));
        const ws = xlsx.utils.json_to_sheet(leadRows.length > 0 ? leadRows : [{ 'Notice': 'No records found' }]);
        const csv = '\uFEFF' + xlsx.utils.sheet_to_csv(ws);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename=CodesSeven_Leads${dateTag}_${Date.now()}.csv`);
        res.send(csv);
        return;
      }

      if (entity === 'clients') {
        const clients = await prisma.client.findMany({ where: filters.clientWhere, orderBy: { createdAt: 'desc' } });
        const clientRows = clients.map((c) => ({
          'Client ID': c.clientId,
          'Company Name': c.companyName,
          'Contact Person': c.contactPerson,
          'Phone': c.phone,
          'Email': c.email,
          'City': c.city,
          'State': c.state,
          'GSTIN': c.gstin || 'Unregistered',
          'PAN': c.panNumber || '',
          'Status': c.status,
          'Date Added': c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-IN') : '',
        }));
        const ws = xlsx.utils.json_to_sheet(clientRows.length > 0 ? clientRows : [{ 'Notice': 'No records found' }]);
        const csv = '\uFEFF' + xlsx.utils.sheet_to_csv(ws);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename=CodesSeven_Clients${dateTag}_${Date.now()}.csv`);
        res.send(csv);
        return;
      }

      if (entity === 'invoices') {
        const invoices = await prisma.invoice.findMany({
          where: filters.invoiceWhere,
          include: { client: true },
          orderBy: { invoiceDate: 'desc' },
        });
        const invoiceRows = invoices.map((inv) => ({
          'Invoice ID': inv.invoiceId,
          'Client Name': inv.client?.companyName || 'N/A',
          'Invoice Date': inv.invoiceDate ? new Date(inv.invoiceDate).toLocaleDateString('en-IN') : '',
          'Due Date': inv.dueDate ? new Date(inv.dueDate).toLocaleDateString('en-IN') : '',
          'Subtotal (INR)': inv.subtotal,
          'Total Amount (INR)': inv.totalAmount,
          'Paid Amount (INR)': inv.paidAmount,
          'Balance Due (INR)': inv.balanceAmount,
          'Status': inv.status,
        }));
        const ws = xlsx.utils.json_to_sheet(invoiceRows.length > 0 ? invoiceRows : [{ 'Notice': 'No records found' }]);
        const csv = '\uFEFF' + xlsx.utils.sheet_to_csv(ws);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename=CodesSeven_Invoices${dateTag}_${Date.now()}.csv`);
        res.send(csv);
        return;
      }

      // Default: Master Consolidated CSV (ALL FILTERED DATA)
      const [leads, clients, invoices, quotations, proposals, projects, tasks, payments] =
        await Promise.all([
          prisma.lead.findMany({ where: filters.leadWhere, include: { assignedTo: true }, orderBy: { createdAt: 'desc' } }),
          prisma.client.findMany({ where: filters.clientWhere, include: { assignedTo: true }, orderBy: { createdAt: 'desc' } }),
          prisma.invoice.findMany({ where: filters.invoiceWhere, include: { client: true }, orderBy: { invoiceDate: 'desc' } }),
          prisma.quotation.findMany({ where: filters.quotationWhere, include: { lead: true, client: true }, orderBy: { createdAt: 'desc' } }),
          prisma.proposal.findMany({ where: filters.proposalWhere, include: { lead: true, client: true }, orderBy: { createdAt: 'desc' } }),
          prisma.project.findMany({ where: filters.projectWhere, include: { client: true }, orderBy: { createdAt: 'desc' } }),
          prisma.task.findMany({ where: filters.taskWhere, include: { assignedTo: true }, orderBy: { createdAt: 'desc' } }),
          prisma.payment.findMany({
            where: filters.paymentWhere,
            include: { invoice: { include: { client: true } } },
            orderBy: { paymentDate: 'desc' },
          }),
        ]);

      const consolidatedRows: Array<Record<string, any>> = [];

      // Add Leads
      leads.forEach((l) => {
        consolidatedRows.push({
          'Module': 'LEAD',
          'Record ID': l.leadId,
          'Entity / Company / Title': l.companyName,
          'Contact Person': l.contactPerson || '',
          'Phone': l.phone || '',
          'Email': l.email || '',
          'Location': `${l.city || ''}, ${l.state || ''}`.replace(/^, |, $/g, ''),
          'Status': l.status,
          'Priority / Category': l.priority || 'MEDIUM',
          'Financial Value (INR)': Number(l.budget || 0),
          'Assigned / Owner': l.assignedTo?.name || 'Unassigned',
          'Record Date': l.createdAt ? new Date(l.createdAt).toLocaleDateString('en-IN') : '',
          'Details / Notes': `${l.industryName || ''} - ${l.serviceRequirement || ''}`.trim(),
        });
      });

      // Add Clients
      clients.forEach((c) => {
        consolidatedRows.push({
          'Module': 'CLIENT',
          'Record ID': c.clientId,
          'Entity / Company / Title': c.companyName,
          'Contact Person': c.contactPerson || '',
          'Phone': c.phone || '',
          'Email': c.email || '',
          'Location': `${c.city || ''}, ${c.state || ''}`.replace(/^, |, $/g, ''),
          'Status': c.status,
          'Priority / Category': 'ENTERPRISE_CLIENT',
          'Financial Value (INR)': '',
          'Assigned / Owner': c.assignedTo?.name || 'Unassigned',
          'Record Date': c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-IN') : '',
          'Details / Notes': `GSTIN: ${c.gstin || 'Unregistered'} | PAN: ${c.panNumber || 'N/A'}`,
        });
      });

      // Add Invoices
      invoices.forEach((inv) => {
        consolidatedRows.push({
          'Module': 'INVOICE',
          'Record ID': inv.invoiceId,
          'Entity / Company / Title': inv.client?.companyName || 'Corporate Client',
          'Contact Person': inv.client?.contactPerson || '',
          'Phone': inv.client?.phone || '',
          'Email': inv.client?.email || '',
          'Location': inv.client?.city || '',
          'Status': inv.status,
          'Priority / Category': 'FINANCIAL_BILLING',
          'Financial Value (INR)': Number(inv.totalAmount || 0),
          'Assigned / Owner': 'Accounts Dept',
          'Record Date': inv.invoiceDate ? new Date(inv.invoiceDate).toLocaleDateString('en-IN') : '',
          'Details / Notes': `Paid: ₹${inv.paidAmount} | Due: ₹${inv.balanceAmount}`,
        });
      });

      // Add Quotations
      quotations.forEach((q) => {
        consolidatedRows.push({
          'Module': 'QUOTATION',
          'Record ID': q.quotationId,
          'Entity / Company / Title': q.title,
          'Contact Person': q.client?.contactPerson || q.lead?.contactPerson || '',
          'Phone': q.client?.phone || q.lead?.phone || '',
          'Email': q.client?.email || q.lead?.email || '',
          'Location': '',
          'Status': q.status,
          'Priority / Category': 'COMMERCIAL_QUOTATION',
          'Financial Value (INR)': Number(q.totalAmount || 0),
          'Assigned / Owner': 'Sales Team',
          'Record Date': q.createdAt ? new Date(q.createdAt).toLocaleDateString('en-IN') : '',
          'Details / Notes': `Target: ${q.client?.companyName || q.lead?.companyName || 'N/A'}`,
        });
      });

      // Add Proposals
      proposals.forEach((p) => {
        consolidatedRows.push({
          'Module': 'PROPOSAL',
          'Record ID': p.proposalId,
          'Entity / Company / Title': p.title,
          'Contact Person': p.client?.contactPerson || p.lead?.contactPerson || '',
          'Phone': p.client?.phone || p.lead?.phone || '',
          'Email': p.client?.email || p.lead?.email || '',
          'Location': '',
          'Status': p.status,
          'Priority / Category': 'TECHNICAL_PROPOSAL',
          'Financial Value (INR)': Number(p.totalAmount || 0),
          'Assigned / Owner': 'Solutions Group',
          'Record Date': p.createdAt ? new Date(p.createdAt).toLocaleDateString('en-IN') : '',
          'Details / Notes': (p.scopeOfWork || '').slice(0, 100),
        });
      });

      // Add Projects
      projects.forEach((proj) => {
        consolidatedRows.push({
          'Module': 'PROJECT',
          'Record ID': proj.projectId,
          'Entity / Company / Title': proj.title,
          'Contact Person': proj.client?.contactPerson || '',
          'Phone': proj.client?.phone || '',
          'Email': proj.client?.email || '',
          'Location': proj.client?.city || '',
          'Status': proj.status,
          'Priority / Category': 'ENGINEERING_DELIVERY',
          'Financial Value (INR)': Number(proj.budget || 0),
          'Assigned / Owner': 'Engineering Team',
          'Record Date': proj.startDate ? new Date(proj.startDate).toLocaleDateString('en-IN') : '',
          'Details / Notes': `Client: ${proj.client?.companyName || 'N/A'} | Progress: ${proj.progressPercent || 0}%`,
        });
      });

      // Add Tasks
      tasks.forEach((t) => {
        consolidatedRows.push({
          'Module': 'TASK',
          'Record ID': t.taskId || t.id,
          'Entity / Company / Title': t.title,
          'Contact Person': '',
          'Phone': '',
          'Email': '',
          'Location': '',
          'Status': t.status,
          'Priority / Category': t.priority || 'MEDIUM',
          'Financial Value (INR)': '',
          'Assigned / Owner': t.assignedTo?.name || 'Unassigned',
          'Record Date': t.dueDate ? new Date(t.dueDate).toLocaleDateString('en-IN') : '',
          'Details / Notes': t.description || '',
        });
      });

      // Add Payments
      payments.forEach((pmt) => {
        consolidatedRows.push({
          'Module': 'PAYMENT',
          'Record ID': pmt.paymentId,
          'Entity / Company / Title': `Payment for ${pmt.invoice?.invoiceId || 'Invoice'}`,
          'Contact Person': pmt.invoice?.client?.contactPerson || '',
          'Phone': pmt.invoice?.client?.phone || '',
          'Email': pmt.invoice?.client?.email || '',
          'Location': '',
          'Status': 'SETTLED',
          'Priority / Category': pmt.method,
          'Financial Value (INR)': Number(pmt.amount || 0),
          'Assigned / Owner': 'Accounts Dept',
          'Record Date': pmt.paymentDate ? new Date(pmt.paymentDate).toLocaleDateString('en-IN') : '',
          'Details / Notes': `Ref/UTR: ${pmt.referenceNumber || pmt.utrNumber || 'N/A'} | Client: ${pmt.invoice?.client?.companyName || 'N/A'}`,
        });
      });

      const ws = xlsx.utils.json_to_sheet(consolidatedRows.length > 0 ? consolidatedRows : [{ 'Notice': 'No records found matching filter' }]);
      const csv = '\uFEFF' + xlsx.utils.sheet_to_csv(ws);

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename=CodesSeven_Master_CRM${dateTag}_${Date.now()}.csv`);
      res.send(csv);
    } catch (error: any) {
      console.error('Master CSV Export Error:', error);
      res.status(500).json({ success: false, message: 'Failed to generate Master CSV Export' });
    }
  }

  /**
   * Export Master PDF Executive Operations & Financial Report (.pdf) with Date & Filter Support
   */
  static async exportMasterPDF(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const filters = parseFilters(req.query);

      const [leads, clients, invoices, quotations, proposals, projects, tasks] = await Promise.all([
        prisma.lead.findMany({ where: filters.leadWhere, orderBy: { createdAt: 'desc' } }),
        prisma.client.findMany({ where: filters.clientWhere, orderBy: { createdAt: 'desc' } }),
        prisma.invoice.findMany({ where: filters.invoiceWhere, include: { client: true }, orderBy: { invoiceDate: 'desc' } }),
        prisma.quotation.findMany({ where: filters.quotationWhere, include: { lead: true, client: true }, orderBy: { createdAt: 'desc' } }),
        prisma.proposal.findMany({ where: filters.proposalWhere, include: { lead: true, client: true }, orderBy: { createdAt: 'desc' } }),
        prisma.project.findMany({ where: filters.projectWhere, include: { client: true }, orderBy: { createdAt: 'desc' } }),
        prisma.task.findMany({ where: filters.taskWhere, orderBy: { createdAt: 'desc' } }),
      ]);

      const wonLeads = leads.filter((l) => l.status === 'WON').length;
      const totalBilled = invoices.reduce((sum, inv) => sum + Number(inv.totalAmount || 0), 0);
      const totalRevenue = invoices.reduce((sum, inv) => sum + Number(inv.paidAmount || 0), 0);
      const outstandingPayments = invoices.reduce((sum, inv) => sum + Number(inv.balanceAmount || 0), 0);
      const conversionRate = leads.length > 0 ? `${((wonLeads / leads.length) * 100).toFixed(1)}%` : '0%';

      const reportData = {
        generatedAt: new Date().toISOString(),
        generatedBy: req.user?.email || 'Administrator',
        filters: {
          startDate: filters.startDate,
          endDate: filters.endDate,
          module: filters.module,
          status: filters.status,
          industry: filters.industry,
        },
        metrics: {
          totalLeads: leads.length,
          wonLeads,
          conversionRate,
          totalBilled,
          totalRevenue,
          outstandingPayments,
          activeClients: clients.length,
          ongoingProjects: projects.length,
          totalQuotations: quotations.length,
          totalProposals: proposals.length,
          totalTasks: tasks.length,
          totalRecords: leads.length + clients.length + invoices.length + quotations.length + proposals.length + projects.length + tasks.length,
        },
        leads,
        clients,
        invoices,
        quotations,
        proposals,
        projects,
      };

      const brand = await SettingsService.getBrandInfo();
      const filename = await PDFService.generateMasterExecutiveReportPDF(reportData, brand);
      const storageDir = path.resolve(__dirname, '../../storage');
      const filePath = path.join(storageDir, filename);

      if (!fs.existsSync(filePath)) {
        res.status(500).json({ success: false, message: 'PDF report generation file not found' });
        return;
      }

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
      const fileStream = fs.createReadStream(filePath);
      fileStream.pipe(res);
    } catch (error: any) {
      console.error('Master PDF Export Error:', error);
      res.status(500).json({ success: false, message: 'Failed to generate Master PDF report' });
    }
  }
}
