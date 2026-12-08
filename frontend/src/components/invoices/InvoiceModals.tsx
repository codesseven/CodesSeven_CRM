import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import { downloadAuthenticatedPdf } from '../../utils/exportUtils';
import {
  Invoice,
  Client,
  InvoiceItem,
  InvoiceAdjustment,
  PaymentReminder,
  RecurringInvoice,
  BankTransaction,
  GSTReportData,
} from '../../types';
import {
  X,
  Plus,
  Trash2,
  FileDown,
  Mail,
  MessageSquare,
  CreditCard,
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Building2,
  ExternalLink,
  Calendar,
  Layers,
  ArrowRight,
  Download,
} from 'lucide-react';

// ==========================================
// 1. CREATE / EDIT INVOICE MODAL
// ==========================================
interface CreateEditInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  clients: Client[];
  editInvoice?: Invoice | null;
}

export const CreateEditInvoiceModal: React.FC<CreateEditInvoiceModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  clients,
  editInvoice,
}) => {
  const [clientId, setClientId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [templateName, setTemplateName] = useState('PREMIUM_BUSINESS');
  const [isInterState, setIsInterState] = useState(false);
  const [discount, setDiscount] = useState(0);
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState(
    '1. Payment is due within 15 days of invoice date.\n2. Invoices are subject to reverse charge: No.\n3. Bank details for RTGS/NEFT/UPI are mentioned on the invoice.\n4. Interest @ 18% p.a. will be charged on delayed payments.'
  );
  const [items, setItems] = useState<InvoiceItem[]>([
    {
      description: 'Design & Engineering of Enterprise Software Solution',
      hsnSac: '998313',
      quantity: 1,
      unitPrice: 50000,
      amount: 50000,
    },
  ]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (editInvoice) {
      setClientId(editInvoice.clientId);
      setDueDate(editInvoice.dueDate ? editInvoice.dueDate.slice(0, 10) : '');
      setInvoiceDate(editInvoice.invoiceDate ? editInvoice.invoiceDate.slice(0, 10) : new Date().toISOString().slice(0, 10));
      setTemplateName(editInvoice.templateName || 'PREMIUM_BUSINESS');
      setIsInterState(editInvoice.isInterState || false);
      setDiscount(editInvoice.discount || 0);
      setItems(
        editInvoice.items?.length
          ? editInvoice.items.map((it) => ({
              description: it.description,
              hsnSac: it.hsnSac || '998313',
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              amount: it.amount,
            }))
          : [{ description: 'Software Services', hsnSac: '998313', quantity: 1, unitPrice: 0, amount: 0 }]
      );
    } else {
      const d = new Date();
      d.setDate(d.getDate() + 15);
      setDueDate(d.toISOString().slice(0, 10));
      setInvoiceDate(new Date().toISOString().slice(0, 10));
      setItems([
        {
          description: 'Design & Engineering of Enterprise Software Solution',
          hsnSac: '998313',
          quantity: 1,
          unitPrice: 50000,
          amount: 50000,
        },
      ]);
      setDiscount(0);
      setClientId('');
    }
  }, [editInvoice, isOpen]);

  // When client changes, check if client's GSTIN / State indicates Inter-state
  const handleClientChange = (selectedClientId: string) => {
    setClientId(selectedClientId);
    const selected = clients.find((c) => c.id === selectedClientId);
    if (selected?.gstin) {
      // If GSTIN does NOT start with 27 (Maharashtra), it's inter-state
      const stateCode = selected.gstin.slice(0, 2);
      setIsInterState(stateCode !== '27');
    }
  };

  const addItem = () => {
    setItems([...items, { description: '', hsnSac: '998313', quantity: 1, unitPrice: 0, amount: 0 }]);
  };

  const removeItem = (idx: number) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== idx));
    }
  };

  const updateItem = (index: number, field: string, val: any) => {
    const updated = [...items];
    const item = { ...updated[index], [field]: val };
    const qty = field === 'quantity' ? parseInt(val, 10) || 1 : item.quantity;
    const price = field === 'unitPrice' ? parseFloat(val) || 0 : item.unitPrice;
    item.amount = qty * price;
    updated[index] = item;
    setItems(updated);
  };

  const rawSubtotal = items.reduce((acc, it) => acc + (it.amount || 0), 0);
  const taxableAmount = Math.max(0, rawSubtotal - Number(discount || 0));
  const tax = (taxableAmount * 18) / 100;
  const grandTotal = Math.round((taxableAmount + tax) * 100) / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      alert('Please select a client account');
      return;
    }
    setSubmitting(true);
    try {
      if (editInvoice) {
        await api.put(`/finance/invoices/${editInvoice.id}`, {
          dueDate,
          items,
          discount: Number(discount) || 0,
          isInterState,
          templateName,
          notes,
          terms,
        });
        alert('Tax Invoice updated successfully!');
      } else {
        await api.post('/finance/invoices', {
          clientId,
          dueDate,
          invoiceDate,
          items,
          discount: Number(discount) || 0,
          isInterState,
          templateName,
          notes,
          terms,
        });
        alert('Tax Invoice issued successfully!');
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to save tax invoice');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-6 shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              {editInvoice ? `Edit Tax Invoice (${editInvoice.invoiceId})` : 'Issue Official GST Tax Invoice'}
            </h3>
            <p className="text-xs text-slate-500">
              SAC Code 998313, 18% GST (CGST+SGST / IGST), QR scan-to-pay, and digital certification
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Billed Client Account *</label>
              <select
                required
                disabled={!!editInvoice}
                value={clientId}
                onChange={(e) => handleClientChange(e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 disabled:bg-slate-100"
              >
                <option value="">Choose Client...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName} {c.gstin ? `(GSTIN: ${c.gstin})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Date</label>
              <input
                type="date"
                required
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Due Date *</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice PDF Template</label>
              <select
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 bg-white"
              >
                <option value="PREMIUM_BUSINESS">Premium Business (Official Brand Navy)</option>
                <option value="MODERN_CORPORATE">Modern Corporate (Sleek Minimal Slate)</option>
                <option value="MINIMAL_PROFESSIONAL">Minimal Professional (High Density)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Discount (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)}
                placeholder="0.00"
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 bg-white font-mono"
              />
            </div>

            <div className="flex items-center pt-5">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isInterState}
                  onChange={(e) => setIsInterState(e.target.checked)}
                  className="rounded text-brand-600 focus:ring-0 w-4 h-4"
                />
                <span>Inter-State Supply (18% IGST)</span>
              </label>
            </div>
          </div>

          {/* Line Items */}
          <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/50 space-y-2">
            <div className="flex items-center justify-between mb-1">
              <h4 className="text-xs font-bold text-slate-800">Billed Services & SAC / HSN Breakdown</h4>
              <button
                type="button"
                onClick={addItem}
                className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Item</span>
              </button>
            </div>

            {items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-lg border border-slate-200">
                <div className="col-span-5">
                  <label className="text-[10px] text-slate-400 block mb-0.5">Item / Service Description</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Cloud API Microservices Architecture"
                    value={item.description}
                    onChange={(e) => updateItem(idx, 'description', e.target.value)}
                    className="w-full p-1.5 text-xs border border-slate-200 rounded-md font-semibold"
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-[10px] text-slate-400 block mb-0.5 text-center">SAC Code</label>
                  <input
                    type="text"
                    placeholder="998313"
                    value={item.hsnSac}
                    onChange={(e) => updateItem(idx, 'hsnSac', e.target.value)}
                    className="w-full p-1.5 text-xs border border-slate-200 rounded-md text-center font-mono font-bold"
                  />
                </div>
                <div className="col-span-1">
                  <label className="text-[10px] text-slate-400 block mb-0.5 text-center">Qty</label>
                  <input
                    type="number"
                    min="1"
                    value={item.quantity}
                    onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                    className="w-full p-1.5 text-xs border border-slate-200 rounded-md text-center font-mono font-bold"
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-[10px] text-slate-400 block mb-0.5 text-right">Unit Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.unitPrice}
                    onChange={(e) => updateItem(idx, 'unitPrice', e.target.value)}
                    className="w-full p-1.5 text-xs border border-slate-200 rounded-md text-right font-mono"
                  />
                </div>
                <div className="col-span-1 text-right font-bold text-xs font-mono text-slate-800 pt-3">
                  ₹{(item.amount || 0).toLocaleString('en-IN')}
                </div>
                <div className="col-span-1 text-center pt-3">
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    disabled={items.length <= 1}
                    className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Tax & Total Calculation */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">Terms & Conditions</label>
              <textarea
                rows={4}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                className="w-full p-2 text-[11px] border border-slate-200 rounded-lg focus:border-brand-500 font-mono text-slate-600"
              />
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-2">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal (Items):</span>
                <span className="font-mono font-semibold">₹{rawSubtotal.toLocaleString('en-IN')}</span>
              </div>
              {Number(discount) > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Discount:</span>
                  <span className="font-mono font-semibold">-₹{Number(discount).toLocaleString('en-IN')}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-700 font-semibold border-t border-slate-200 pt-1">
                <span>Taxable Value:</span>
                <span className="font-mono">₹{taxableAmount.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>{isInterState ? 'IGST (18%):' : 'CGST (9%) + SGST (9%):'}</span>
                <span className="font-mono">₹{tax.toLocaleString('en-IN')}</span>
              </div>
              <div className="pt-2 border-t border-slate-300 flex justify-between font-extrabold text-sm text-slate-900">
                <span>Total Invoice Amount:</span>
                <span className="font-mono text-brand-700">₹{grandTotal.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-sm disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editInvoice ? 'Update Invoice' : 'Issue Tax Invoice'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 2. VIEW INVOICE MODAL (TABS: OVERVIEW, PAYMENTS, ADJUSTMENTS, REMINDERS)
// ==========================================
interface ViewInvoiceModalProps {
  invoice: Invoice | null;
  onClose: () => void;
  onRefresh: () => void;
  onRecordPayment: (inv: Invoice) => void;
  onCreditDebitNote: (inv: Invoice) => void;
  onSendReminder: (inv: Invoice) => void;
}

export const ViewInvoiceModal: React.FC<ViewInvoiceModalProps> = ({
  invoice,
  onClose,
  onRefresh,
  onRecordPayment,
  onCreditDebitNote,
  onSendReminder,
}) => {
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'PAYMENTS' | 'ADJUSTMENTS' | 'REMINDERS'>('OVERVIEW');
  const [detailedInvoice, setDetailedInvoice] = useState<Invoice | null>(invoice);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (invoice?.id) {
      setLoading(true);
      api
        .get(`/finance/invoices/${invoice.id}`)
        .then((res) => {
          setDetailedInvoice(res.data.data);
        })
        .catch(console.error)
        .finally(() => setLoading(false));
    }
  }, [invoice]);

  if (!invoice || !detailedInvoice) return null;

  const inv = detailedInvoice;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-extrabold text-slate-900 font-mono">{inv.invoiceId}</h3>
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
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Client: <strong>{inv.client?.companyName}</strong> • Due:{' '}
              {new Date(inv.dueDate).toLocaleDateString()}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  await downloadAuthenticatedPdf(
                    `/finance/invoices/${inv.id}/generate-pdf`,
                    `${inv.invoiceId}.pdf`,
                    'post'
                  );
                } catch (err: any) {
                  alert(err?.message || 'Failed to download PDF');
                }
              }}
              className="px-3 py-1.5 bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 rounded-lg text-xs font-bold flex items-center gap-1"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-700 p-1">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 border-b border-slate-200 mt-4 mb-4 text-xs font-bold">
          <button
            onClick={() => setActiveTab('OVERVIEW')}
            className={`px-3.5 py-2 border-b-2 transition ${
              activeTab === 'OVERVIEW'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Invoice Overview & Items
          </button>
          <button
            onClick={() => setActiveTab('PAYMENTS')}
            className={`px-3.5 py-2 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'PAYMENTS'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>Payment History</span>
            <span className="px-1.5 py-0.2 bg-slate-100 text-slate-700 rounded-full text-[10px]">
              {inv.payments?.length || 0}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('ADJUSTMENTS')}
            className={`px-3.5 py-2 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'ADJUSTMENTS'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>Credit & Debit Notes</span>
            <span className="px-1.5 py-0.2 bg-slate-100 text-slate-700 rounded-full text-[10px]">
              {inv.adjustments?.length || 0}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('REMINDERS')}
            className={`px-3.5 py-2 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'REMINDERS'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>Payment Reminders</span>
            <span className="px-1.5 py-0.2 bg-slate-100 text-slate-700 rounded-full text-[10px]">
              {inv.reminders?.length || 0}
            </span>
          </button>
        </div>

        {/* Tab 1: Overview */}
        {activeTab === 'OVERVIEW' && (
          <div className="space-y-4 text-xs">
            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200 text-center">
              <div>
                <p className="text-[10px] text-slate-400 font-bold uppercase">Total Amount</p>
                <p className="text-sm font-extrabold text-slate-900 font-mono">
                  ₹{Number(inv.totalAmount).toLocaleString('en-IN')}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 font-bold uppercase">Paid Received</p>
                <p className="text-sm font-extrabold text-emerald-600 font-mono">
                  ₹{Number(inv.paidAmount).toLocaleString('en-IN')}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 font-bold uppercase">Balance Due</p>
                <p className="text-sm font-extrabold text-rose-600 font-mono">
                  ₹{Number(inv.balanceAmount).toLocaleString('en-IN')}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 font-bold uppercase">GST Tax Type</p>
                <p className="text-xs font-bold text-slate-700">
                  {inv.isInterState ? 'IGST (18%)' : 'CGST (9%) + SGST (9%)'}
                </p>
              </div>
            </div>

            {/* Client & Bank Details */}
            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 rounded-xl border border-slate-200 space-y-1">
                <p className="font-bold text-slate-800">Billed Recipient:</p>
                <p className="text-slate-700 font-semibold">{inv.client?.companyName}</p>
                <p className="text-slate-500">Contact: {inv.client?.contactPerson} ({inv.client?.phone})</p>
                <p className="text-slate-500">Email: {inv.client?.email}</p>
                <p className="text-slate-500 font-mono">GSTIN: {inv.client?.gstin || 'Unregistered'}</p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 space-y-1 bg-slate-50/50">
                <p className="font-bold text-slate-800">CodesSeven Settlement Bank:</p>
                <p className="text-slate-700 font-medium">HDFC Bank Ltd, Kothrud Branch, Pune</p>
                <p className="text-slate-500 font-mono">A/C: 50200088921455 • IFSC: HDFC0000149</p>
                <p className="text-slate-500 font-mono">UPI ID: codesseven@hdfcbank</p>
                <p className="text-slate-500 font-mono">CodesSeven GSTIN: 27ABCDE1234F1Z5</p>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left">
                <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase font-bold">
                  <tr>
                    <th className="py-2 px-3">Description</th>
                    <th className="py-2 px-2 text-center">SAC Code</th>
                    <th className="py-2 px-2 text-center">Qty</th>
                    <th className="py-2 px-2 text-right">Unit Price</th>
                    <th className="py-2 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {inv.items?.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/60">
                      <td className="py-2 px-3 font-semibold text-slate-800">{item.description}</td>
                      <td className="py-2 px-2 text-center font-mono text-slate-500">{item.hsnSac || '998313'}</td>
                      <td className="py-2 px-2 text-center font-mono">{item.quantity}</td>
                      <td className="py-2 px-2 text-right font-mono">₹{Number(item.unitPrice).toLocaleString('en-IN')}</td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                        ₹{Number(item.amount).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Quick Actions Footer */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              {inv.balanceAmount > 0 && (
                <button
                  onClick={() => onRecordPayment(inv)}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold flex items-center gap-1 shadow-xs"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Record Payment</span>
                </button>
              )}
              <button
                onClick={() => onCreditDebitNote(inv)}
                className="px-3.5 py-1.5 bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 rounded-lg font-bold flex items-center gap-1"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Issue Credit/Debit Note</span>
              </button>
              <button
                onClick={() => onSendReminder(inv)}
                className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-bold flex items-center gap-1"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Send Reminder</span>
              </button>
            </div>
          </div>
        )}

        {/* Tab 2: Payments */}
        {activeTab === 'PAYMENTS' && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-800">Recorded Payments & Transactions</h4>
              {inv.balanceAmount > 0 && (
                <button
                  onClick={() => onRecordPayment(inv)}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Record New Payment</span>
                </button>
              )}
            </div>

            {(!inv.payments || inv.payments.length === 0) ? (
              <div className="py-12 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
                No payments recorded for this invoice yet.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase font-bold">
                    <tr>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Payment Method</th>
                      <th className="py-2.5 px-3">Bank UTR / Reference</th>
                      <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inv.payments.map((p, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 text-slate-600">
                          {p.paymentDate ? new Date(p.paymentDate).toLocaleDateString() : '—'}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md font-mono text-[10px]">
                            {p.paymentMode}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-brand-700">{p.transactionId || '—'}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600">
                          ₹{Number(p.amount).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Adjustments (Credit & Debit Notes) */}
        {activeTab === 'ADJUSTMENTS' && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-800">Issued Credit & Debit Notes</h4>
              <button
                onClick={() => onCreditDebitNote(inv)}
                className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-lg font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Issue Adjustment Note</span>
              </button>
            </div>

            {(!inv.adjustments || inv.adjustments.length === 0) ? (
              <div className="py-12 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
                No credit notes or debit notes issued against this invoice.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase font-bold">
                    <tr>
                      <th className="py-2.5 px-3">Note #</th>
                      <th className="py-2.5 px-2">Type</th>
                      <th className="py-2.5 px-3">Reason</th>
                      <th className="py-2.5 px-2 text-right">Taxable</th>
                      <th className="py-2.5 px-2 text-right">GST</th>
                      <th className="py-2.5 px-3 text-right">Total (₹)</th>
                      <th className="py-2.5 px-2 text-center">PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inv.adjustments.map((adj, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 font-mono font-bold text-brand-700">{adj.noteNumber}</td>
                        <td className="py-2.5 px-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              adj.noteType === 'CREDIT_NOTE'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {adj.noteType === 'CREDIT_NOTE' ? 'Credit Note' : 'Debit Note'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 max-w-xs truncate" title={adj.reason}>
                          {adj.reason}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono">
                          ₹{Number(adj.amount).toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono text-slate-500">
                          ₹{(Number(adj.cgst) + Number(adj.sgst) + Number(adj.igst)).toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                          ₹{Number(adj.totalAmount).toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          {adj.pdfPath ? (
                            <button
                              type="button"
                              onClick={async () => {
                                const file = adj.pdfPath!.split(/[\\/]/).pop()!;
                                try {
                                  await downloadAuthenticatedPdf(
                                    `/finance/adjustments/download/${file}`,
                                    file,
                                    'get'
                                  );
                                } catch (err: any) {
                                  alert(err?.message || 'Failed to download adjustment PDF');
                                }
                              }}
                              className="p-1 text-brand-600 hover:text-brand-800"
                              title="Download PDF"
                            >
                              <FileDown className="w-4 h-4 inline" />
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Reminders */}
        {activeTab === 'REMINDERS' && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-800">Dispatched Reminders & Communication Log</h4>
              <button
                onClick={() => onSendReminder(inv)}
                className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-lg font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Send Reminder Now</span>
              </button>
            </div>

            {(!inv.reminders || inv.reminders.length === 0) ? (
              <div className="py-12 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
                No payment reminders dispatched for this invoice.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase font-bold">
                    <tr>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-2">Channel</th>
                      <th className="py-2.5 px-3">Recipient</th>
                      <th className="py-2.5 px-2">Type</th>
                      <th className="py-2.5 px-2">Delivery Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inv.reminders.map((rem, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 text-slate-600">
                          {rem.sentAt ? new Date(rem.sentAt).toLocaleString() : '—'}
                        </td>
                        <td className="py-2.5 px-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              rem.channel === 'WHATSAPP'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {rem.channel}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-700">{rem.recipient}</td>
                        <td className="py-2.5 px-2 text-slate-600">{rem.reminderType}</td>
                        <td className="py-2.5 px-2">
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-800 rounded-full font-bold text-[10px]">
                            {rem.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// ==========================================
// 3. RECORD PAYMENT MODAL (ADVANCE & PARTIAL)
// ==========================================
interface RecordPaymentModalProps {
  invoice: Invoice | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const RecordPaymentModal: React.FC<RecordPaymentModalProps> = ({ invoice, onClose, onSuccess }) => {
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('BANK_TRANSFER');
  const [transactionId, setTransactionId] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (invoice) {
      setAmount(String(invoice.balanceAmount));
      setPaymentDate(new Date().toISOString().slice(0, 10));
      setTransactionId('');
      setNotes('');
    }
  }, [invoice]);

  if (!invoice) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post(`/finance/invoices/${invoice.id}/payments`, {
        amount: parseFloat(amount),
        method: paymentMode,
        utrNumber: transactionId,
        paymentDate,
        notes,
      });
      alert('Payment recorded and reconciled successfully!');
      onSuccess();
      onClose();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200">
        <h3 className="text-base font-extrabold text-slate-900 mb-1">Record Verified Payment</h3>
        <p className="text-xs text-slate-500 mb-4">
          Invoice <strong>{invoice.invoiceId}</strong> • Balance Due: ₹
          {Number(invoice.balanceAmount).toLocaleString('en-IN')}
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Amount (₹) *</label>
            <input
              type="number"
              step="0.01"
              max={invoice.balanceAmount}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-bold font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Mode</label>
            <select
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value)}
              className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
            >
              <option value="BANK_TRANSFER">Direct Bank Transfer (NEFT / RTGS / IMPS)</option>
              <option value="UPI">UPI Transfer</option>
              <option value="CHEQUE">Cheque</option>
              <option value="CASH">Cash</option>
              <option value="ONLINE_GATEWAY">Payment Gateway</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Date</label>
            <input
              type="date"
              required
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Bank UTR / Transaction Reference *</label>
            <input
              type="text"
              required
              value={transactionId}
              onChange={(e) => setTransactionId(e.target.value)}
              placeholder="e.g. HDFC2026112899120"
              className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks / Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional payment notes"
              className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-sm disabled:opacity-50"
            >
              {submitting ? 'Recording...' : 'Confirm Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 4. CREDIT NOTE & DEBIT NOTE MODAL
// ==========================================
interface CreditDebitNoteModalProps {
  invoice: Invoice | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const CreditDebitNoteModal: React.FC<CreditDebitNoteModalProps> = ({ invoice, onClose, onSuccess }) => {
  const [noteType, setNoteType] = useState<'CREDIT_NOTE' | 'DEBIT_NOTE'>('CREDIT_NOTE');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('Service adjustment / Post-invoice discount');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!invoice) return null;

  const taxRate = invoice.taxRate || 18;
  const taxable = parseFloat(amount) || 0;
  const totalTax = (taxable * taxRate) / 100;
  const grandTotal = Math.round((taxable + totalTax) * 100) / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taxable || taxable <= 0) {
      alert('Please enter a valid adjustment amount');
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/finance/invoices/${invoice.id}/adjustments`, {
        noteType,
        amount: taxable,
        taxRate,
        reason,
        notes,
      });
      alert(`${noteType === 'CREDIT_NOTE' ? 'Credit Note' : 'Debit Note'} issued successfully!`);
      onSuccess();
      onClose();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to issue adjustment note');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
        <h3 className="text-base font-extrabold text-slate-900 mb-1">Issue Adjustment Note (GST)</h3>
        <p className="text-xs text-slate-500 mb-4">
          Linked to Invoice <strong>{invoice.invoiceId}</strong> • Client: {invoice.client?.companyName}
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Adjustment Type *</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNoteType('CREDIT_NOTE')}
                className={`p-2 rounded-xl border text-xs font-bold text-center ${
                  noteType === 'CREDIT_NOTE'
                    ? 'bg-rose-50 border-rose-500 text-rose-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                Credit Note (Reduces Due)
              </button>
              <button
                type="button"
                onClick={() => setNoteType('DEBIT_NOTE')}
                className={`p-2 rounded-xl border text-xs font-bold text-center ${
                  noteType === 'DEBIT_NOTE'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                Debit Note (Adds Due)
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Taxable Adjustment Amount (₹) *</label>
            <input
              type="number"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-bold font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason for Adjustment *</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
            >
              <option value="Service adjustment / Post-invoice discount">Service adjustment / Post-invoice discount</option>
              <option value="Correction in invoice value / calculation">Correction in invoice value / calculation</option>
              <option value="Milestone cancellation / scope reduction">Milestone cancellation / scope reduction</option>
              <option value="Additional service rendered / scope addition">Additional service rendered / scope addition</option>
              <option value="Other agreed commercial concession">Other agreed commercial concession</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Additional Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. As discussed on client call 28 Nov"
              className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
            />
          </div>

          {/* Tax breakdown summary */}
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-1">
            <div className="flex justify-between text-slate-600">
              <span>Taxable Value:</span>
              <span className="font-mono">₹{taxable.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>GST ({taxRate}%):</span>
              <span className="font-mono">₹{totalTax.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between font-extrabold text-slate-900 pt-1 border-t border-slate-200">
              <span>Total Note Value:</span>
              <span className="font-mono text-brand-700">₹{grandTotal.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-4 py-1.5 text-white text-xs font-bold rounded-lg shadow-sm disabled:opacity-50 ${
                noteType === 'CREDIT_NOTE' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {submitting ? 'Generating...' : `Issue ${noteType === 'CREDIT_NOTE' ? 'Credit Note' : 'Debit Note'}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 5. SEND REMINDER MODAL (EMAIL & WHATSAPP)
// ==========================================
interface SendReminderModalProps {
  invoice: Invoice | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const SendReminderModal: React.FC<SendReminderModalProps> = ({ invoice, onClose, onSuccess }) => {
  const [channel, setChannel] = useState<'EMAIL' | 'WHATSAPP'>('EMAIL');
  const [reminderType, setReminderType] = useState('DUE_DATE_UPCOMING');
  const [recipient, setRecipient] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (invoice) {
      if (channel === 'EMAIL') {
        setRecipient(invoice.client?.email || '');
      } else {
        setRecipient(invoice.client?.phone || '');
      }

      const due = new Date(invoice.dueDate).toLocaleDateString();
      const bal = Number(invoice.balanceAmount).toLocaleString('en-IN');
      const text = `Dear ${invoice.client?.contactPerson || 'Client'},\nThis is a polite reminder from CodesSeven regarding Tax Invoice ${invoice.invoiceId} dated ${due}. An outstanding balance of ₹${bal} is due. Please settle the dues to avoid service interruption.\nThank you!`;
      setMessage(text);
    }
  }, [invoice, channel]);

  if (!invoice) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      await api.post(`/finance/invoices/${invoice.id}/reminders`, {
        channel,
        reminderType,
        recipient,
        message,
      });
      alert(`Reminder dispatched successfully via ${channel}!`);
      onSuccess();
      onClose();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to dispatch reminder');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
        <h3 className="text-base font-extrabold text-slate-900 mb-1">Dispatch Payment Reminder</h3>
        <p className="text-xs text-slate-500 mb-4">
          Invoice <strong>{invoice.invoiceId}</strong> • Balance Due: ₹
          {Number(invoice.balanceAmount).toLocaleString('en-IN')}
        </p>

        <form onSubmit={handleSend} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Channel</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setChannel('EMAIL')}
                className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                  channel === 'EMAIL' ? 'bg-brand-50 border-brand-500 text-brand-700' : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <Mail className="w-4 h-4" />
                <span>Email Reminder</span>
              </button>
              <button
                type="button"
                onClick={() => setChannel('WHATSAPP')}
                className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                  channel === 'WHATSAPP' ? 'bg-emerald-50 border-emerald-500 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
                <span>WhatsApp Cloud</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reminder Category</label>
            <select
              value={reminderType}
              onChange={(e) => setReminderType(e.target.value)}
              className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
            >
              <option value="DUE_DATE_UPCOMING">Upcoming Due Date Notice</option>
              <option value="OVERDUE_ALERT">Urgent Overdue Alert</option>
              <option value="SETTLEMENT_FOLLOWUP">Monthly Settlement Follow-up</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Recipient {channel === 'EMAIL' ? 'Email Address' : 'WhatsApp Phone Number'} *
            </label>
            <input
              type={channel === 'EMAIL' ? 'email' : 'text'}
              required
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Message Preview</label>
            <textarea
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 text-slate-700"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-sm disabled:opacity-50"
            >
              {sending ? 'Dispatching...' : 'Dispatch Reminder'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 6. GST REPORTING MODAL (GSTR-1 & GSTR-3B)
// ==========================================
interface GSTReportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GSTReportModal: React.FC<GSTReportModalProps> = ({ isOpen, onClose }) => {
  const [data, setData] = useState<GSTReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'SUMMARY' | 'B2B' | 'ADJUSTMENTS' | 'HSN'>('SUMMARY');

  useEffect(() => {
    if (isOpen) {
      setLoading(true);
      api
        .get('/finance/gst-report')
        .then((res) => setData(res.data.data))
        .catch(console.error)
        .finally(() => setLoading(false));
    }
  }, [isOpen]);

  const handleExportCSV = () => {
    window.open(`${api.defaults.baseURL || ''}/finance/gst-report?format=csv`, '_blank');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 flex flex-col">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">GST Compliance & Tax Reporting</h3>
            <p className="text-xs text-slate-500">
              GSTR-1 (B2B Outward Supplies) & GSTR-3B Tax Summary for CodesSeven Technologies
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCSV}
              className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export GSTR CSV</span>
            </button>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-700 p-1">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 border-b border-slate-200 mt-4 mb-4 text-xs font-bold">
          <button
            onClick={() => setActiveTab('SUMMARY')}
            className={`px-3 py-2 border-b-2 transition ${
              activeTab === 'SUMMARY'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            GSTR-3B Tax Summary
          </button>
          <button
            onClick={() => setActiveTab('B2B')}
            className={`px-3 py-2 border-b-2 transition ${
              activeTab === 'B2B'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            B2B Invoices (Table 4A)
          </button>
          <button
            onClick={() => setActiveTab('ADJUSTMENTS')}
            className={`px-3 py-2 border-b-2 transition ${
              activeTab === 'ADJUSTMENTS'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Credit / Debit Notes (Table 9B)
          </button>
          <button
            onClick={() => setActiveTab('HSN')}
            className={`px-3 py-2 border-b-2 transition ${
              activeTab === 'HSN'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            HSN/SAC Summary (Table 12)
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center text-slate-400">Loading GST compliance records...</div>
        ) : !data ? (
          <div className="py-16 text-center text-slate-400">No GST data available.</div>
        ) : (
          <div className="space-y-4 text-xs">
            {activeTab === 'SUMMARY' && (
              <div className="space-y-4">
                <div className="grid grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-center">
                  <div>
                    <p className="text-[10px] text-slate-400 font-bold uppercase">Total Invoices</p>
                    <p className="text-base font-extrabold text-slate-900 font-mono">
                      {data.summary.totalInvoices}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400 font-bold uppercase">Taxable Turnover</p>
                    <p className="text-base font-extrabold text-slate-900 font-mono">
                      ₹{data.summary.totalTaxableValue.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400 font-bold uppercase">Total GST Output</p>
                    <p className="text-base font-extrabold text-brand-600 font-mono">
                      ₹{data.summary.totalGST.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400 font-bold uppercase">Total Gross Value</p>
                    <p className="text-base font-extrabold text-emerald-600 font-mono">
                      ₹{data.summary.totalInvoiceValue.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-4 space-y-2 bg-white">
                  <h4 className="font-bold text-slate-800 text-sm">Output Tax Breakdown (GSTR-3B Table 3.1)</h4>
                  <div className="grid grid-cols-3 gap-3 pt-2">
                    <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                      <p className="text-[10px] text-blue-700 font-bold uppercase">Central Tax (CGST 9%)</p>
                      <p className="text-sm font-extrabold text-blue-900 font-mono mt-1">
                        ₹{data.summary.totalCGST.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                      <p className="text-[10px] text-emerald-700 font-bold uppercase">State Tax (SGST 9%)</p>
                      <p className="text-sm font-extrabold text-emerald-900 font-mono mt-1">
                        ₹{data.summary.totalSGST.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="p-3 bg-purple-50 border border-purple-200 rounded-lg">
                      <p className="text-[10px] text-purple-700 font-bold uppercase">Integrated Tax (IGST 18%)</p>
                      <p className="text-sm font-extrabold text-purple-900 font-mono mt-1">
                        ₹{data.summary.totalIGST.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'B2B' && (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase font-bold">
                    <tr>
                      <th className="py-2.5 px-3">GSTIN</th>
                      <th className="py-2.5 px-3">Client</th>
                      <th className="py-2.5 px-3">Invoice #</th>
                      <th className="py-2.5 px-2">Date</th>
                      <th className="py-2.5 px-2 text-right">Taxable</th>
                      <th className="py-2.5 px-2 text-right">CGST</th>
                      <th className="py-2.5 px-2 text-right">SGST</th>
                      <th className="py-2.5 px-2 text-right">IGST</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.b2bInvoices.map((inv, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-2 px-3 font-mono text-slate-700">{inv.gstin}</td>
                        <td className="py-2 px-3 font-semibold text-slate-900 truncate max-w-xs">{inv.companyName}</td>
                        <td className="py-2 px-3 font-mono font-bold text-brand-700">{inv.invoiceId}</td>
                        <td className="py-2 px-2 text-slate-500">{new Date(inv.invoiceDate).toLocaleDateString()}</td>
                        <td className="py-2 px-2 text-right font-mono">₹{inv.taxableValue.toLocaleString('en-IN')}</td>
                        <td className="py-2 px-2 text-right font-mono text-slate-600">₹{inv.cgst.toLocaleString('en-IN')}</td>
                        <td className="py-2 px-2 text-right font-mono text-slate-600">₹{inv.sgst.toLocaleString('en-IN')}</td>
                        <td className="py-2 px-2 text-right font-mono text-slate-600">₹{inv.igst.toLocaleString('en-IN')}</td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                          ₹{inv.totalAmount.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === 'ADJUSTMENTS' && (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase font-bold">
                    <tr>
                      <th className="py-2.5 px-3">Note #</th>
                      <th className="py-2.5 px-2">Type</th>
                      <th className="py-2.5 px-3">Orig Invoice #</th>
                      <th className="py-2.5 px-3">Client</th>
                      <th className="py-2.5 px-2 text-right">Taxable</th>
                      <th className="py-2.5 px-2 text-right">GST</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.creditDebitNotes.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400">
                          No credit or debit notes issued this period.
                        </td>
                      </tr>
                    ) : (
                      data.creditDebitNotes.map((adj, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/50">
                          <td className="py-2 px-3 font-mono font-bold text-brand-700">{adj.noteNumber}</td>
                          <td className="py-2 px-2 font-bold text-[10px]">{adj.noteType}</td>
                          <td className="py-2 px-3 font-mono text-slate-600">{adj.invoice?.invoiceId}</td>
                          <td className="py-2 px-3 text-slate-800">{adj.client?.companyName}</td>
                          <td className="py-2 px-2 text-right font-mono">₹{adj.amount.toLocaleString('en-IN')}</td>
                          <td className="py-2 px-2 text-right font-mono text-slate-600">
                            ₹{(adj.cgst + adj.sgst + adj.igst).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                            ₹{adj.totalAmount.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === 'HSN' && (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase font-bold">
                    <tr>
                      <th className="py-2.5 px-3">SAC / HSN Code</th>
                      <th className="py-2.5 px-3">Service Description</th>
                      <th className="py-2.5 px-2 text-center">UQC</th>
                      <th className="py-2.5 px-2 text-center">Total Qty</th>
                      <th className="py-2.5 px-3 text-right">Taxable Turnover (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.hsnSummary.map((h, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 font-mono font-bold text-brand-700">{h.hsnSac}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{h.description}</td>
                        <td className="py-2.5 px-2 text-center font-mono text-slate-500">OTH</td>
                        <td className="py-2.5 px-2 text-center font-mono font-bold">{h.totalQuantity}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                          ₹{h.taxableValue.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// ==========================================
// 7. RECURRING INVOICES MODAL
// ==========================================
interface RecurringInvoicesModalProps {
  isOpen: boolean;
  onClose: () => void;
  clients: Client[];
}

export const RecurringInvoicesModal: React.FC<RecurringInvoicesModalProps> = ({ isOpen, onClose, clients }) => {
  const [profiles, setProfiles] = useState<RecurringInvoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  // New Profile Form
  const [title, setTitle] = useState('');
  const [clientId, setClientId] = useState('');
  const [frequency, setFrequency] = useState<'MONTHLY' | 'WEEKLY' | 'QUARTERLY' | 'YEARLY'>('MONTHLY');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState('25000');
  const [description, setDescription] = useState('Monthly Cloud Software Support & Retainer');

  const fetchProfiles = async () => {
    setLoading(true);
    try {
      const res = await api.get('/finance/recurring');
      setProfiles(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchProfiles();
    }
  }, [isOpen]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const subtotal = parseFloat(amount) || 0;
      await api.post('/finance/recurring', {
        title,
        clientId,
        frequency,
        startDate,
        items: [{ description, hsnSac: '998313', quantity: 1, unitPrice: subtotal, amount: subtotal }],
        isInterState: false,
      });
      alert('Recurring billing schedule created successfully!');
      setIsCreating(false);
      fetchProfiles();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to create recurring profile');
    }
  };

  const handleToggle = async (id: string) => {
    try {
      await api.patch(`/finance/recurring/${id}/toggle`);
      fetchProfiles();
    } catch (err) {
      console.error(err);
    }
  };

  const handleGenerateNow = async (id: string) => {
    try {
      const res = await api.post(`/finance/recurring/${id}/generate`);
      alert(`New tax invoice generated: ${res.data.data?.invoiceId}`);
      fetchProfiles();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to generate recurring invoice');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 flex flex-col">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Recurring Automated Invoices</h3>
            <p className="text-xs text-slate-500">
              Schedule weekly, monthly, quarterly and annual subscription & retainer billing
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!isCreating && (
              <button
                onClick={() => setIsCreating(true)}
                className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Schedule</span>
              </button>
            )}
            <button onClick={onClose} className="text-slate-400 hover:text-slate-700 p-1">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {isCreating ? (
          <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
            <h4 className="font-bold text-slate-800 text-sm">Create Recurring Billing Schedule</h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Schedule Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Monthly Retainer"
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Client Account *</label>
                <select
                  required
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 bg-white"
                >
                  <option value="">Select client...</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Frequency *</label>
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as any)}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 bg-white"
                >
                  <option value="WEEKLY">Weekly</option>
                  <option value="MONTHLY">Monthly</option>
                  <option value="QUARTERLY">Quarterly (3 Months)</option>
                  <option value="YEARLY">Yearly (Annual)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date *</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Billing Amount (₹) *</label>
                <input
                  type="number"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 bg-white font-mono font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Service Description</label>
              <input
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 bg-white"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="px-3 py-1.5 border border-slate-200 text-slate-600 rounded-lg font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-lg font-bold shadow-xs"
              >
                Save Schedule
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4">
            {loading ? (
              <div className="py-12 text-center text-slate-400">Loading recurring schedules...</div>
            ) : profiles.length === 0 ? (
              <div className="py-12 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
                No recurring schedules configured yet. Click "New Schedule" above to automate subscription billing.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase font-bold">
                    <tr>
                      <th className="py-2.5 px-3">Profile #</th>
                      <th className="py-2.5 px-3">Title & Client</th>
                      <th className="py-2.5 px-2">Frequency</th>
                      <th className="py-2.5 px-2">Next Run Date</th>
                      <th className="py-2.5 px-2 text-right">Amount (₹)</th>
                      <th className="py-2.5 px-2 text-center">Status</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {profiles.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 font-mono font-bold text-brand-700">{p.profileId}</td>
                        <td className="py-2.5 px-3">
                          <p className="font-bold text-slate-900">{p.title}</p>
                          <p className="text-[10px] text-slate-500">{p.client?.companyName}</p>
                        </td>
                        <td className="py-2.5 px-2">
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md font-mono text-[10px]">
                            {p.frequency}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 font-mono text-slate-600">
                          {p.nextRunDate ? new Date(p.nextRunDate).toLocaleDateString() : '—'}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono font-bold text-slate-900">
                          ₹{Number(p.totalAmount).toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <button
                            onClick={() => handleToggle(p.id)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              p.status === 'ACTIVE'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {p.status}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            onClick={() => handleGenerateNow(p.id)}
                            className="px-2.5 py-1 bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 rounded-md font-bold text-[11px]"
                            title="Generate invoice right now"
                          >
                            Generate Now
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// ==========================================
// 8. BANK RECONCILIATION MODAL
// ==========================================
interface BankReconciliationModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoices: Invoice[];
  onSuccess: () => void;
}

export const BankReconciliationModal: React.FC<BankReconciliationModalProps> = ({
  isOpen,
  onClose,
  invoices,
  onSuccess,
}) => {
  const [transactions, setTransactions] = useState<BankTransaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [matchingTxId, setMatchingTxId] = useState<string | null>(null);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');

  const fetchTransactions = async () => {
    setLoading(true);
    try {
      const res = await api.get('/finance/reconciliation');
      setTransactions(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchTransactions();
    }
  }, [isOpen]);

  const handleMatch = async (txId: string) => {
    if (!selectedInvoiceId) {
      alert('Please select an invoice to match against');
      return;
    }
    try {
      await api.post('/finance/reconciliation/match', {
        transactionId: txId,
        invoiceId: selectedInvoiceId,
      });
      alert('Transaction successfully matched and verified with Tax Invoice!');
      setMatchingTxId(null);
      setSelectedInvoiceId('');
      fetchTransactions();
      onSuccess();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to match transaction');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 flex flex-col">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Bank Statement Reconciliation</h3>
            <p className="text-xs text-slate-500">
              Match incoming bank credits (NEFT/RTGS/UPI/IMPS) against issued tax invoices via UTR numbers
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4">
          {loading ? (
            <div className="py-12 text-center text-slate-400">Loading bank transactions...</div>
          ) : transactions.length === 0 ? (
            <div className="py-12 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">
              No bank transactions found in statement logs.
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase font-bold">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Bank UTR / Reference</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-2 text-right">Amount (₹)</th>
                    <th className="py-2.5 px-2 text-center">Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/50">
                      <td className="py-2.5 px-3 text-slate-600 font-mono">
                        {new Date(tx.transactionDate).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-brand-700">{tx.utrNumber}</td>
                      <td className="py-2.5 px-3 text-slate-700 truncate max-w-xs">{tx.description || '—'}</td>
                      <td className="py-2.5 px-2 text-right font-mono font-bold text-emerald-600">
                        ₹{Number(tx.amount).toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            tx.matchStatus === 'MATCHED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {tx.matchStatus}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {tx.matchStatus === 'MATCHED' ? (
                          <span className="text-[10px] text-slate-500 font-mono">
                            {tx.matchedInvoice?.invoiceId || 'Reconciled'}
                          </span>
                        ) : matchingTxId === tx.id ? (
                          <div className="flex items-center gap-1 justify-end">
                            <select
                              value={selectedInvoiceId}
                              onChange={(e) => setSelectedInvoiceId(e.target.value)}
                              className="p-1 text-[11px] border border-slate-300 rounded max-w-[150px]"
                            >
                              <option value="">Select Invoice...</option>
                              {invoices
                                .filter((inv) => inv.balanceAmount > 0)
                                .map((inv) => (
                                  <option key={inv.id} value={inv.id}>
                                    {inv.invoiceId} (₹{inv.balanceAmount})
                                  </option>
                                ))}
                            </select>
                            <button
                              onClick={() => handleMatch(tx.id)}
                              className="px-2 py-1 bg-emerald-600 text-white rounded text-[11px] font-bold"
                            >
                              Match
                            </button>
                            <button
                              onClick={() => setMatchingTxId(null)}
                              className="px-1.5 py-1 text-slate-400 hover:text-slate-700"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => {
                              setMatchingTxId(tx.id);
                              setSelectedInvoiceId('');
                            }}
                            className="px-2.5 py-1 bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 rounded font-bold text-[11px]"
                          >
                            Match Invoice
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
