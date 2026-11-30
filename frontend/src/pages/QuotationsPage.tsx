import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Quotation, Lead, Client, QuotationAnalyticsData } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  CreateEditQuotationModal,
  ViewQuotationModal,
  ShareQuotationModal,
  ConvertInvoiceModal,
  ReviewQuotationModal,
  formatINR,
} from '../components/quotations/QuotationModals';
import {
  FileSpreadsheet,
  Plus,
  Trash2,
  FileDown,
  Send,
  FileCheck2,
  CheckCircle2,
  X,
  Mail,
  MessageSquare,
  Search,
  Filter,
  Download,
  Copy,
  Eye,
  Edit,
  Receipt,
  TrendingUp,
  Clock,
  AlertCircle,
  CheckCircle,
  XCircle,
  Layers,
  ChevronDown,
  MoreVertical,
} from 'lucide-react';

export const QuotationsPage: React.FC = () => {
  const { user, isAdmin } = useAuth();

  // Core Data States
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [analytics, setAnalytics] = useState<QuotationAnalyticsData | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [supplyFilter, setSupplyFilter] = useState('ALL');
  const [timeFilter, setTimeFilter] = useState('ALL');

  // Action Menu dropdown state
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = () => setOpenMenuId(null);
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, []);

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedQuoteForEdit, setSelectedQuoteForEdit] = useState<Quotation | null>(null);
  const [selectedQuoteForView, setSelectedQuoteForView] = useState<Quotation | null>(null);
  const [selectedQuoteForShare, setSelectedQuoteForShare] = useState<Quotation | null>(null);
  const [selectedQuoteForReview, setSelectedQuoteForReview] = useState<Quotation | null>(null);
  const [selectedQuoteForConvert, setSelectedQuoteForConvert] = useState<Quotation | null>(null);

  // Load Data
  const fetchQuotations = async () => {
    setLoading(true);
    try {
      const res = await api.get('/quotations');
      setQuotations(res.data.data);
    } catch (err) {
      console.error('Fetch quotations error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAnalytics = async () => {
    try {
      const res = await api.get('/quotations/analytics');
      if (res.data.success) {
        setAnalytics(res.data.data);
      }
    } catch (err) {
      console.error('Fetch analytics error:', err);
    }
  };

  useEffect(() => {
    fetchQuotations();
    fetchAnalytics();
    api.get('/leads?limit=100').then((res) => setLeads(res.data.data || [])).catch(() => {});
    api.get('/clients?limit=100').then((res) => setClients(res.data.data || [])).catch(() => {});
  }, []);

  const handleRefresh = () => {
    fetchQuotations();
    fetchAnalytics();
  };

  // Actions
  const handleGeneratePDF = async (quoteId: string) => {
    try {
      const res = await api.post(`/quotations/${quoteId}/generate-pdf`);
      window.open(res.data.downloadUrl, '_blank');
      fetchQuotations();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to generate PDF');
    }
  };

  const handleDuplicate = async (quote: Quotation) => {
    if (!window.confirm(`Duplicate quotation "${quote.title}" as a new draft?`)) return;
    try {
      const res = await api.post(`/quotations/${quote.id}/duplicate`);
      alert(`Quotation duplicated as ${res.data.data.quotationId}`);
      handleRefresh();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to duplicate quotation');
    }
  };

  const handleDelete = async (quote: Quotation) => {
    if (quote.convertedInvoiceId) {
      alert('This quotation has already been converted to an active Tax Invoice and cannot be deleted.');
      return;
    }
    if (!window.confirm(`Are you sure you want to permanently delete quotation "${quote.quotationId}"?`)) return;

    try {
      await api.delete(`/quotations/${quote.id}`);
      alert(`Quotation ${quote.quotationId} deleted successfully.`);
      handleRefresh();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to delete quotation');
    }
  };

  const handleExportCSV = () => {
    window.open('/api/quotations/export', '_blank');
  };

  // Filtered Quotations
  const filteredQuotations = quotations.filter((q) => {
    // Search
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      const matchId = q.quotationId.toLowerCase().includes(query);
      const matchTitle = q.title.toLowerCase().includes(query);
      const clientName = (q.client?.companyName || q.lead?.companyName || '').toLowerCase();
      const contact = (q.client?.contactPerson || q.lead?.contactPerson || '').toLowerCase();
      if (!matchId && !matchTitle && !clientName.includes(query) && !contact.includes(query)) {
        return false;
      }
    }

    // Status filter
    if (statusFilter !== 'ALL') {
      if (statusFilter === 'APPROVED' && q.approvalStatus !== 'APPROVED') return false;
      if (statusFilter === 'SUBMITTED' && q.approvalStatus !== 'SUBMITTED') return false;
      if (statusFilter === 'REJECTED' && q.approvalStatus !== 'REJECTED') return false;
      if (statusFilter === 'DRAFT' && q.approvalStatus !== 'DRAFT') return false;
      if (statusFilter === 'ACCEPTED' && q.status !== 'ACCEPTED') return false;
      if (statusFilter === 'SENT' && q.status !== 'SENT') return false;
      if (statusFilter === 'EXPIRED') {
        const isExp = q.validUntil && new Date(q.validUntil) < new Date() && q.status !== 'ACCEPTED';
        if (!isExp) return false;
      }
    }

    // Supply type filter
    if (supplyFilter === 'INTER_STATE' && !q.isInterState) return false;
    if (supplyFilter === 'INTRA_STATE' && q.isInterState) return false;

    // Time filter
    if (timeFilter !== 'ALL') {
      const qDate = new Date(q.quotationDate || q.createdAt);
      const now = new Date();
      if (timeFilter === 'TODAY') {
        if (qDate.toDateString() !== now.toDateString()) return false;
      } else if (timeFilter === 'THIS_WEEK') {
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        if (qDate < weekAgo) return false;
      } else if (timeFilter === 'THIS_MONTH') {
        if (qDate.getMonth() !== now.getMonth() || qDate.getFullYear() !== now.getFullYear()) return false;
      }
    }

    return true;
  });

  return (
    <div className="space-y-4">
      {/* 1. Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Enterprise Quotation Automation & Calculations</span>
            <span className="text-[11px] bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full font-bold border border-brand-200">
              {quotations.length} Quotes
            </span>
          </h1>
          <p className="text-[11px] text-slate-500 mt-0.5">
            GST Engine (Intra MH / Inter-state), V1/V2 Revisions, Multi-Templates & Duplicate-Safe Invoicing
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
            title="Export to Excel / CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>

          <button
            onClick={() => {
              setSelectedQuoteForEdit(null);
              setIsCreateModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>New Quotation</span>
          </button>
        </div>
      </div>

      {/* 2. Real-Time Database Analytics Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {/* Total Quotes */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Quotations</span>
            <span className="text-base font-black text-slate-900 font-mono block truncate">
              {analytics ? analytics.totalQuotations : quotations.length}
            </span>
            <span className="text-[10px] text-slate-500 font-medium">
              Gross: ₹{Number(analytics?.totalValue || quotations.reduce((a, b) => a + (b.totalAmount || 0), 0)).toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        {/* Approved Quotes */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Approved / Ready</span>
            <span className="text-base font-black text-emerald-700 font-mono block truncate">
              {analytics
                ? analytics.approvedCount
                : quotations.filter((q) => q.approvalStatus === 'APPROVED').length}
            </span>
            <span className="text-[10px] text-emerald-600 font-medium truncate block">
              Value: ₹{Number(analytics?.approvedValue || quotations.filter((q) => q.approvalStatus === 'APPROVED').reduce((a, b) => a + (b.totalAmount || 0), 0)).toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        {/* Pending Review */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Pending Review</span>
            <span className="text-base font-black text-amber-700 font-mono block truncate">
              {analytics
                ? analytics.pendingCount
                : quotations.filter((q) => q.approvalStatus === 'SUBMITTED').length}
            </span>
            <span className="text-[10px] text-amber-600 font-medium truncate block">
              Awaiting admin sign-off
            </span>
          </div>
        </div>

        {/* Accepted / Won */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Accepted / Won</span>
            <span className="text-base font-black text-purple-700 font-mono block truncate">
              {analytics
                ? analytics.acceptedCount
                : quotations.filter((q) => q.status === 'ACCEPTED').length}
            </span>
            <span className="text-[10px] text-purple-600 font-medium truncate block">
              Value: ₹{Number(analytics?.acceptedValue || quotations.filter((q) => q.status === 'ACCEPTED').reduce((a, b) => a + (b.totalAmount || 0), 0)).toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        {/* Conversion Rate */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3 col-span-2 md:col-span-1">
          <div className="w-10 h-10 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Win / Conversion</span>
            <span className="text-base font-black text-slate-900 font-mono block truncate">
              {analytics ? `${analytics.conversionRate}%` : '0%'}
            </span>
            <span className="text-[10px] text-slate-500 font-medium">Win ratio across pipeline</span>
          </div>
        </div>
      </div>

      {/* 3. Search & Filter Bar */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by quote #, client, subject..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
          />
        </div>

        {/* Quick Filter Selectors */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl bg-white font-medium text-slate-700"
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="SUBMITTED">Pending Review</option>
            <option value="APPROVED">Approved</option>
            <option value="SENT">Sent to Client</option>
            <option value="ACCEPTED">Accepted / Won</option>
            <option value="REJECTED">Rejected</option>
            <option value="EXPIRED">Expired</option>
          </select>

          <select
            value={supplyFilter}
            onChange={(e) => setSupplyFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl bg-white font-medium text-slate-700"
          >
            <option value="ALL">All Supply (GST)</option>
            <option value="INTRA_STATE">Intra-State (MH: CGST+SGST)</option>
            <option value="INTER_STATE">Inter-State (IGST)</option>
          </select>

          <select
            value={timeFilter}
            onChange={(e) => setTimeFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl bg-white font-medium text-slate-700"
          >
            <option value="ALL">All Time</option>
            <option value="TODAY">Created Today</option>
            <option value="THIS_WEEK">This Week</option>
            <option value="THIS_MONTH">This Month</option>
          </select>
        </div>
      </div>

      {/* 4. Responsive Master Quotations Table (Fits cleanly without side cut-offs) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left text-xs table-fixed">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-extrabold">
              <tr>
                <th className="py-3 px-3 w-[13%]">Quote #</th>
                <th className="py-3 px-3 w-[21%]">Subject Title</th>
                <th className="py-3 px-3 w-[18%]">Recipient Client / Lead</th>
                <th className="py-3 px-2 w-[9%] text-right">Subtotal</th>
                <th className="py-3 px-2 w-[9%] text-right">GST (18%)</th>
                <th className="py-3 px-2.5 w-[11%] text-right">Grand Total</th>
                <th className="py-3 px-2 w-[9%] text-center">Approval</th>
                <th className="py-3 px-3 w-[10%] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Loading enterprise quotations...
                  </td>
                </tr>
              ) : filteredQuotations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No quotations match the active criteria.
                  </td>
                </tr>
              ) : (
                filteredQuotations.map((q) => {
                  const clientName = q.client?.companyName || q.lead?.companyName || 'Valued Client';
                  const contact = q.client?.contactPerson || q.lead?.contactPerson || '';

                  return (
                    <tr key={q.id} className="hover:bg-slate-50/80 transition group">
                      {/* Quote ID + Version */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedQuoteForView(q)}
                          className="font-mono font-bold text-brand-700 hover:text-brand-900 hover:underline flex items-center gap-1"
                        >
                          <span>{q.quotationId}</span>
                          <span className="text-[10px] font-normal text-slate-400">v{q.version}</span>
                        </button>
                      </td>

                      {/* Subject Title */}
                      <td className="py-2.5 px-3 font-bold text-slate-900 truncate" title={q.title}>
                        <span className="truncate block">{q.title}</span>
                      </td>

                      {/* Recipient */}
                      <td className="py-2.5 px-3 truncate" title={`${clientName} (${contact})`}>
                        <p className="font-semibold text-slate-800 truncate">{clientName}</p>
                        {contact && <p className="text-[10px] text-slate-400 truncate">{contact}</p>}
                      </td>

                      {/* Subtotal */}
                      <td className="py-2.5 px-2 whitespace-nowrap text-right text-slate-700 font-medium font-mono text-[11px]">
                        ₹{Number(q.subtotal).toLocaleString('en-IN')}
                      </td>

                      {/* GST */}
                      <td className="py-2.5 px-2 whitespace-nowrap text-right text-[11px] font-mono">
                        {q.isInterState ? (
                          <span className="text-purple-700" title="Inter-State IGST">
                            IGST ₹{Number(q.igstAmount).toLocaleString('en-IN')}
                          </span>
                        ) : (
                          <span className="text-slate-600" title="Intra-State CGST + SGST">
                            ₹{Number(q.cgstAmount + q.sgstAmount).toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>

                      {/* Grand Total */}
                      <td className="py-2.5 px-2.5 whitespace-nowrap text-right font-bold text-slate-900 font-mono text-xs">
                        ₹{Number(q.totalAmount).toLocaleString('en-IN')}
                      </td>

                      {/* Approval Badge */}
                      <td className="py-2.5 px-2 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                            q.approvalStatus === 'APPROVED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : q.approvalStatus === 'SUBMITTED'
                              ? 'bg-amber-100 text-amber-800'
                              : q.approvalStatus === 'REJECTED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {q.approvalStatus}
                        </span>
                      </td>

                      {/* Action Buttons */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                          {/* Quick PDF Download Button */}
                          <button
                            onClick={() => handleGeneratePDF(q.id)}
                            className="p-1.5 text-brand-600 hover:bg-brand-50 border border-brand-200 rounded-lg transition flex items-center justify-center shrink-0"
                            title="Download PDF"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                          </button>

                          {/* Quick View Button */}
                          <button
                            onClick={() => setSelectedQuoteForView(q)}
                            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition flex items-center justify-center shrink-0"
                            title="View Full Quotation"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Context Action Button */}
                          {isAdmin && q.approvalStatus === 'SUBMITTED' ? (
                            <button
                              onClick={() => setSelectedQuoteForReview(q)}
                              className="p-1.5 text-purple-600 hover:bg-purple-50 border border-purple-200 rounded-lg transition flex items-center justify-center shrink-0"
                              title="Review & Approve"
                            >
                              <FileCheck2 className="w-3.5 h-3.5" />
                            </button>
                          ) : q.approvalStatus === 'APPROVED' ? (
                            <button
                              onClick={() => setSelectedQuoteForShare(q)}
                              className="p-1.5 text-emerald-600 hover:bg-emerald-50 border border-emerald-200 rounded-lg transition flex items-center justify-center shrink-0"
                              title="Share via Email or WhatsApp"
                            >
                              <Send className="w-3.5 h-3.5" />
                            </button>
                          ) : q.approvalStatus === 'DRAFT' ? (
                            <button
                              onClick={async () => {
                                await api.post(`/quotations/${q.id}/submit-approval`, { comments: 'Ready for review' });
                                handleRefresh();
                              }}
                              className="px-2 py-0.5 text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg text-[10px] font-bold shrink-0"
                              title="Submit for Approval"
                            >
                              Submit
                            </button>
                          ) : null}

                          {/* More Options Dropdown */}
                          <div className="relative inline-block text-left">
                            <button
                              type="button"
                              onClick={() => setOpenMenuId(openMenuId === q.id ? null : q.id)}
                              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition flex items-center justify-center shrink-0"
                              title="More Options"
                            >
                              <MoreVertical className="w-3.5 h-3.5" />
                            </button>

                            {openMenuId === q.id && (
                              <div className="absolute right-0 top-full mt-1 w-44 bg-white border border-slate-200 rounded-xl shadow-xl z-30 py-1 text-xs text-slate-700 divide-y divide-slate-100 text-left">
                                <div className="py-1">
                                  <button
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setSelectedQuoteForView(q);
                                    }}
                                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-slate-400" />
                                    <span>View Details</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setSelectedQuoteForShare(q);
                                    }}
                                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium"
                                  >
                                    <Send className="w-3.5 h-3.5 text-emerald-500" />
                                    <span>Share Document</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      handleGeneratePDF(q.id);
                                    }}
                                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium"
                                  >
                                    <FileDown className="w-3.5 h-3.5 text-brand-500" />
                                    <span>Download PDF</span>
                                  </button>
                                </div>

                                <div className="py-1">
                                  {!q.convertedInvoiceId && q.approvalStatus === 'APPROVED' && (
                                    <button
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        setSelectedQuoteForConvert(q);
                                      }}
                                      className="w-full text-left px-3 py-1.5 hover:bg-emerald-50 text-emerald-700 flex items-center gap-2 font-medium"
                                    >
                                      <Receipt className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>Convert to Invoice</span>
                                    </button>
                                  )}
                                  <button
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      handleDuplicate(q);
                                    }}
                                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium"
                                  >
                                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                                    <span>Duplicate as Draft</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setSelectedQuoteForEdit(q);
                                      setIsCreateModalOpen(true);
                                    }}
                                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-medium"
                                  >
                                    <Edit className="w-3.5 h-3.5 text-slate-400" />
                                    <span>Edit / Revise</span>
                                  </button>
                                </div>

                                <div className="py-1">
                                  <button
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      handleDelete(q);
                                    }}
                                    className="w-full text-left px-3 py-1.5 hover:bg-rose-50 text-rose-600 flex items-center gap-2 font-medium"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete Quotation</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Modals Management */}
      <CreateEditQuotationModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setSelectedQuoteForEdit(null);
        }}
        onSuccess={handleRefresh}
        quotationToEdit={selectedQuoteForEdit}
        leads={leads}
        clients={clients}
      />

      <ViewQuotationModal
        quotation={selectedQuoteForView}
        onClose={() => setSelectedQuoteForView(null)}
        onEdit={(quote) => {
          setSelectedQuoteForView(null);
          setSelectedQuoteForEdit(quote);
          setIsCreateModalOpen(true);
        }}
        onShare={(quote) => {
          setSelectedQuoteForView(null);
          setSelectedQuoteForShare(quote);
        }}
        onReview={(quote) => {
          setSelectedQuoteForView(null);
          setSelectedQuoteForReview(quote);
        }}
        onConvertInvoice={(quote) => {
          setSelectedQuoteForView(null);
          setSelectedQuoteForConvert(quote);
        }}
        onRefresh={handleRefresh}
        isAdmin={Boolean(isAdmin)}
      />

      <ShareQuotationModal
        quotation={selectedQuoteForShare}
        onClose={() => setSelectedQuoteForShare(null)}
        onSuccess={handleRefresh}
      />

      <ReviewQuotationModal
        quotation={selectedQuoteForReview}
        onClose={() => setSelectedQuoteForReview(null)}
        onSuccess={handleRefresh}
      />

      <ConvertInvoiceModal
        quotation={selectedQuoteForConvert}
        onClose={() => setSelectedQuoteForConvert(null)}
        onSuccess={handleRefresh}
      />
    </div>
  );
};
export default QuotationsPage;
