import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import { Invoice, Client, InvoiceAnalyticsData } from '../types';
import { useAuth } from '../context/AuthContext';
import { downloadAuthenticatedPdf } from '../utils/exportUtils';
import { Toast } from '../components/leads/LeadModals';
import {
  CreateEditInvoiceModal,
  ViewInvoiceModal,
  RecordPaymentModal,
  CreditDebitNoteModal,
  SendReminderModal,
  GSTReportModal,
  RecurringInvoicesModal,
  BankReconciliationModal,
} from '../components/invoices/InvoiceModals';
import {
  Receipt,
  Plus,
  Trash2,
  FileDown,
  Send,
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Search,
  FileText,
  TrendingUp,
  RefreshCw,
  MoreVertical,
  Eye,
  Edit,
  Repeat,
  Landmark,
  ShieldCheck,
  Loader2,
} from 'lucide-react';

export const InvoicesPage: React.FC = () => {
  const { user, isAdmin, isAccounts } = useAuth();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [analytics, setAnalytics] = useState<InvoiceAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [supplyFilter, setSupplyFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('ALL');

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editInvoice, setEditInvoice] = useState<Invoice | null>(null);
  const [viewInvoice, setViewInvoice] = useState<Invoice | null>(null);
  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null);
  const [adjInvoice, setAdjInvoice] = useState<Invoice | null>(null);
  const [reminderInvoice, setReminderInvoice] = useState<Invoice | null>(null);

  // Secondary Tools Modals & Download Feedback
  const [isGSTModalOpen, setIsGSTModalOpen] = useState(false);
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [isReconModalOpen, setIsReconModalOpen] = useState(false);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Dropdown Action Menu (anchored safely via viewport coordinates to avoid overflow clipping)
  const [activeMenu, setActiveMenu] = useState<{
    id: string;
    top: number;
    right: number;
    openUp: boolean;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-invoice-menu-trigger]')) return;
      if (menuRef.current && !menuRef.current.contains(target)) {
        setActiveMenu(null);
      }
    };
    const handleScrollOrResize = () => setActiveMenu(null);
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, []);

  const toggleActionMenu = (invId: string, e: React.MouseEvent<HTMLButtonElement>) => {
    if (activeMenu?.id === invId) {
      setActiveMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const openUp = window.innerHeight - rect.bottom < 230;
    setActiveMenu({
      id: invId,
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      right: Math.max(12, window.innerWidth - rect.right),
      openUp,
    });
  };

  const formatCurrencyINR = (amount: number | string | null | undefined): string => {
    const numeric = Number(amount || 0);
    return `₹${numeric.toLocaleString('en-IN')}`;
  };

  const getStatusBadgeClass = (status: string): string => {
    switch (status) {
      case 'PAID':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'PARTIALLY_PAID':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'OVERDUE':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'ISSUED':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'SENT':
        return 'bg-sky-50 text-sky-700 border-sky-200';
      case 'CANCELLED':
        return 'bg-slate-100 text-slate-500 border-slate-200';
      case 'DRAFT':
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200';
    }
  };

  const formatStatusLabel = (status: string): string => status.replace(/_/g, ' ');

  const fetchInvoices = async () => {
    setLoading(true);
    try {
      const [invRes, analyticsRes] = await Promise.all([
        api.get('/finance/invoices'),
        api.get('/finance/invoices/analytics').catch(() => ({ data: { data: null } })),
      ]);
      setInvoices(invRes.data.data || []);
      if (analyticsRes.data?.data) {
        setAnalytics(analyticsRes.data.data);
      }
    } catch (err) {
      console.error('Error fetching invoices:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoices();
    api.get('/clients?limit=100').then((res) => setClients(res.data.data)).catch(() => {});
  }, []);

  const handleGeneratePDF = async (inv: Invoice) => {
    if (downloadingPdfId) return;
    setDownloadingPdfId(inv.id);
    try {
      const savedName = await downloadAuthenticatedPdf(
        `/finance/invoices/${inv.id}/generate-pdf`,
        `${inv.invoiceId}.pdf`,
        'post'
      );
      setToast({ message: `Downloaded ${savedName} successfully`, type: 'success' });
      fetchInvoices();
    } catch (err: any) {
      setToast({
        message: err?.message || 'Failed to generate or download invoice PDF',
        type: 'error',
      });
    } finally {
      setDownloadingPdfId(null);
    }
  };

  const handleDelete = async (invId: string, invoiceNum: string) => {
    if (!window.confirm(`Are you sure you want to permanently delete Tax Invoice ${invoiceNum}? This action cannot be undone.`)) {
      return;
    }
    try {
      await api.delete(`/finance/invoices/${invId}`);
      alert(`Invoice ${invoiceNum} deleted successfully.`);
      fetchInvoices();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to delete invoice');
    }
  };

  // Filtered Invoices
  const filteredInvoices = invoices.filter((inv) => {
    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchNum = inv.invoiceId?.toLowerCase().includes(q);
      const matchClient = inv.client?.companyName?.toLowerCase().includes(q);
      const matchContact = inv.client?.contactPerson?.toLowerCase().includes(q);
      const matchGstin = inv.client?.gstin?.toLowerCase().includes(q);
      if (!matchNum && !matchClient && !matchContact && !matchGstin) return false;
    }

    // Status filter
    if (statusFilter !== 'ALL') {
      if (inv.status !== statusFilter) return false;
    }

    // Supply filter
    if (supplyFilter === 'INTER_STATE' && !inv.isInterState) return false;
    if (supplyFilter === 'INTRA_STATE' && inv.isInterState) return false;

    // Date filter
    if (dateFilter === 'THIS_MONTH') {
      const invDate = new Date(inv.invoiceDate);
      const now = new Date();
      if (invDate.getMonth() !== now.getMonth() || invDate.getFullYear() !== now.getFullYear()) return false;
    } else if (dateFilter === 'OVERDUE') {
      if (inv.status !== 'OVERDUE' && !(inv.balanceAmount > 0 && new Date(inv.dueDate) < new Date())) return false;
    }

    return true;
  });

  // Calculate live stats if analytics API is unavailable
  const totalInvoicesCount = analytics?.totalInvoices ?? invoices.length;
  const totalValueSum = analytics?.totalValue ?? invoices.reduce((acc, i) => acc + Number(i.totalAmount || 0), 0);
  const paidValueSum = analytics?.paidAmount ?? invoices.reduce((acc, i) => acc + Number(i.paidAmount || 0), 0);
  const balanceValueSum = analytics?.balanceAmount ?? invoices.reduce((acc, i) => acc + Number(i.balanceAmount || 0), 0);
  const overdueValueSum = analytics?.overdueAmount ?? invoices
    .filter((i) => i.status === 'OVERDUE' || (i.balanceAmount > 0 && new Date(i.dueDate) < new Date()))
    .reduce((acc, i) => acc + Number(i.balanceAmount || 0), 0);
  const gstCollectedSum = analytics?.totalGSTCollected ?? Math.round(paidValueSum * 0.18 / 1.18);
  const collectionRate = totalValueSum > 0 ? Math.round((paidValueSum / totalValueSum) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* 1. Header with Title & Action Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Tax Invoice Management (GST)</span>
            <span className="text-xs bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full font-bold border border-brand-200">
              {invoices.length} Invoices
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Automated numbering (CS-INV-2026-XXXXXX), SAC 998313 calculation, and payment reconciliation
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Secondary Features Quick Buttons */}
          <button
            onClick={() => setIsGSTModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition"
            title="GSTR-1 & GSTR-3B Tax Summary"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-brand-600" />
            <span>GST Reports</span>
          </button>

          <button
            onClick={() => setIsRecurringModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition"
            title="Manage Recurring Retainers & Subscriptions"
          >
            <Repeat className="w-3.5 h-3.5 text-purple-600" />
            <span>Recurring</span>
          </button>

          <button
            onClick={() => setIsReconModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition"
            title="Match incoming bank UTRs with tax invoices"
          >
            <Landmark className="w-3.5 h-3.5 text-emerald-600" />
            <span>Reconciliation</span>
          </button>

          {(isAdmin || isAccounts) && (
            <button
              onClick={() => {
                setEditInvoice(null);
                setIsCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              <span>Issue Tax Invoice</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Dashboard Analytics Cards Banner */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Total Invoiced */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Total Invoiced</span>
            <Receipt className="w-3.5 h-3.5 text-brand-600" />
          </div>
          <p className="text-base font-extrabold text-slate-900 font-mono">
            ₹{totalValueSum.toLocaleString('en-IN')}
          </p>
          <p className="text-[10px] text-slate-500 font-medium mt-0.5">{totalInvoicesCount} invoices issued</p>
        </div>

        {/* Amount Received */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-emerald-500 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Received</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <p className="text-base font-extrabold text-emerald-600 font-mono">
            ₹{paidValueSum.toLocaleString('en-IN')}
          </p>
          <p className="text-[10px] text-emerald-600 font-bold mt-0.5">{collectionRate}% collection rate</p>
        </div>

        {/* Outstanding Balance */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-amber-500 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Outstanding</span>
            <Clock className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <p className="text-base font-extrabold text-amber-600 font-mono">
            ₹{balanceValueSum.toLocaleString('en-IN')}
          </p>
          <p className="text-[10px] text-slate-500 font-medium mt-0.5">Pending settlement</p>
        </div>

        {/* Overdue Amount */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-rose-500 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Overdue Dues</span>
            <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
          </div>
          <p className="text-base font-extrabold text-rose-600 font-mono">
            ₹{overdueValueSum.toLocaleString('en-IN')}
          </p>
          <p className="text-[10px] text-rose-600 font-semibold mt-0.5">Requires reminder alert</p>
        </div>

        {/* GST Output */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-purple-500 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">GST Collected</span>
            <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
          </div>
          <p className="text-base font-extrabold text-purple-700 font-mono">
            ₹{gstCollectedSum.toLocaleString('en-IN')}
          </p>
          <p className="text-[10px] text-slate-500 font-medium mt-0.5">CGST + SGST + IGST</p>
        </div>

        {/* Performance Metric */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-blue-500 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Collection %</span>
            <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
          </div>
          <p className="text-base font-extrabold text-blue-700 font-mono">
            {collectionRate}%
          </p>
          <p className="text-[10px] text-slate-500 font-medium mt-0.5">Realized recovery</p>
        </div>
      </div>

      {/* 3. Search & Advanced Filters Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by invoice #, client, contact, GSTIN..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:border-brand-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="p-1.5 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="PAID">Paid</option>
            <option value="PARTIALLY_PAID">Partially Paid</option>
            <option value="SENT">Sent / Issued</option>
            <option value="OVERDUE">Overdue</option>
            <option value="DRAFT">Draft</option>
          </select>

          {/* Supply Filter */}
          <select
            value={supplyFilter}
            onChange={(e) => setSupplyFilter(e.target.value)}
            className="p-1.5 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 font-medium"
          >
            <option value="ALL">All Supply (GST)</option>
            <option value="INTRA_STATE">Intra-State (CGST + SGST)</option>
            <option value="INTER_STATE">Inter-State (IGST)</option>
          </select>

          {/* Date Filter */}
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="p-1.5 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 font-medium"
          >
            <option value="ALL">All Dates</option>
            <option value="THIS_MONTH">This Month</option>
            <option value="OVERDUE">Overdue Only</option>
          </select>

          <button
            onClick={fetchInvoices}
            className="p-1.5 text-slate-500 hover:text-slate-800 border border-slate-200 rounded-xl hover:bg-slate-50"
            title="Refresh Invoices"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 4. Invoices Table (Desktop fits all 8 columns cleanly; Tablet controlled scroll; Mobile cards) */}
      <div className="w-full bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Desktop & Tablet Table */}
        <div className="hidden md:block w-full overflow-x-auto lg:overflow-x-visible">
          <table className="w-full min-w-[920px] lg:min-w-0 table-fixed text-left text-xs border-collapse box-border">
            <thead className="bg-slate-50/90 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-extrabold">
              <tr>
                <th className="py-3 px-2.5 lg:pl-4 lg:pr-2 w-[14%] align-middle whitespace-nowrap">Invoice #</th>
                <th className="py-3 px-2 w-[18%] align-middle whitespace-nowrap">Billed Client</th>
                <th className="py-3 px-2 w-[11%] align-middle whitespace-nowrap">Date & Due</th>
                <th className="py-3 px-2 w-[11%] text-right align-middle whitespace-nowrap">Total Amount</th>
                <th className="py-3 px-2 w-[9%] text-right align-middle whitespace-nowrap">Paid</th>
                <th className="py-3 px-2 w-[10%] text-right align-middle whitespace-nowrap">Balance Due</th>
                <th className="py-3 px-2 w-[10%] text-center align-middle whitespace-nowrap">Status</th>
                <th className="py-3 px-2.5 lg:pl-2 lg:pr-4 w-[17%] text-right align-middle whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Loading invoices...
                  </td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No tax invoices match your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const isDueOverdue =
                    inv.balanceAmount > 0 && new Date(inv.dueDate) < new Date();
                  const canRecordPay = (isAdmin || isAccounts) && inv.balanceAmount > 0;

                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/80 transition group">
                      {/* 1. Invoice # */}
                      <td className="py-3 px-2.5 lg:pl-4 lg:pr-2 align-middle">
                        <button
                          type="button"
                          onClick={() => setViewInvoice(inv)}
                          className="font-mono text-[11px] font-bold text-brand-700 hover:underline text-left block truncate max-w-full"
                          title={`${inv.invoiceId} — Click to view full invoice breakdown`}
                        >
                          {inv.invoiceId}
                        </button>
                        {inv.templateName && (
                          <p className="text-[9px] text-slate-400 font-sans uppercase font-medium mt-0.5 truncate">
                            {inv.templateName.replace(/_/g, ' ')}
                          </p>
                        )}
                      </td>

                      {/* 2. Billed Client */}
                      <td
                        className="py-3 px-2 align-middle overflow-hidden"
                        title={inv.client?.companyName || ''}
                      >
                        <p className="font-bold text-xs text-slate-900 truncate leading-snug">
                          {inv.client?.companyName || '—'}
                        </p>
                        <p className="text-[10px] text-slate-500 font-mono truncate mt-0.5">
                          {inv.client?.gstin
                            ? `GST: ${inv.client.gstin}`
                            : inv.client?.contactPerson || 'Unregistered'}
                        </p>
                      </td>

                      {/* 3. Date & Due */}
                      <td className="py-3 px-2 align-middle whitespace-nowrap text-[11px]">
                        <p className="text-slate-700 font-semibold leading-snug">
                          {new Date(inv.invoiceDate).toLocaleDateString()}
                        </p>
                        <p
                          className={`text-[10px] mt-0.5 ${
                            isDueOverdue ? 'text-rose-600 font-bold' : 'text-slate-400 font-medium'
                          }`}
                        >
                          Due: {new Date(inv.dueDate).toLocaleDateString()}
                        </p>
                      </td>

                      {/* 4. Total Amount */}
                      <td className="py-3 px-2 align-middle text-right whitespace-nowrap">
                        <p className="font-bold text-xs text-slate-900 font-mono tabular-nums leading-snug">
                          {formatCurrencyINR(inv.totalAmount)}
                        </p>
                        <p className="text-[9.5px] text-slate-400 font-medium mt-0.5">
                          {inv.isInterState ? '18% IGST' : 'CGST + SGST'}
                        </p>
                      </td>

                      {/* 5. Paid */}
                      <td className="py-3 px-2 align-middle text-right whitespace-nowrap">
                        <span className="font-semibold text-xs text-emerald-600 font-mono tabular-nums">
                          {formatCurrencyINR(inv.paidAmount)}
                        </span>
                      </td>

                      {/* 6. Balance Due */}
                      <td className="py-3 px-2 align-middle text-right whitespace-nowrap">
                        <span
                          className={`font-bold text-xs font-mono tabular-nums ${
                            inv.balanceAmount > 0 ? 'text-rose-600' : 'text-slate-400 font-semibold'
                          }`}
                        >
                          {formatCurrencyINR(inv.balanceAmount)}
                        </span>
                      </td>

                      {/* 7. Status */}
                      <td className="py-3 px-1.5 align-middle text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[9px] font-extrabold border tracking-tight ${getStatusBadgeClass(
                            inv.status
                          )}`}
                        >
                          {formatStatusLabel(inv.status)}
                        </span>
                      </td>

                      {/* 8. Actions */}
                      <td className="py-3 px-2.5 lg:pl-2 lg:pr-4 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            disabled={downloadingPdfId === inv.id}
                            onClick={() => handleGeneratePDF(inv)}
                            className="h-6 px-1.5 text-brand-700 bg-brand-50 hover:bg-brand-100 disabled:opacity-60 border border-brand-200 rounded-md text-[10px] font-bold inline-flex items-center justify-center gap-0.5 shrink-0 transition"
                            title="Generate & Download Official PDF"
                          >
                            {downloadingPdfId === inv.id ? (
                              <Loader2 className="w-3 h-3 text-brand-600 shrink-0 animate-spin" />
                            ) : (
                              <FileDown className="w-3 h-3 text-brand-600 shrink-0" />
                            )}
                            <span>{downloadingPdfId === inv.id ? '...' : 'PDF'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setViewInvoice(inv)}
                            className="h-6 px-1.5 text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md text-[10px] font-bold inline-flex items-center justify-center gap-0.5 shrink-0 transition"
                            title="View Full Invoice Breakdown"
                          >
                            <Eye className="w-3 h-3 text-slate-500 shrink-0" />
                            <span>View</span>
                          </button>

                          {canRecordPay && (
                            <button
                              type="button"
                              onClick={() => setPayInvoice(inv)}
                              className="h-6 px-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md text-[10px] font-bold inline-flex items-center justify-center gap-0.5 shrink-0 transition"
                              title="Record Verified Payment"
                            >
                              <CreditCard className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span>Pay</span>
                            </button>
                          )}

                          <button
                            type="button"
                            data-invoice-menu-trigger
                            onClick={(e) => toggleActionMenu(inv.id, e)}
                            className={`h-6 w-6 text-slate-500 hover:text-slate-800 border rounded-md inline-flex items-center justify-center shrink-0 transition ${
                              activeMenu?.id === inv.id
                                ? 'bg-slate-200 border-slate-300 text-slate-800'
                                : 'bg-white border-slate-200 hover:bg-slate-100'
                            }`}
                            title="More Actions"
                            aria-label="More Actions"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Responsive Card View */}
        <div className="md:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400">Loading invoices...</div>
          ) : filteredInvoices.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No tax invoices match your filter criteria.
            </div>
          ) : (
            filteredInvoices.map((inv) => {
              const isDueOverdue = inv.balanceAmount > 0 && new Date(inv.dueDate) < new Date();
              const canRecordPay = (isAdmin || isAccounts) && inv.balanceAmount > 0;

              return (
                <div key={inv.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setViewInvoice(inv)}
                        className="font-mono text-xs font-bold text-brand-700 hover:underline block"
                      >
                        {inv.invoiceId}
                      </button>
                      <p className="text-sm font-bold text-slate-900 truncate mt-0.5">
                        {inv.client?.companyName || '—'}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono truncate">
                        {inv.client?.gstin
                          ? `GST: ${inv.client.gstin}`
                          : inv.client?.contactPerson || 'Unregistered'}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${getStatusBadgeClass(
                        inv.status
                      )}`}
                    >
                      {formatStatusLabel(inv.status)}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 p-2.5 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 font-semibold block">Total</span>
                      <span className="font-bold text-slate-900 font-mono tabular-nums">
                        {formatCurrencyINR(inv.totalAmount)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 font-semibold block">Paid</span>
                      <span className="font-semibold text-emerald-600 font-mono tabular-nums">
                        {formatCurrencyINR(inv.paidAmount)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 font-semibold block">Balance</span>
                      <span
                        className={`font-bold font-mono tabular-nums ${
                          inv.balanceAmount > 0 ? 'text-rose-600' : 'text-slate-400'
                        }`}
                      >
                        {formatCurrencyINR(inv.balanceAmount)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div>
                      <span className="text-slate-500">
                        {new Date(inv.invoiceDate).toLocaleDateString()}
                      </span>
                      <span className="mx-1.5 text-slate-300">•</span>
                      <span className={isDueOverdue ? 'text-rose-600 font-bold' : 'text-slate-500'}>
                        Due: {new Date(inv.dueDate).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={downloadingPdfId === inv.id}
                        onClick={() => handleGeneratePDF(inv)}
                        className="h-7 px-2.5 text-brand-700 bg-brand-50 border border-brand-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-60"
                      >
                        {downloadingPdfId === inv.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FileDown className="w-3.5 h-3.5" />
                        )}
                        <span>{downloadingPdfId === inv.id ? '...' : 'PDF'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewInvoice(inv)}
                        className="h-7 px-2.5 text-slate-700 bg-white border border-slate-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                      {canRecordPay && (
                        <button
                          type="button"
                          onClick={() => setPayInvoice(inv)}
                          className="h-7 px-2.5 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Pay</span>
                        </button>
                      )}
                      <button
                        type="button"
                        data-invoice-menu-trigger
                        onClick={(e) => toggleActionMenu(inv.id, e)}
                        className="h-7 w-7 text-slate-500 bg-white border border-slate-200 rounded-lg inline-flex items-center justify-center"
                        aria-label="More Actions"
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Fixed-position More Actions Menu (Prevents container clipping on any row or viewport) */}
      {activeMenu &&
        (() => {
          const menuInv = filteredInvoices.find((i) => i.id === activeMenu.id);
          if (!menuInv) return null;
          return (
            <div
              ref={menuRef}
              style={{
                top: activeMenu.openUp ? undefined : activeMenu.top,
                bottom: activeMenu.openUp ? window.innerHeight - activeMenu.top : undefined,
                right: activeMenu.right,
              }}
              className="fixed w-52 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 text-left animate-fadeIn"
            >
              <button
                type="button"
                onClick={() => {
                  setActiveMenu(null);
                  setViewInvoice(menuInv);
                }}
                className="w-full px-3.5 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2 text-xs font-semibold"
              >
                <Eye className="w-3.5 h-3.5 text-slate-400" />
                <span>View Full Details</span>
              </button>

              {(isAdmin || isAccounts) && menuInv.balanceAmount === menuInv.totalAmount && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveMenu(null);
                    setEditInvoice(menuInv);
                    setIsCreateOpen(true);
                  }}
                  className="w-full px-3.5 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2 text-xs font-semibold"
                >
                  <Edit className="w-3.5 h-3.5 text-blue-500" />
                  <span>Edit Invoice</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setActiveMenu(null);
                  setAdjInvoice(menuInv);
                }}
                className="w-full px-3.5 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2 text-xs font-semibold"
              >
                <FileText className="w-3.5 h-3.5 text-purple-500" />
                <span>Issue Credit / Debit Note</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveMenu(null);
                  setReminderInvoice(menuInv);
                }}
                className="w-full px-3.5 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2 text-xs font-semibold"
              >
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                <span>Send Payment Reminder</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveMenu(null);
                  setReminderInvoice(menuInv);
                }}
                className="w-full px-3.5 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2 text-xs font-semibold"
              >
                <Send className="w-3.5 h-3.5 text-brand-600" />
                <span>Transmit to Client</span>
              </button>

              {(isAdmin || isAccounts) && (
                <div className="border-t border-slate-100 my-1 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMenu(null);
                      handleDelete(menuInv.id, menuInv.invoiceId);
                    }}
                    className="w-full px-3.5 py-2 text-rose-600 hover:bg-rose-50 flex items-center gap-2 text-xs font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                    <span>Delete Invoice</span>
                  </button>
                </div>
              )}
            </div>
          );
        })()}

      {/* MODALS */}
      {/* 1. Create or Edit Invoice */}
      <CreateEditInvoiceModal
        isOpen={isCreateOpen}
        onClose={() => {
          setIsCreateOpen(false);
          setEditInvoice(null);
        }}
        onSuccess={fetchInvoices}
        clients={clients}
        editInvoice={editInvoice}
      />

      {/* 2. View Invoice Breakdown */}
      <ViewInvoiceModal
        invoice={viewInvoice}
        onClose={() => setViewInvoice(null)}
        onRefresh={fetchInvoices}
        onRecordPayment={(inv) => {
          setViewInvoice(null);
          setPayInvoice(inv);
        }}
        onCreditDebitNote={(inv) => {
          setViewInvoice(null);
          setAdjInvoice(inv);
        }}
        onSendReminder={(inv) => {
          setViewInvoice(null);
          setReminderInvoice(inv);
        }}
      />

      {/* 3. Record Payment */}
      <RecordPaymentModal
        invoice={payInvoice}
        onClose={() => setPayInvoice(null)}
        onSuccess={fetchInvoices}
      />

      {/* 4. Credit Note & Debit Note */}
      <CreditDebitNoteModal
        invoice={adjInvoice}
        onClose={() => setAdjInvoice(null)}
        onSuccess={fetchInvoices}
      />

      {/* 5. Send Reminder */}
      <SendReminderModal
        invoice={reminderInvoice}
        onClose={() => setReminderInvoice(null)}
        onSuccess={fetchInvoices}
      />

      {/* 6. GST Reports Modal */}
      <GSTReportModal
        isOpen={isGSTModalOpen}
        onClose={() => setIsGSTModalOpen(false)}
      />

      {/* 7. Recurring Invoices Modal */}
      <RecurringInvoicesModal
        isOpen={isRecurringModalOpen}
        onClose={() => setIsRecurringModalOpen(false)}
        clients={clients}
      />

      {/* 8. Bank Reconciliation Modal */}
      <BankReconciliationModal
        isOpen={isReconModalOpen}
        onClose={() => setIsReconModalOpen(false)}
        invoices={invoices}
        onSuccess={fetchInvoices}
      />

      {/* Toast Notification */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
};
