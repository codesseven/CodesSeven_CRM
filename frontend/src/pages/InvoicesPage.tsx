import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import { Invoice, Client, InvoiceAnalyticsData } from '../types';
import { useAuth } from '../context/AuthContext';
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
  Filter,
  FileText,
  TrendingUp,
  DollarSign,
  PieChart,
  RefreshCw,
  MoreVertical,
  Eye,
  Edit,
  Mail,
  Repeat,
  Landmark,
  ShieldCheck,
  ChevronDown,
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

  // Secondary Tools Modals
  const [isGSTModalOpen, setIsGSTModalOpen] = useState(false);
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [isReconModalOpen, setIsReconModalOpen] = useState(false);

  // Dropdown Action Menu
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setActiveMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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

  const handleGeneratePDF = async (invId: string) => {
    try {
      const res = await api.post(`/finance/invoices/${invId}/generate-pdf`);
      if (res.data.downloadUrl) {
        window.open(res.data.downloadUrl, '_blank');
      }
      fetchInvoices();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to generate PDF');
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

      {/* 4. Invoices Table with Calibrated Columns & No Overlap */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs table-fixed">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-extrabold">
              <tr>
                <th className="py-2.5 px-3 w-[13%] min-w-[110px]">Invoice #</th>
                <th className="py-2.5 px-3 w-[20%] min-w-[140px]">Billed Client</th>
                <th className="py-2.5 px-2 w-[11%] min-w-[85px]">Date & Due</th>
                <th className="py-2.5 px-2 w-[11%] min-w-[85px]">Total Amount</th>
                <th className="py-2.5 px-2 w-[10%] min-w-[80px]">Paid</th>
                <th className="py-2.5 px-2 w-[10%] min-w-[80px]">Balance Due</th>
                <th className="py-2.5 px-2 w-[9%] min-w-[75px] text-center">Status</th>
                <th className="py-2.5 px-3 w-[16%] min-w-[115px] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">Loading invoices...</td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No tax invoices match your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/80 transition group">
                    {/* Invoice ID */}
                    <td className="py-2.5 px-3 font-mono font-bold text-brand-700 whitespace-nowrap">
                      <button
                        onClick={() => setViewInvoice(inv)}
                        className="hover:underline text-left"
                        title="Click to view full invoice breakdown"
                      >
                        {inv.invoiceId}
                      </button>
                      {inv.templateName && (
                        <p className="text-[9px] text-slate-400 font-sans uppercase font-normal">
                          {inv.templateName.replace('_', ' ')}
                        </p>
                      )}
                    </td>

                    {/* Client Name & GSTIN */}
                    <td className="py-2.5 px-3 truncate" title={inv.client?.companyName}>
                      <p className="font-bold text-slate-900 truncate">{inv.client?.companyName}</p>
                      <p className="text-[10px] text-slate-400 truncate font-mono">
                        {inv.client?.gstin ? `GST: ${inv.client.gstin}` : inv.client?.contactPerson}
                      </p>
                    </td>

                    {/* Invoice Date & Due Date */}
                    <td className="py-2.5 px-2 whitespace-nowrap text-[11px]">
                      <p className="text-slate-700 font-medium">
                        {new Date(inv.invoiceDate).toLocaleDateString()}
                      </p>
                      <p className={`text-[10px] ${
                        inv.balanceAmount > 0 && new Date(inv.dueDate) < new Date()
                          ? 'text-rose-600 font-bold'
                          : 'text-slate-400'
                      }`}>
                        Due: {new Date(inv.dueDate).toLocaleDateString()}
                      </p>
                    </td>

                    {/* Total Amount */}
                    <td className="py-2.5 px-2 font-bold text-slate-900 whitespace-nowrap">
                      <p className="font-mono">₹{Number(inv.totalAmount).toLocaleString('en-IN')}</p>
                      <p className="text-[9px] text-slate-400 font-normal">
                        {inv.isInterState ? '18% IGST' : 'CGST+SGST'}
                      </p>
                    </td>

                    {/* Paid Amount */}
                    <td className="py-2.5 px-2 font-semibold text-emerald-600 whitespace-nowrap font-mono">
                      ₹{Number(inv.paidAmount).toLocaleString('en-IN')}
                    </td>

                    {/* Balance Due */}
                    <td className="py-2.5 px-2 font-bold whitespace-nowrap font-mono">
                      <span className={inv.balanceAmount > 0 ? 'text-rose-600' : 'text-slate-400'}>
                        ₹{Number(inv.balanceAmount).toLocaleString('en-IN')}
                      </span>
                    </td>

                    {/* Status Badge */}
                    <td className="py-2.5 px-2 text-center whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          inv.status === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : inv.status === 'PARTIALLY_PAID'
                            ? 'bg-amber-100 text-amber-800'
                            : inv.status === 'OVERDUE'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {inv.status}
                      </span>
                    </td>

                    {/* Actions: Primary Buttons + Clean Dropdown */}
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5 relative">
                        {/* 1. PDF Button */}
                        <button
                          onClick={() => handleGeneratePDF(inv.id)}
                          className="px-2 py-1 text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 rounded-lg text-xs font-bold flex items-center gap-1 shadow-2xs"
                          title="Generate & View Official PDF"
                        >
                          <FileDown className="w-3.5 h-3.5 text-brand-600" />
                          <span>PDF</span>
                        </button>

                        {/* 2. Quick Pay Button (if balance due) or View Details Button */}
                        {(isAdmin || isAccounts) && inv.balanceAmount > 0 ? (
                          <button
                            onClick={() => setPayInvoice(inv)}
                            className="px-2 py-1 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-xs font-bold flex items-center gap-1 shadow-2xs"
                            title="Record Verified Payment"
                          >
                            <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Pay</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => setViewInvoice(inv)}
                            className="p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold"
                            title="View Breakdown"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {/* 3. Sleek Dropdown Action Menu */}
                        <div className="relative">
                          <button
                            onClick={() => setActiveMenuId(activeMenuId === inv.id ? null : inv.id)}
                            className={`p-1 text-slate-500 hover:text-slate-800 border rounded-lg transition ${
                              activeMenuId === inv.id ? 'bg-slate-200 border-slate-300' : 'border-slate-200 hover:bg-slate-100'
                            }`}
                            title="More Actions"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>

                          {activeMenuId === inv.id && (
                            <div
                              ref={menuRef}
                              className="absolute right-0 top-full mt-1 w-48 bg-white rounded-xl shadow-xl border border-slate-200 py-1 z-30 text-left animate-fadeIn"
                            >
                              <button
                                onClick={() => {
                                  setActiveMenuId(null);
                                  setViewInvoice(inv);
                                }}
                                className="w-full px-3 py-1.5 text-slate-700 hover:bg-slate-50 flex items-center gap-2 text-xs font-semibold"
                              >
                                <Eye className="w-3.5 h-3.5 text-slate-400" />
                                <span>View Full Details</span>
                              </button>

                              {(isAdmin || isAccounts) && inv.balanceAmount === inv.totalAmount && (
                                <button
                                  onClick={() => {
                                    setActiveMenuId(null);
                                    setEditInvoice(inv);
                                    setIsCreateOpen(true);
                                  }}
                                  className="w-full px-3 py-1.5 text-slate-700 hover:bg-slate-50 flex items-center gap-2 text-xs font-semibold"
                                >
                                  <Edit className="w-3.5 h-3.5 text-blue-500" />
                                  <span>Edit Invoice</span>
                                </button>
                              )}

                              <button
                                onClick={() => {
                                  setActiveMenuId(null);
                                  setAdjInvoice(inv);
                                }}
                                className="w-full px-3 py-1.5 text-slate-700 hover:bg-slate-50 flex items-center gap-2 text-xs font-semibold"
                              >
                                <FileText className="w-3.5 h-3.5 text-purple-500" />
                                <span>Issue Credit / Debit Note</span>
                              </button>

                              <button
                                onClick={() => {
                                  setActiveMenuId(null);
                                  setReminderInvoice(inv);
                                }}
                                className="w-full px-3 py-1.5 text-slate-700 hover:bg-slate-50 flex items-center gap-2 text-xs font-semibold"
                              >
                                <Clock className="w-3.5 h-3.5 text-amber-500" />
                                <span>Send Payment Reminder</span>
                              </button>

                              <button
                                onClick={() => {
                                  setActiveMenuId(null);
                                  setReminderInvoice(inv);
                                }}
                                className="w-full px-3 py-1.5 text-slate-700 hover:bg-slate-50 flex items-center gap-2 text-xs font-semibold"
                              >
                                <Send className="w-3.5 h-3.5 text-brand-600" />
                                <span>Transmit to Client</span>
                              </button>

                              {(isAdmin || isAccounts) && (
                                <div className="border-t border-slate-100 my-1">
                                  <button
                                    onClick={() => {
                                      setActiveMenuId(null);
                                      handleDelete(inv.id, inv.invoiceId);
                                    }}
                                    className="w-full px-3 py-1.5 text-rose-600 hover:bg-rose-50 flex items-center gap-2 text-xs font-semibold"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                                    <span>Delete Invoice</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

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
    </div>
  );
};
