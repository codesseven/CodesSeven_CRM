import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import { PaymentReceiptItem, PaymentStatusType } from '../../types';
import { downloadAuthenticatedPdf, printAuthenticatedPdf } from '../../utils/exportUtils';
import {
  X,
  FileDown,
  Printer,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ShieldCheck,
  XCircle,
  Receipt,
  Building2,
  FileText,
  History,
  Loader2,
} from 'lucide-react';

export const PAYMENT_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  PENDING_VERIFICATION: {
    label: 'Pending Verification',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  CONFIRMED: {
    label: 'Confirmed',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  RECONCILED: {
    label: 'Reconciled',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  UNMATCHED: {
    label: 'Unmatched',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
  },
  REJECTED: {
    label: 'Rejected',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  FAILED: {
    label: 'Failed',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export function formatPaymentStatusBadge(status: string) {
  const meta = PAYMENT_STATUS_META[status] || {
    label: status.replace(/_/g, ' '),
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold border whitespace-nowrap ${meta.badgeClass}`}
    >
      {status === 'RECONCILED' ? (
        <ShieldCheck className="w-3 h-3" />
      ) : status === 'CONFIRMED' ? (
        <CheckCircle2 className="w-3 h-3" />
      ) : status === 'REJECTED' || status === 'FAILED' ? (
        <XCircle className="w-3 h-3" />
      ) : status === 'UNMATCHED' ? (
        <AlertTriangle className="w-3 h-3" />
      ) : (
        <Clock className="w-3 h-3" />
      )}
      <span>{meta.label}</span>
    </span>
  );
}

export function numberToWordsINR(amount: number): string {
  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const convert = (n: number): string => {
    if (n === 0) return '';
    if (n < 20) return ones[n] + ' ';
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '') + ' ';
    if (n < 1000) return ones[Math.floor(n / 100)] + ' Hundred ' + convert(n % 100);
    if (n < 100000) return convert(Math.floor(n / 1000)) + 'Thousand ' + convert(n % 1000);
    if (n < 10000000) return convert(Math.floor(n / 100000)) + 'Lakh ' + convert(n % 100000);
    return convert(Math.floor(n / 10000000)) + 'Crore ' + convert(n % 10000000);
  };
  const intPart = Math.floor(amount || 0);
  if (intPart <= 0) return 'INR Zero Only';
  return `INR ${convert(intPart).trim()} Only`;
}

// ─────────────────────────────────────────────────────────────
// 1. VIEW PAYMENT RECEIPT DETAILS & INVOICE PAYMENT HISTORY
// ─────────────────────────────────────────────────────────────
interface ViewPaymentModalProps {
  paymentId: string | null;
  canReconcile: boolean;
  onClose: () => void;
  onOpenReconcile: (payment: PaymentReceiptItem) => void;
  onNotify: (msg: string, type: 'success' | 'error') => void;
}

export const ViewPaymentModal: React.FC<ViewPaymentModalProps> = ({
  paymentId,
  canReconcile,
  onClose,
  onOpenReconcile,
  onNotify,
}) => {
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  useEffect(() => {
    if (!paymentId) {
      setDetail(null);
      return;
    }
    setLoading(true);
    api
      .get(`/finance/payments/${paymentId}`)
      .then((res) => setDetail(res.data.data))
      .catch((err) => {
        onNotify(err?.response?.data?.message || 'Failed to load payment receipt details', 'error');
        onClose();
      })
      .finally(() => setLoading(false));
  }, [paymentId]);

  if (!paymentId) return null;

  const handleDownloadPdf = async (targetId: string, receiptCode: string) => {
    if (pdfBusy) return;
    setPdfBusy(true);
    try {
      const saved = await downloadAuthenticatedPdf(
        `/finance/payments/${targetId}/generate-pdf`,
        `${receiptCode}.pdf`,
        'post'
      );
      onNotify(`Downloaded receipt ${saved}`, 'success');
    } catch (err: any) {
      onNotify(err?.message || 'Failed to download receipt PDF', 'error');
    } finally {
      setPdfBusy(false);
    }
  };

  const handlePrintPdf = async (targetId: string) => {
    if (pdfBusy) return;
    setPdfBusy(true);
    try {
      await printAuthenticatedPdf(`/finance/payments/${targetId}/generate-pdf`);
    } catch (err: any) {
      onNotify(err?.message || 'Failed to print receipt PDF', 'error');
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
        {loading || !detail ? (
          <div className="py-16 text-center text-slate-500 text-xs">
            <Loader2 className="w-7 h-7 animate-spin text-brand-600 mx-auto mb-2" />
            <span>Loading official payment receipt & history...</span>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Top Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-sm font-extrabold text-brand-700 bg-brand-50 px-2.5 py-0.5 rounded-lg border border-brand-200">
                    {detail.paymentId}
                  </span>
                  {formatPaymentStatusBadge(detail.status)}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Recorded on {new Date(detail.createdAt).toLocaleString()} by{' '}
                  <strong>{detail.recordedBy?.name || 'System'}</strong>
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={() => handleDownloadPdf(detail.id, detail.paymentId)}
                  className="px-3 py-1.5 bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={() => handlePrintPdf(detail.id)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                {canReconcile && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenReconcile(detail);
                    }}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Reconcile</span>
                  </button>
                )}
                <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Amount Highlight & Balance Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 bg-emerald-50/60 border border-emerald-200 rounded-2xl">
              <div>
                <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                  Amount Received
                </span>
                <p className="text-xl font-black text-emerald-700 font-mono mt-0.5">
                  ₹{Number(detail.amount).toLocaleString('en-IN')}
                </p>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 block">
                  Previous Balance
                </span>
                <p className="text-sm font-bold text-slate-800 font-mono mt-1">
                  ₹{Number(detail.previousOutstanding || 0).toLocaleString('en-IN')}
                </p>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 block">
                  Remaining Balance
                </span>
                <p
                  className={`text-sm font-extrabold font-mono mt-1 ${
                    Number(detail.remainingBalance || 0) > 0 ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  ₹{Number(detail.remainingBalance || 0).toLocaleString('en-IN')}
                </p>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 block">
                  In Words
                </span>
                <p className="text-[11px] font-semibold text-slate-700 mt-1">
                  {numberToWordsINR(Number(detail.amount))}
                </p>
              </div>
            </div>

            {/* Client & Invoice Info Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                <h4 className="font-extrabold text-slate-800 uppercase text-[10px] tracking-wider flex items-center gap-1.5 mb-2">
                  <Building2 className="w-3.5 h-3.5 text-brand-600" />
                  <span>Client Information</span>
                </h4>
                <p className="font-bold text-slate-900 text-sm">{detail.client?.companyName}</p>
                <p className="text-slate-600">
                  Contact: <strong>{detail.client?.contactPerson}</strong> ({detail.client?.clientId})
                </p>
                <p className="font-mono text-slate-600">
                  GSTIN: <strong>{detail.client?.gstin || 'Unregistered'}</strong>
                </p>
                <p className="text-slate-500">
                  {detail.client?.email} • {detail.client?.phone}
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                <h4 className="font-extrabold text-slate-800 uppercase text-[10px] tracking-wider flex items-center gap-1.5 mb-2">
                  <FileText className="w-3.5 h-3.5 text-brand-600" />
                  <span>Invoice & Transaction Reference</span>
                </h4>
                <p className="text-slate-700">
                  Invoice #: <strong className="font-mono text-brand-700">{detail.invoice?.invoiceId}</strong>{' '}
                  (Total: ₹{Number(detail.invoice?.totalAmount || 0).toLocaleString('en-IN')})
                </p>
                <p className="text-slate-700">
                  Payment Date: <strong>{new Date(detail.paymentDate).toLocaleDateString('en-IN')}</strong> •{' '}
                  Mode: <strong>{String(detail.method).replace(/_/g, ' ')}</strong>
                </p>
                <p className="font-mono text-slate-700">
                  UTR / Bank Ref: <strong>{detail.utrNumber || 'Not Provided'}</strong>
                </p>
                <p className="text-slate-600">
                  Reference #: <span className="font-mono">{detail.referenceNumber || '—'}</span>
                </p>
              </div>
            </div>

            {/* Verification & Reconciliation Info */}
            <div className="p-4 bg-white rounded-xl border border-slate-200 text-xs space-y-1.5">
              <h4 className="font-extrabold text-slate-800 uppercase text-[10px] tracking-wider flex items-center gap-1.5 mb-2">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Verification & Reconciliation Status</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Verified / Reconciled By</span>
                  <span className="font-bold text-slate-800">
                    {detail.reconciledBy?.name || 'Pending Verification'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Reconciliation Date</span>
                  <span className="font-semibold text-slate-700">
                    {detail.reconciledAt ? new Date(detail.reconciledAt).toLocaleString('en-IN') : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">Remarks / Notes</span>
                  <span className="text-slate-600">
                    {detail.reconciliationRemarks || detail.notes || '—'}
                  </span>
                </div>
              </div>
            </div>

            {/* Invoice Complete Payment History */}
            {Array.isArray(detail.invoicePaymentHistory) && (
              <div>
                <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-brand-600" />
                  <span>
                    Complete Payment History for {detail.invoice?.invoiceId} ({detail.invoicePaymentHistory.length})
                  </span>
                </h4>
                <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 text-[10px] uppercase font-bold text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3">Receipt #</th>
                        <th className="py-2 px-2">Date</th>
                        <th className="py-2 px-2">Method & UTR</th>
                        <th className="py-2 px-2 text-right">Amount</th>
                        <th className="py-2 px-2 text-right">Rem. Balance</th>
                        <th className="py-2 px-2 text-center">Status</th>
                        <th className="py-2 px-2 text-right">PDF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.invoicePaymentHistory.map((hp: any) => (
                        <tr
                          key={hp.id}
                          className={hp.id === detail.id ? 'bg-brand-50/40' : 'hover:bg-slate-50'}
                        >
                          <td className="py-2 px-3 font-mono font-bold text-brand-700">{hp.paymentId}</td>
                          <td className="py-2 px-2 text-slate-600">
                            {new Date(hp.paymentDate).toLocaleDateString('en-IN')}
                          </td>
                          <td className="py-2 px-2 text-slate-600">
                            <span className="font-semibold">{hp.method?.replace(/_/g, ' ')}</span>
                            {hp.utrNumber && (
                              <span className="block text-[10px] font-mono text-slate-400">{hp.utrNumber}</span>
                            )}
                          </td>
                          <td className="py-2 px-2 text-right font-mono font-bold text-emerald-600">
                            ₹{Number(hp.amount).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2 px-2 text-right font-mono font-semibold text-slate-700">
                            ₹{Number(hp.remainingBalance || 0).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2 px-2 text-center">{formatPaymentStatusBadge(hp.status)}</td>
                          <td className="py-2 px-2 text-right">
                            <button
                              type="button"
                              onClick={() => handleDownloadPdf(hp.id, hp.paymentId)}
                              className="p-1 text-brand-600 hover:bg-brand-50 rounded"
                              title={`Download ${hp.paymentId}.pdf`}
                            >
                              <FileDown className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Payment Audit & Activity History */}
            {Array.isArray(detail.auditHistory) && detail.auditHistory.length > 0 && (
              <div>
                <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-slate-500" />
                  <span>Verification Activity Log</span>
                </h4>
                <div className="space-y-1.5">
                  {detail.auditHistory.map((log: any) => (
                    <div
                      key={log.id}
                      className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold text-slate-800">{log.action.replace(/_/g, ' ')}</span>
                        <span className="text-slate-500">
                          {' '}
                          by {log.user?.name || 'System'}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400">
                        {new Date(log.createdAt).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────
// 2. BANK RECONCILIATION & VERIFICATION MODAL
// ─────────────────────────────────────────────────────────────
interface ReconcilePaymentModalProps {
  payment: PaymentReceiptItem | null;
  onClose: () => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const ReconcilePaymentModal: React.FC<ReconcilePaymentModalProps> = ({
  payment,
  onClose,
  onSuccess,
  onError,
}) => {
  const [status, setStatus] = useState<PaymentStatusType>('RECONCILED');
  const [utrNumber, setUtrNumber] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [bankTransactionId, setBankTransactionId] = useState('');
  const [remarks, setRemarks] = useState('');
  const [bankTxns, setBankTxns] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!payment) return;
    setStatus(payment.status === 'REJECTED' ? 'PENDING_VERIFICATION' : 'RECONCILED');
    setUtrNumber(payment.utrNumber || '');
    setReferenceNumber(payment.referenceNumber || '');
    setBankTransactionId(payment.bankTransactionId || '');
    setRemarks(payment.reconciliationRemarks || '');

    api
      .get(`/finance/payments/${payment.id}`)
      .then((res) => setBankTxns(res.data?.data?.bankTransactions || []))
      .catch(() => setBankTxns([]));
  }, [payment]);

  if (!payment) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (status === 'RECONCILED' && !utrNumber.trim() && payment.method !== 'CASH') {
      onError('Please enter or verify the Bank UTR / Transaction Reference before marking Reconciled.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post(`/finance/payments/${payment.id}/reconcile`, {
        status,
        utrNumber: utrNumber.trim() || null,
        referenceNumber: referenceNumber.trim() || null,
        bankTransactionId: bankTransactionId || null,
        remarks: remarks.trim() || null,
      });
      onSuccess(res.data.message || `Payment ${payment.paymentId} reconciled`);
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to update reconciliation status');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between pb-3 border-b border-slate-100 mb-4">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Bank Reconciliation & Verification
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Receipt <strong className="font-mono text-brand-700">{payment.paymentId}</strong> •{' '}
              {payment.client?.companyName} • ₹{Number(payment.amount).toLocaleString('en-IN')}
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Reconciliation / Verification Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as PaymentStatusType)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-bold text-slate-800 focus:border-brand-500"
            >
              <option value="RECONCILED">Reconciled (Bank Statement Matched)</option>
              <option value="CONFIRMED">Confirmed (Internal Verified)</option>
              <option value="PENDING_VERIFICATION">Pending Verification</option>
              <option value="UNMATCHED">Unmatched (Flagged Discrepancy)</option>
              <option value="REJECTED">Rejected (Reverses Invoice Settlement)</option>
            </select>
            {status === 'REJECTED' && (
              <p className="text-[11px] text-rose-600 font-semibold mt-1">
                Warning: Marking this receipt Rejected will automatically recalculate and restore the invoice&apos;s unpaid balance.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Verified Bank UTR Number
              </label>
              <input
                type="text"
                value={utrNumber}
                onChange={(e) => setUtrNumber(e.target.value)}
                placeholder="e.g. HDFC2026112899120"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Transaction Reference #
              </label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="Cheque / Gateway / Ref #"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>
          </div>

          {bankTxns.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Match Against Bank Statement Entry (Optional)
              </label>
              <select
                value={bankTransactionId}
                onChange={(e) => {
                  const chosenId = e.target.value;
                  setBankTransactionId(chosenId);
                  const tx = bankTxns.find((b) => b.id === chosenId);
                  if (tx?.utrNumber) setUtrNumber(tx.utrNumber);
                }}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
              >
                <option value="">Auto-sync by UTR or manual verification</option>
                {bankTxns.map((tx) => (
                  <option key={tx.id} value={tx.id}>
                    {tx.utrNumber || tx.transactionId} • ₹{Number(tx.amount).toLocaleString('en-IN')} ({tx.matchStatus})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Internal Reconciliation Remarks
            </label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Verified against HDFC corporate statement batch #14."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Confirm Reconciliation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
