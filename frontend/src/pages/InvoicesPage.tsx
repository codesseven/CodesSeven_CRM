import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Invoice, Client, InvoiceItem } from '../types';
import { useAuth } from '../context/AuthContext';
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
  X,
  Mail,
  MessageSquare
} from 'lucide-react';

export const InvoicesPage: React.FC = () => {
  const { user, isAdmin, isAccounts } = useAuth();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);

  // New Invoice Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [clientId, setClientId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [isInterState, setIsInterState] = useState(false);
  const [items, setItems] = useState<InvoiceItem[]>([
    { description: 'Design & Engineering of Enterprise Software Solution', hsnSac: '998313', quantity: 1, unitPrice: 50000, amount: 50000 },
  ]);

  // Record Payment Modal
  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('BANK_TRANSFER');
  const [utrNumber, setUtrNumber] = useState('');

  // Send Modal
  const [sendItem, setSendItem] = useState<Invoice | null>(null);
  const [sendChannel, setSendChannel] = useState<'EMAIL' | 'WHATSAPP'>('EMAIL');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [isSending, setIsSending] = useState(false);

  const fetchInvoices = async () => {
    setLoading(true);
    try {
      const res = await api.get('/finance/invoices');
      setInvoices(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoices();
    api.get('/clients?limit=50').then((res) => setClients(res.data.data)).catch(() => {});
  }, []);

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

  const subtotal = items.reduce((acc, it) => acc + (it.amount || 0), 0);
  const tax = (subtotal * 18) / 100;
  const grandTotal = Math.round((subtotal + tax) * 100) / 100;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/finance/invoices', {
        clientId,
        dueDate,
        items,
        isInterState,
      });
      setIsModalOpen(false);
      fetchInvoices();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to create invoice');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payInvoice) return;

    try {
      await api.post(`/finance/invoices/${payInvoice.id}/payments`, {
        amount: payAmount,
        method: payMethod,
        utrNumber,
      });
      alert('Payment recorded and verified successfully!');
      setPayInvoice(null);
      setPayAmount('');
      setUtrNumber('');
      fetchInvoices();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to record payment');
    }
  };

  const handleGeneratePDF = async (invId: string) => {
    try {
      const res = await api.post(`/finance/invoices/${invId}/generate-pdf`);
      window.open(res.data.downloadUrl, '_blank');
      fetchInvoices();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to generate PDF');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sendItem) return;

    setIsSending(true);
    try {
      await api.post(`/finance/invoices/${sendItem.id}/send`, {
        channel: sendChannel,
        recipientEmail,
        recipientPhone,
      });
      alert(`Invoice sent via ${sendChannel}!`);
      setSendItem(null);
      fetchInvoices();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to send invoice');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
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

        {(isAdmin || isAccounts) && (
          <button
            onClick={() => {
              setIsModalOpen(true);
              const d = new Date();
              d.setDate(d.getDate() + 15);
              setDueDate(d.toISOString().slice(0, 10));
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Issue Tax Invoice</span>
          </button>
        )}
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-extrabold">
              <tr>
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Billed Client</th>
                <th className="py-3 px-4">Invoice Date</th>
                <th className="py-3 px-4">Due Date</th>
                <th className="py-3 px-4">Total Amount</th>
                <th className="py-3 px-4">Paid</th>
                <th className="py-3 px-4">Balance Due</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">Loading invoices...</td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">No invoices issued yet.</td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 px-4 font-mono font-bold text-brand-700 whitespace-nowrap">
                      {inv.invoiceId}
                    </td>

                    <td className="py-3.5 px-4">
                      <p className="font-bold text-slate-900">{inv.client?.companyName}</p>
                      <p className="text-[10px] text-slate-400">{inv.client?.contactPerson}</p>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 text-[11px]">
                      {new Date(inv.invoiceDate).toLocaleDateString()}
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 text-[11px]">
                      {new Date(inv.dueDate).toLocaleDateString()}
                    </td>

                    <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                      ₹{Number(inv.totalAmount).toLocaleString('en-IN')}
                    </td>

                    <td className="py-3.5 px-4 font-semibold text-emerald-600 whitespace-nowrap">
                      ₹{Number(inv.paidAmount).toLocaleString('en-IN')}
                    </td>

                    <td className="py-3.5 px-4 font-bold text-rose-600 whitespace-nowrap">
                      ₹{Number(inv.balanceAmount).toLocaleString('en-IN')}
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        inv.status === 'PAID'
                          ? 'bg-emerald-100 text-emerald-800'
                          : inv.status === 'PARTIALLY_PAID'
                          ? 'bg-amber-100 text-amber-800'
                          : inv.status === 'OVERDUE'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}>
                        {inv.status}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleGeneratePDF(inv.id)}
                          className="p-1.5 text-brand-600 hover:bg-brand-50 border border-brand-200 rounded-lg text-xs font-bold flex items-center gap-1"
                          title="Generate Tax Invoice PDF"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>

                        {(isAdmin || isAccounts) && inv.balanceAmount > 0 && (
                          <button
                            onClick={() => {
                              setPayInvoice(inv);
                              setPayAmount(String(inv.balanceAmount));
                            }}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-bold flex items-center gap-1"
                            title="Record Payment"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>Pay</span>
                          </button>
                        )}

                        <button
                          onClick={() => {
                            setSendItem(inv);
                            setRecipientEmail(inv.client?.email || '');
                            setRecipientPhone(inv.client?.phone || '');
                          }}
                          className="p-1.5 text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold"
                          title="Transmit to Client"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Payment Modal */}
      {payInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-extrabold text-slate-900 mb-1">Record Verified Payment</h3>
            <p className="text-xs text-slate-500 mb-4">
              Invoice <strong>{payInvoice.invoiceId}</strong> • Balance Due: ₹{Number(payInvoice.balanceAmount).toLocaleString('en-IN')}
            </p>

            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  max={payInvoice.balanceAmount}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-bold font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                >
                  <option value="BANK_TRANSFER">Direct Bank Transfer (NEFT/RTGS/IMPS)</option>
                  <option value="UPI">UPI Transfer</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="ONLINE_GATEWAY">Payment Gateway</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bank UTR / Reference Number</label>
                <input
                  type="text"
                  required
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                  placeholder="e.g. HDFC2026021899120"
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={() => setPayInvoice(null)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Confirm Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Invoice Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-extrabold text-slate-900">Issue Official GST Tax Invoice</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Billed Client Account *</label>
                  <select
                    required
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                  >
                    <option value="">Choose Client...</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>{c.companyName} ({c.clientId})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Due Date *</label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                  />
                </div>
              </div>

              {/* Items Table */}
              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/50 space-y-2">
                <div className="flex items-center justify-between mb-1">
                  <h4 className="text-xs font-bold text-slate-800">Billed Services & SAC Code</h4>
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
                      <input
                        type="text"
                        required
                        placeholder="Service description"
                        value={item.description}
                        onChange={(e) => updateItem(idx, 'description', e.target.value)}
                        className="w-full p-1.5 text-xs border border-slate-200 rounded-md font-semibold"
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        type="text"
                        placeholder="SAC"
                        value={item.hsnSac}
                        onChange={(e) => updateItem(idx, 'hsnSac', e.target.value)}
                        className="w-full p-1.5 text-xs border border-slate-200 rounded-md text-center font-mono"
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        type="number"
                        placeholder="Unit Price"
                        value={item.unitPrice}
                        onChange={(e) => updateItem(idx, 'unitPrice', e.target.value)}
                        className="w-full p-1.5 text-xs border border-slate-200 rounded-md text-right font-mono"
                      />
                    </div>
                    <div className="col-span-2 text-right font-bold text-xs font-mono text-slate-800">
                      ₹{item.amount.toLocaleString('en-IN')}
                    </div>
                    <div className="col-span-1 text-center">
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

              {/* Total Calculation */}
              <div className="grid grid-cols-2 gap-4 items-start">
                <div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isInterState}
                      onChange={(e) => setIsInterState(e.target.checked)}
                      className="rounded text-brand-600 focus:ring-0"
                    />
                    <span>Inter-State Invoice (18% IGST)</span>
                  </label>
                </div>

                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs space-y-1.5">
                  <div className="flex justify-between text-slate-600">
                    <span>Taxable Amount:</span>
                    <span className="font-mono">₹{subtotal.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>{isInterState ? 'IGST (18%):' : 'CGST (9%) + SGST (9%):'}</span>
                    <span className="font-mono">₹{tax.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-300 flex justify-between font-extrabold text-sm text-slate-900">
                    <span>Invoice Total:</span>
                    <span className="font-mono text-brand-700">₹{grandTotal.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Issue Tax Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Send Invoice Modal */}
      {sendItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-extrabold text-slate-900 mb-1">Transmit Invoice</h3>
            <p className="text-xs text-slate-500 mb-4">
              Sending Tax Invoice <strong>{sendItem.invoiceId}</strong> with payment banking details.
            </p>

            <form onSubmit={handleSend} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Channel</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSendChannel('EMAIL')}
                    className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                      sendChannel === 'EMAIL' ? 'bg-brand-50 border-brand-500 text-brand-700' : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <Mail className="w-4 h-4" />
                    <span>Email Invoice</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSendChannel('WHATSAPP')}
                    className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                      sendChannel === 'WHATSAPP' ? 'bg-emerald-50 border-emerald-500 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>WhatsApp Cloud</span>
                  </button>
                </div>
              </div>

              {sendChannel === 'EMAIL' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Recipient Email *</label>
                  <input
                    type="email"
                    required
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Recipient Phone *</label>
                  <input
                    type="text"
                    required
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    placeholder="+91 98220 12345"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={() => setSendItem(null)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSending}
                  className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-sm disabled:opacity-50"
                >
                  {isSending ? 'Sending...' : 'Transmit Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
