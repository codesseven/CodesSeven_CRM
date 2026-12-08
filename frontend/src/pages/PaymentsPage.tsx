import React, { useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { PaymentReceiptItem, PaymentSummaryMetrics } from '../types';
import { downloadAuthenticatedPdf, printAuthenticatedPdf } from '../utils/exportUtils';
import { Toast } from '../components/leads/LeadModals';
import {
  ViewPaymentModal,
  ReconcilePaymentModal,
  formatPaymentStatusBadge,
} from '../components/payments/PaymentModals';
import {
  CreditCard,
  Search,
  FileDown,
  Printer,
  Eye,
  ShieldCheck,
  RefreshCw,
  Calendar,
  TrendingUp,
  Clock,
  CheckCircle2,
  X,
  Download,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from 'lucide-react';

export const PaymentsPage: React.FC = () => {
  const { isAdmin, isAccounts } = useAuth();
  const canReconcile = isAdmin || isAccounts;

  const [payments, setPayments] = useState<PaymentReceiptItem[]>([]);
  const [summary, setSummary] = useState<PaymentSummaryMetrics>({
    totalCollected: 0,
    totalReceiptsCount: 0,
    todayCollection: 0,
    todayReceiptsCount: 0,
    monthlyCollection: 0,
    monthlyReceiptsCount: 0,
    pendingReconciliationAmount: 0,
    pendingReconciliationCount: 0,
    reconciledAmount: 0,
    reconciledCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Actions & Modals
  const [viewPaymentId, setViewPaymentId] = useState<string | null>(null);
  const [reconcileTarget, setReconcileTarget] = useState<PaymentReceiptItem | null>(null);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);
  const [exportingType, setExportingType] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // 300ms search debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = {
        page,
        limit: 15,
      };
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (methodFilter !== 'ALL') params.method = methodFilter;
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await api.get('/finance/payments', { params });
      setPayments(res.data.data || []);
      if (res.data.summary) setSummary(res.data.summary);
      if (res.data.pagination) {
        setTotalPages(res.data.pagination.totalPages || 1);
        setTotalCount(res.data.pagination.total || 0);
      }
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.message || 'Failed to load payment receipts',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, methodFilter, statusFilter, startDate, endDate]);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setMethodFilter('ALL');
    setStatusFilter('ALL');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const handleDownloadPdf = async (p: PaymentReceiptItem) => {
    if (pdfBusyId) return;
    setPdfBusyId(p.id);
    try {
      const saved = await downloadAuthenticatedPdf(
        `/finance/payments/${p.id}/generate-pdf`,
        `${p.paymentId}.pdf`,
        'post'
      );
      setToast({ message: `Downloaded receipt ${saved}`, type: 'success' });
    } catch (err: any) {
      setToast({ message: err?.message || 'Failed to download payment receipt PDF', type: 'error' });
    } finally {
      setPdfBusyId(null);
    }
  };

  const handlePrintPdf = async (p: PaymentReceiptItem) => {
    if (pdfBusyId) return;
    setPdfBusyId(p.id);
    try {
      await printAuthenticatedPdf(`/finance/payments/${p.id}/generate-pdf`);
    } catch (err: any) {
      setToast({ message: err?.message || 'Failed to print receipt PDF', type: 'error' });
    } finally {
      setPdfBusyId(null);
    }
  };

  const handleExportReport = async (
    format: 'csv' | 'xlsx',
    reportType: 'detailed' | 'summary'
  ) => {
    const key = `${format}-${reportType}`;
    if (exportingType) return;
    setExportingType(key);
    try {
      const params: Record<string, any> = { format, reportType };
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (methodFilter !== 'ALL') params.method = methodFilter;
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await api.get('/finance/payments/export', {
        params,
        responseType: 'blob',
      });

      const disposition = res.headers?.['content-disposition'] || '';
      let filename = `CodesSeven-Payments-${reportType}.${format}`;
      const match = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(disposition);
      if (match?.[1]) filename = match[1].replace(/['"]/g, '');

      const blob = new Blob([res.data], {
        type:
          format === 'csv'
            ? 'text/csv; charset=utf-8'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.setAttribute('download', filename);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1500);
      setToast({ message: `Exported ${filename}`, type: 'success' });
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.message || 'Failed to export payment report',
        type: 'error',
      });
    } finally {
      setExportingType(null);
    }
  };

  const hasActiveFilters =
    Boolean(searchInput) ||
    methodFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    Boolean(startDate) ||
    Boolean(endDate);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2 flex-wrap">
            <span>Payment Receipts & Reconciliation</span>
            <span className="text-xs bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full font-bold border border-emerald-200">
              ₹{summary.totalCollected.toLocaleString('en-IN')} Total Collected
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Verified settlement history, GST payment receipts, UTR bank reconciliation, and filtered reporting
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!!exportingType}
            onClick={() => handleExportReport('csv', 'detailed')}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" />
            <span>{exportingType === 'csv-detailed' ? 'Exporting...' : 'Export CSV'}</span>
          </button>

          <button
            type="button"
            disabled={!!exportingType}
            onClick={() => handleExportReport('xlsx', 'detailed')}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>{exportingType === 'xlsx-detailed' ? 'Exporting...' : 'Export Excel'}</span>
          </button>

          <button
            type="button"
            disabled={!!exportingType}
            onClick={() => handleExportReport('xlsx', 'summary')}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs transition disabled:opacity-50"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>
              {exportingType === 'xlsx-summary' ? 'Preparing...' : 'Payment Summary Report'}
            </span>
          </button>
        </div>
      </div>

      {/* 1. Payment Summary Dashboard (4 Compact Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Total Collected</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-lg font-black text-emerald-700 font-mono tabular-nums">
            ₹{summary.totalCollected.toLocaleString('en-IN')}
          </p>
          <p className="text-[10px] text-slate-500 font-medium mt-0.5">
            {summary.totalReceiptsCount} valid receipt(s)
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Today&apos;s Collection</span>
            <Calendar className="w-4 h-4 text-brand-600" />
          </div>
          <p className="text-lg font-black text-slate-900 font-mono tabular-nums">
            ₹{summary.todayCollection.toLocaleString('en-IN')}
          </p>
          <p className="text-[10px] text-slate-500 font-medium mt-0.5">
            {summary.todayReceiptsCount} receipt(s) today
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Monthly Collection</span>
            <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-lg font-black text-blue-700 font-mono tabular-nums">
            ₹{summary.monthlyCollection.toLocaleString('en-IN')}
          </p>
          <p className="text-[10px] text-slate-500 font-medium mt-0.5">
            {summary.monthlyReceiptsCount} receipt(s) this month
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Pending Reconciliation</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-lg font-black text-amber-700 font-mono tabular-nums">
            ₹{summary.pendingReconciliationAmount.toLocaleString('en-IN')}
          </p>
          <p className="text-[10px] text-amber-600 font-semibold mt-0.5">
            {summary.pendingReconciliationCount} awaiting verification
          </p>
        </div>
      </div>

      {/* 2. Advanced Search & Filters Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="relative flex-1 min-w-[230px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search Receipt #, Invoice #, Client Company, GSTIN, or UTR..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:border-brand-500 focus:outline-none"
            />
          </div>

          <select
            value={methodFilter}
            onChange={(e) => {
              setMethodFilter(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 font-semibold"
          >
            <option value="ALL">All Payment Methods</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
            <option value="NEFT_RTGS">NEFT / RTGS</option>
            <option value="UPI">UPI</option>
            <option value="CHEQUE">Cheque</option>
            <option value="CASH">Cash</option>
            <option value="ONLINE_GATEWAY">Online Gateway</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 font-semibold"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING_VERIFICATION">Pending Verification</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="RECONCILED">Reconciled</option>
            <option value="UNMATCHED">Unmatched</option>
            <option value="REJECTED">Rejected</option>
          </select>

          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              title="From Date"
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl text-slate-700"
            />
            <span className="text-slate-400 text-[11px]">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              title="To Date"
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl text-slate-700"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 rounded-xl text-xs font-bold border border-rose-200"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}

          <button
            type="button"
            onClick={fetchPayments}
            className="p-1.5 text-slate-500 hover:text-slate-800 border border-slate-200 rounded-xl hover:bg-slate-50"
            title="Refresh Payments"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 3. Payment Receipts Table (Desktop) + Cards (Mobile) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="hidden md:block overflow-x-auto lg:overflow-x-visible">
          <table className="w-full min-w-[920px] lg:min-w-0 table-fixed text-left text-xs border-collapse box-border">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-extrabold">
              <tr>
                <th className="py-3 pl-3 pr-1.5 w-[13%] align-middle whitespace-nowrap">Receipt #</th>
                <th className="py-3 px-1.5 w-[13%] align-middle whitespace-nowrap">Invoice #</th>
                <th className="py-3 px-1.5 w-[14%] align-middle whitespace-nowrap">Client Company</th>
                <th className="py-3 px-1.5 w-[10%] align-middle whitespace-nowrap">Method & Date</th>
                <th className="py-3 px-1.5 w-[11%] align-middle whitespace-nowrap">Bank UTR / Ref</th>
                <th className="py-3 px-1.5 w-[9%] text-right align-middle whitespace-nowrap">Amount</th>
                <th className="py-3 px-1 w-[11%] text-center align-middle whitespace-nowrap">Status</th>
                <th className="py-3 pl-1 pr-2.5 w-[19%] text-right align-middle whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Loading payment receipts...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No payment receipts match the selected filters.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 pl-3 pr-1.5 align-middle">
                      <button
                        type="button"
                        onClick={() => setViewPaymentId(p.id)}
                        title={p.paymentId}
                        className="font-mono text-[10.5px] font-bold text-brand-700 hover:underline truncate block max-w-full"
                      >
                        {p.paymentId}
                      </button>
                    </td>

                    <td className="py-3 px-1.5 align-middle">
                      <span
                        title={p.invoice?.invoiceId || ''}
                        className="font-mono text-[10.5px] font-semibold text-slate-800 block truncate"
                      >
                        {p.invoice?.invoiceId || '—'}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono block truncate">
                        Rem: ₹{Number(p.remainingBalance ?? 0).toLocaleString('en-IN')}
                      </span>
                    </td>

                    <td className="py-3 px-1.5 align-middle overflow-hidden" title={p.client?.companyName}>
                      <p className="font-bold text-slate-900 truncate text-[11.5px]">{p.client?.companyName || '—'}</p>
                      <p className="text-[10px] text-slate-500 font-mono truncate">
                        {p.client?.gstin ? `GST: ${p.client.gstin}` : p.client?.contactPerson || '—'}
                      </p>
                    </td>

                    <td className="py-3 px-1.5 align-middle whitespace-nowrap overflow-hidden">
                      <span className="font-semibold text-slate-700 text-[10.5px] block truncate">
                        {p.method?.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[10px] text-slate-400 block">
                        {new Date(p.paymentDate).toLocaleDateString('en-IN')}
                      </span>
                    </td>

                    <td className="py-3 px-1.5 align-middle overflow-hidden">
                      <span className="font-mono text-[10px] text-slate-700 truncate block" title={p.utrNumber || p.referenceNumber || ''}>
                        {p.utrNumber || p.referenceNumber || '—'}
                      </span>
                    </td>

                    <td className="py-3 px-1.5 align-middle text-right whitespace-nowrap font-bold text-emerald-600 font-mono tabular-nums text-[11.5px]">
                      ₹{Number(p.amount).toLocaleString('en-IN')}
                    </td>

                    <td className="py-3 px-1 align-middle text-center">
                      {formatPaymentStatusBadge(p.status)}
                    </td>

                    <td className="py-3 pl-1 pr-2.5 align-middle text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          disabled={pdfBusyId === p.id}
                          onClick={() => handleDownloadPdf(p)}
                          title="Download Official Receipt PDF"
                          className="h-6 px-1.5 text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 rounded-md text-[10px] font-bold inline-flex items-center gap-0.5 shrink-0 disabled:opacity-50"
                        >
                          {pdfBusyId === p.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <FileDown className="w-3 h-3" />
                          )}
                          <span>PDF</span>
                        </button>

                        <button
                          type="button"
                          disabled={pdfBusyId === p.id}
                          onClick={() => handlePrintPdf(p)}
                          title="Print Payment Receipt"
                          className="h-6 w-6 text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded-md inline-flex items-center justify-center shrink-0 disabled:opacity-50"
                        >
                          <Printer className="w-3 h-3" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setViewPaymentId(p.id)}
                          title="View Receipt Details & History"
                          className="h-6 px-1.5 text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md text-[10px] font-bold inline-flex items-center justify-center gap-0.5 shrink-0"
                        >
                          <Eye className="w-3 h-3 shrink-0" />
                          <span className="hidden 2xl:inline">View</span>
                        </button>

                        {canReconcile && (
                          <button
                            type="button"
                            onClick={() => setReconcileTarget(p)}
                            title="Verify UTR & Reconcile Bank Credit"
                            className="h-6 px-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md text-[10px] font-bold inline-flex items-center gap-0.5 shrink-0"
                          >
                            <ShieldCheck className="w-3 h-3 shrink-0" />
                            <span>Verify</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Responsive Cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400">Loading payment receipts...</div>
          ) : payments.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">No payment receipts found.</div>
          ) : (
            payments.map((p) => (
              <div key={p.id} className="p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setViewPaymentId(p.id)}
                      className="font-mono font-bold text-brand-700 hover:underline block"
                    >
                      {p.paymentId}
                    </button>
                    <p className="font-bold text-slate-900 truncate">{p.client?.companyName}</p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {p.invoice?.invoiceId} • {p.method?.replace(/_/g, ' ')}
                    </p>
                  </div>
                  {formatPaymentStatusBadge(p.status)}
                </div>

                <div className="flex items-center justify-between text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Settled Amount</span>
                    <span className="font-bold text-emerald-600 font-mono text-sm">
                      ₹{Number(p.amount).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 block">UTR / Reference</span>
                    <span className="font-mono text-[11px] text-slate-700">
                      {p.utrNumber || p.referenceNumber || '—'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDownloadPdf(p)}
                    className="h-7 px-2.5 bg-brand-50 text-brand-700 border border-brand-200 rounded-lg font-bold inline-flex items-center gap-1"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintPdf(p)}
                    className="h-7 px-2.5 bg-white text-slate-700 border border-slate-200 rounded-lg font-bold inline-flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewPaymentId(p.id)}
                    className="h-7 px-2.5 bg-white text-slate-700 border border-slate-200 rounded-lg font-bold inline-flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View</span>
                  </button>
                  {canReconcile && (
                    <button
                      type="button"
                      onClick={() => setReconcileTarget(p)}
                      className="h-7 px-2.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg font-bold inline-flex items-center gap-1"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Verify</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Pagination */}
        <div className="p-3.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalCount} matching receipts)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 border border-slate-200 rounded-lg font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 border border-slate-200 rounded-lg font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Payment Details & History Modal */}
      <ViewPaymentModal
        paymentId={viewPaymentId}
        canReconcile={canReconcile}
        onClose={() => setViewPaymentId(null)}
        onOpenReconcile={(p) => setReconcileTarget(p)}
        onNotify={(message, type) => setToast({ message, type })}
      />

      {/* Bank Reconciliation Modal */}
      <ReconcilePaymentModal
        payment={reconcileTarget}
        onClose={() => setReconcileTarget(null)}
        onSuccess={(msg) => {
          setToast({ message: msg, type: 'success' });
          fetchPayments();
        }}
        onError={(msg) => setToast({ message: msg, type: 'error' })}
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
