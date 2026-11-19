import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Quotation, Lead, Client, QuotationItem } from '../types';
import { useAuth } from '../context/AuthContext';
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
  MessageSquare
} from 'lucide-react';

export const QuotationsPage: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);

  // New Quote Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [leadId, setLeadId] = useState('');
  const [clientId, setClientId] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [isInterState, setIsInterState] = useState(false);
  const [terms, setTerms] = useState('1. 50% advance along with work order.\n2. 50% on project delivery.\n3. Validity: 15 days from issue date.');

  const [items, setItems] = useState<QuotationItem[]>([
    { title: 'Core Software Architecture & Development', description: 'End-to-end engineered software solution', quantity: 1, unitPrice: 50000, amount: 50000 },
  ]);

  // Review & Send Modals
  const [reviewItem, setReviewItem] = useState<Quotation | null>(null);
  const [reviewAction, setReviewAction] = useState<'APPROVE' | 'REJECT' | 'REQUEST_MODIFICATION'>('APPROVE');
  const [reviewComments, setReviewComments] = useState('');

  const [sendItem, setSendItem] = useState<Quotation | null>(null);
  const [sendChannel, setSendChannel] = useState<'EMAIL' | 'WHATSAPP'>('EMAIL');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [isSending, setIsSending] = useState(false);

  const fetchQuotations = async () => {
    setLoading(true);
    try {
      const res = await api.get('/quotations');
      setQuotations(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuotations();
    api.get('/leads?limit=50').then((res) => setLeads(res.data.data)).catch(() => {});
    api.get('/clients?limit=50').then((res) => setClients(res.data.data)).catch(() => {});
  }, []);

  // Calculation helpers
  const addItem = () => {
    setItems([...items, { title: '', description: '', quantity: 1, unitPrice: 0, amount: 0 }]);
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
  const discount = Math.min(subtotal, Math.max(0, parseFloat(discountAmount) || 0));
  const taxable = Math.max(0, subtotal - discount);
  const tax = (taxable * 18) / 100;
  const grandTotal = Math.round((taxable + tax) * 100) / 100;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/quotations', {
        title,
        leadId: leadId || null,
        clientId: clientId || null,
        items,
        discountAmount: discount,
        isInterState,
        termsAndConditions: terms,
      });
      setIsModalOpen(false);
      fetchQuotations();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to create quotation');
    }
  };

  const handleReviewAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewItem) return;

    try {
      await api.post(`/quotations/${reviewItem.id}/review`, {
        action: reviewAction,
        comments: reviewComments,
      });
      setReviewItem(null);
      fetchQuotations();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Review action failed');
    }
  };

  const handleGeneratePDF = async (quoteId: string) => {
    try {
      const res = await api.post(`/quotations/${quoteId}/generate-pdf`);
      window.open(res.data.downloadUrl, '_blank');
      fetchQuotations();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to generate PDF');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sendItem) return;

    setIsSending(true);
    try {
      await api.post(`/quotations/${sendItem.id}/send`, {
        channel: sendChannel,
        recipientEmail,
        recipientPhone,
      });
      alert(`Quotation successfully sent via ${sendChannel}!`);
      setSendItem(null);
      fetchQuotations();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to send quotation');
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
            <span>Quotation Automation & Calculations</span>
            <span className="text-xs bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full font-bold border border-brand-200">
              {quotations.length} Generated
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Dynamic line items, auto 18% GST (CGST/SGST/IGST), bank payment details, and PDF export
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
        >
          <Plus className="w-4 h-4" />
          <span>New Quotation</span>
        </button>
      </div>

      {/* Quotations Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-extrabold">
              <tr>
                <th className="py-3 px-4">Quote #</th>
                <th className="py-3 px-4">Subject Title</th>
                <th className="py-3 px-4">Recipient Client / Lead</th>
                <th className="py-3 px-4">Subtotal</th>
                <th className="py-3 px-4">GST (18%)</th>
                <th className="py-3 px-4">Grand Total</th>
                <th className="py-3 px-4">Approval</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">Loading quotations...</td>
                </tr>
              ) : quotations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">No quotations created yet.</td>
                </tr>
              ) : (
                quotations.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 px-4 font-mono font-bold text-brand-700 whitespace-nowrap">
                      {q.quotationId} <span className="text-[10px] text-slate-400 font-normal">v{q.version}</span>
                    </td>

                    <td className="py-3.5 px-4 font-bold text-slate-900 max-w-xs truncate">
                      {q.title}
                    </td>

                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-800">{q.client?.companyName || q.lead?.companyName || 'Valued Client'}</p>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-700">
                      ₹{Number(q.subtotal).toLocaleString('en-IN')}
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 text-[11px]">
                      {q.isInterState ? `IGST ₹${Number(q.igstAmount).toLocaleString('en-IN')}` : `CGST+SGST ₹${Number(q.cgstAmount + q.sgstAmount).toLocaleString('en-IN')}`}
                    </td>

                    <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                      ₹{Number(q.totalAmount).toLocaleString('en-IN')}
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        q.approvalStatus === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : q.approvalStatus === 'SUBMITTED'
                          ? 'bg-amber-100 text-amber-800'
                          : q.approvalStatus === 'REJECTED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}>
                        {q.approvalStatus}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleGeneratePDF(q.id)}
                          className="p-1.5 text-brand-600 hover:bg-brand-50 border border-brand-200 rounded-lg text-xs font-bold flex items-center gap-1"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>

                        {q.approvalStatus === 'DRAFT' && (
                          <button
                            onClick={async () => {
                              await api.post(`/quotations/${q.id}/submit-approval`, { comments: 'Ready for review' });
                              fetchQuotations();
                            }}
                            className="p-1.5 text-amber-600 hover:bg-amber-50 border border-amber-200 rounded-lg text-xs font-bold"
                          >
                            Submit
                          </button>
                        )}

                        {isAdmin && q.approvalStatus === 'SUBMITTED' && (
                          <button
                            onClick={() => {
                              setReviewItem(q);
                              setReviewAction('APPROVE');
                            }}
                            className="p-1.5 text-purple-600 hover:bg-purple-50 border border-purple-200 rounded-lg text-xs font-bold flex items-center gap-1"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            <span>Review</span>
                          </button>
                        )}

                        {q.approvalStatus === 'APPROVED' && (
                          <button
                            onClick={() => {
                              setSendItem(q);
                              setRecipientEmail(q.client?.contactPerson || '');
                            }}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-bold flex items-center gap-1"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Send</span>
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
      </div>

      {/* New Quotation Modal with Dynamic Line Items */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Create Itemized Quotation</h3>
                <p className="text-xs text-slate-400">GST is automatically computed under IT Software Service SAC Code 998313</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Quotation Subject Title *</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Quotation for Custom ERP & Mobile Application"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Select Client</label>
                  <select
                    value={clientId}
                    onChange={(e) => { setClientId(e.target.value); setLeadId(''); }}
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                  >
                    <option value="">Choose Client...</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>{c.companyName} ({c.clientId})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Or Select Prospect Lead</label>
                  <select
                    value={leadId}
                    onChange={(e) => { setLeadId(e.target.value); setClientId(''); }}
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                  >
                    <option value="">Choose Lead...</option>
                    {leads.map((l) => (
                      <option key={l.id} value={l.id}>{l.companyName} ({l.leadId})</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Dynamic Line Items Table */}
              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/50 space-y-2">
                <div className="flex items-center justify-between mb-1">
                  <h4 className="text-xs font-bold text-slate-800">Quotation Line Items</h4>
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
                        placeholder="Service item title"
                        value={item.title}
                        onChange={(e) => updateItem(idx, 'title', e.target.value)}
                        className="w-full p-1.5 text-xs border border-slate-200 rounded-md font-semibold"
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        type="number"
                        min="1"
                        placeholder="Qty"
                        value={item.quantity}
                        onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                        className="w-full p-1.5 text-xs border border-slate-200 rounded-md text-center"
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

              {/* Summary & Tax Box */}
              <div className="grid grid-cols-2 gap-4 items-start">
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isInterState}
                      onChange={(e) => setIsInterState(e.target.checked)}
                      className="rounded text-brand-600 focus:ring-0"
                    />
                    <span>Client outside Maharashtra (Apply 18% IGST instead of CGST+SGST)</span>
                  </label>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Discount Amount (₹)</label>
                    <input
                      type="number"
                      value={discountAmount}
                      onChange={(e) => setDiscountAmount(e.target.value)}
                      className="w-full p-1.5 text-xs border border-slate-200 rounded-md"
                    />
                  </div>
                </div>

                {/* Calculation Receipt */}
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs space-y-1.5">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal:</span>
                    <span className="font-mono">₹{subtotal.toLocaleString('en-IN')}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-emerald-600">
                      <span>Discount:</span>
                      <span className="font-mono">-₹{discount.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>Taxable Amount:</span>
                    <span className="font-mono">₹{taxable.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>{isInterState ? 'IGST (18%):' : 'CGST (9%) + SGST (9%):'}</span>
                    <span className="font-mono">₹{tax.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-300 flex justify-between font-extrabold text-sm text-slate-900">
                    <span>Grand Total:</span>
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
                  Save Quotation Draft
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Review Quotation Modal */}
      {reviewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-extrabold text-slate-900 mb-1">Review Quotation</h3>
            <p className="text-xs text-slate-500 mb-4">
              Decision for <strong>{reviewItem.quotationId}</strong> (Total: ₹{Number(reviewItem.totalAmount).toLocaleString('en-IN')})
            </p>

            <form onSubmit={handleReviewAction} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Decision</label>
                <select
                  value={reviewAction}
                  onChange={(e) => setReviewAction(e.target.value as any)}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-bold"
                >
                  <option value="APPROVE">✅ Approve Quotation (Ready for Client)</option>
                  <option value="REJECT">❌ Reject Quotation</option>
                  <option value="REQUEST_MODIFICATION">⚠️ Request Pricing Adjustment</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={3}
                  value={reviewComments}
                  onChange={(e) => setReviewComments(e.target.value)}
                  placeholder="Approval comments or reason..."
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={() => setReviewItem(null)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Save Decision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Send Quotation Modal */}
      {sendItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-extrabold text-slate-900 mb-1">Send Quotation</h3>
            <p className="text-xs text-slate-500 mb-4">
              Sending <strong>{sendItem.quotationId}</strong> with attached GST calculation breakdown.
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
                    <span>Email Delivery</span>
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
                  {isSending ? 'Sending...' : 'Transmit Quote'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
