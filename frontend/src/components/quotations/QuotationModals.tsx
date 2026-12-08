import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import { Quotation, QuotationItem, QuotationRevision, Lead, Client, ServiceItem } from '../../types';
import {
  X,
  Plus,
  Trash2,
  FileDown,
  Mail,
  MessageSquare,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  History,
  FileCheck2,
  Receipt,
  Layers,
  ArrowRight,
  Eye,
  Info,
  Calendar,
  Building,
  User,
  ShieldCheck,
  Send,
  ExternalLink
} from 'lucide-react';

// Format INR currency
export const formatINR = (val: number | string | undefined | null) => {
  const num = typeof val === 'number' ? val : parseFloat(String(val || 0)) || 0;
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(num);
};

// -------------------------------------------------------------
// 1. CREATE / EDIT QUOTATION MODAL
// -------------------------------------------------------------
interface CreateEditQuotationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  quotationToEdit?: Quotation | null;
  leads: Lead[];
  clients: Client[];
}

export const CreateEditQuotationModal: React.FC<CreateEditQuotationModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  quotationToEdit,
  leads,
  clients,
}) => {
  const [recipientType, setRecipientType] = useState<'CLIENT' | 'LEAD'>('CLIENT');
  const [clientId, setClientId] = useState('');
  const [leadId, setLeadId] = useState('');
  const [title, setTitle] = useState('');
  const [templateName, setTemplateName] = useState('PREMIUM_BUSINESS');
  const [isInterState, setIsInterState] = useState(false);
  const [taxRate, setTaxRate] = useState<number>(18);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [additionalCharges, setAdditionalCharges] = useState<number>(0);
  const [additionalChargesRemarks, setAdditionalChargesRemarks] = useState('');
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState(
    '1. 50% advance along with work order confirmation.\n2. 50% upon deployment and client sign-off.\n3. Quotation validity: 15 days from issue date.\n4. Taxes extra as applicable under Indian GST laws.'
  );
  const [quotationDate, setQuotationDate] = useState(new Date().toISOString().split('T')[0]);
  const [validUntil, setValidUntil] = useState(
    new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [revisionRemarks, setRevisionRemarks] = useState('');

  const [items, setItems] = useState<QuotationItem[]>([
    {
      title: 'Enterprise Software Architecture & Setup',
      description: 'System design, database architecture & initial deployment',
      quantity: 1,
      unitPrice: 75000,
      discount: 0,
      taxRate: 18,
      amount: 75000,
    },
  ]);

  const [catalogServices, setCatalogServices] = useState<ServiceItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      api
        .get('/catalog/services?activeOnly=true')
        .then((res) => setCatalogServices(res.data.data || []))
        .catch(() => {});
    }
  }, [isOpen]);

  // Pre-fill if editing
  useEffect(() => {
    if (quotationToEdit) {
      setTitle(quotationToEdit.title || '');
      if (quotationToEdit.clientId) {
        setRecipientType('CLIENT');
        setClientId(quotationToEdit.clientId);
      } else if (quotationToEdit.leadId) {
        setRecipientType('LEAD');
        setLeadId(quotationToEdit.leadId);
      }
      setTemplateName(quotationToEdit.templateName || 'PREMIUM_BUSINESS');
      setIsInterState(quotationToEdit.isInterState || false);
      setTaxRate(quotationToEdit.taxRate || 18);
      setDiscountAmount(quotationToEdit.discountAmount || 0);
      setAdditionalCharges(quotationToEdit.additionalCharges || 0);
      setAdditionalChargesRemarks(quotationToEdit.additionalChargesRemarks || '');
      setNotes(quotationToEdit.notes || '');
      setTerms(quotationToEdit.termsAndConditions || '');
      if (quotationToEdit.quotationDate) {
        setQuotationDate(new Date(quotationToEdit.quotationDate).toISOString().split('T')[0]);
      }
      if (quotationToEdit.validUntil) {
        setValidUntil(new Date(quotationToEdit.validUntil).toISOString().split('T')[0]);
      }
      if (quotationToEdit.items && quotationToEdit.items.length > 0) {
        setItems(
          quotationToEdit.items.map((it) => ({
            title: it.title,
            description: it.description || '',
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            discount: it.discount || 0,
            taxRate: it.taxRate || 18,
            amount: it.amount,
          }))
        );
      }
      setRevisionRemarks('');
    } else {
      // Default reset
      setTitle('');
      setRecipientType('CLIENT');
      setClientId('');
      setLeadId('');
      setTemplateName('PREMIUM_BUSINESS');
      setIsInterState(false);
      setTaxRate(18);
      setDiscountAmount(0);
      setAdditionalCharges(0);
      setAdditionalChargesRemarks('');
      setNotes('');
      setQuotationDate(new Date().toISOString().split('T')[0]);
      setValidUntil(new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
      setItems([
        {
          title: 'Enterprise Software Architecture & Setup',
          description: 'System design, database architecture & initial deployment',
          quantity: 1,
          unitPrice: 75000,
          discount: 0,
          taxRate: 18,
          amount: 75000,
        },
      ]);
      setRevisionRemarks('');
    }
    setErrorMsg('');
  }, [quotationToEdit, isOpen]);

  // Place of Supply Auto Detection
  useEffect(() => {
    let customerGstin = '';
    let customerState = '';

    if (recipientType === 'CLIENT' && clientId) {
      const c = clients.find((x) => x.id === clientId);
      if (c) {
        customerGstin = (c.gstin || '').trim();
        customerState = (c.state || c.city || '').toLowerCase();
      }
    } else if (recipientType === 'LEAD' && leadId) {
      const l = leads.find((x) => x.id === leadId);
      if (l) {
        customerState = (l.state || l.city || '').toLowerCase();
      }
    }

    if (customerGstin.length >= 2) {
      setIsInterState(!customerGstin.startsWith('27'));
    } else if (customerState) {
      const isMH =
        customerState.includes('maharashtra') ||
        customerState.includes('pune') ||
        customerState.includes('mumbai') ||
        customerState.includes('nagpur');
      setIsInterState(!isMH);
    }
  }, [clientId, leadId, recipientType, clients, leads]);

  // Line item updates
  const addItem = () => {
    setItems([
      ...items,
      {
        title: '',
        description: '',
        quantity: 1,
        unitPrice: 0,
        discount: 0,
        taxRate: taxRate,
        amount: 0,
      },
    ]);
  };

  const removeItem = (index: number) => {
    if (items.length > 1) {
      setItems(items.filter((_, idx) => idx !== index));
    }
  };

  const applyCatalogServiceToItem = (index: number, serviceId: string) => {
    const srv = catalogServices.find((s) => s.id === serviceId);
    if (!srv) return;
    const updated = [...items];
    const current = updated[index];
    const qty = Math.max(1, Number(current.quantity) || 1);
    const unitPrice = Number(srv.basePrice || 0);
    const disc = Math.max(0, Number(current.discount) || 0);
    const gst = srv.gstPercent !== undefined ? Number(srv.gstPercent) : taxRate;
    const descParts = [
      srv.description || '',
      srv.deliveryTime ? `Estimated Delivery: ${srv.deliveryTime}` : '',
    ].filter(Boolean);
    updated[index] = {
      ...current,
      title: srv.name,
      description: descParts.join(' • ') || current.description || '',
      unitPrice,
      taxRate: gst,
      amount: Math.max(0, qty * unitPrice - disc),
    };
    setItems(updated);
    if (items.length === 1 && srv.gstPercent !== undefined) {
      setTaxRate(Number(srv.gstPercent));
    }
  };

  const updateItem = (index: number, field: keyof QuotationItem, value: any) => {
    const updated = [...items];
    const current = { ...updated[index], [field]: value };
    const qty = field === 'quantity' ? Math.max(1, parseInt(value, 10) || 1) : current.quantity;
    const price = field === 'unitPrice' ? Math.max(0, parseFloat(value) || 0) : current.unitPrice;
    const disc = field === 'discount' ? Math.max(0, parseFloat(value) || 0) : current.discount || 0;
    current.amount = Math.max(0, qty * price - disc);
    updated[index] = current;
    setItems(updated);
  };

  // Live Real-Time Financial Calculations
  const grossSubtotal = items.reduce((acc, it) => acc + (it.quantity || 1) * (it.unitPrice || 0), 0);
  const totalItemDiscounts = items.reduce((acc, it) => acc + (it.discount || 0), 0);
  const totalDiscount = totalItemDiscounts + Math.max(0, parseFloat(String(discountAmount)) || 0);
  const netAddCharges = Math.max(0, parseFloat(String(additionalCharges)) || 0);
  const taxableValue = Math.max(0, grossSubtotal - totalDiscount + netAddCharges);
  const totalTax = Math.round(((taxableValue * taxRate) / 100) * 100) / 100;
  const grandTotal = Math.round((taxableValue + totalTax) * 100) / 100;
  const halfTax = Math.round((totalTax / 2) * 100) / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Quotation subject title is required.');
      return;
    }
    if (recipientType === 'CLIENT' && !clientId) {
      setErrorMsg('Please select a recipient Client.');
      return;
    }
    if (recipientType === 'LEAD' && !leadId) {
      setErrorMsg('Please select a recipient Lead.');
      return;
    }
    if (items.some((it) => !it.title.trim())) {
      setErrorMsg('All line items must have a service / product title.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      const payload = {
        title: title.trim(),
        clientId: recipientType === 'CLIENT' ? clientId : null,
        leadId: recipientType === 'LEAD' ? leadId : null,
        items,
        discountAmount: parseFloat(String(discountAmount)) || 0,
        additionalCharges: netAddCharges,
        additionalChargesRemarks: additionalChargesRemarks.trim() || null,
        isInterState,
        taxRate,
        templateName,
        notes: notes.trim() || null,
        termsAndConditions: terms,
        quotationDate,
        validUntil,
        revisionRemarks: revisionRemarks.trim() || null,
      };

      if (quotationToEdit) {
        await api.put(`/quotations/${quotationToEdit.id}`, payload);
      } else {
        await api.post('/quotations', payload);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Failed to save quotation');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl my-6 flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80 rounded-t-2xl">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <Receipt className="w-5 h-5 text-brand-600" />
              <span>{quotationToEdit ? `Edit / Revise Quotation (${quotationToEdit.quotationId})` : 'Create Professional Quotation'}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              GST Calculation Engine, Dynamic Place-of-Supply, Line Items & Multi-template Support
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-xl transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Quotation Basic Info */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 space-y-1">
              <label className="text-xs font-bold text-slate-700">Quotation Subject / Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. Enterprise Cloud ERP Implementation & AI Integration"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">PDF Template Style</label>
              <select
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 bg-white"
              >
                <option value="PREMIUM_BUSINESS">Premium Business (Navy & Blue)</option>
                <option value="MODERN_CORPORATE">Modern Corporate (Indigo / Slate)</option>
                <option value="MINIMAL_PROFESSIONAL">Minimal Professional (Monochrome)</option>
              </select>
            </div>
          </div>

          {/* Recipient Selection & Place of Supply */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <span className="text-xs font-bold text-slate-800">Recipient Target:</span>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer font-medium">
                  <input
                    type="radio"
                    name="recipientType"
                    checked={recipientType === 'CLIENT'}
                    onChange={() => {
                      setRecipientType('CLIENT');
                      setLeadId('');
                    }}
                    className="text-brand-600 focus:ring-brand-500"
                  />
                  <span>Existing Client Account</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer font-medium">
                  <input
                    type="radio"
                    name="recipientType"
                    checked={recipientType === 'LEAD'}
                    onChange={() => {
                      setRecipientType('LEAD');
                      setClientId('');
                    }}
                    className="text-brand-600 focus:ring-brand-500"
                  />
                  <span>Sourced Lead Prospect</span>
                </label>
              </div>

              {/* Supply Type Pill */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-500">Tax Mode:</span>
                <button
                  type="button"
                  onClick={() => setIsInterState(!isInterState)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                    isInterState
                      ? 'bg-purple-100 text-purple-800 border-purple-300'
                      : 'bg-blue-100 text-blue-800 border-blue-300'
                  }`}
                  title="Click to toggle Inter-State (IGST) or Intra-State (CGST+SGST)"
                >
                  {isInterState ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {recipientType === 'CLIENT' ? (
                <div className="space-y-1 md:col-span-1">
                  <label className="text-[11px] font-bold text-slate-600">Select Client *</label>
                  <select
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:ring-brand-500"
                  >
                    <option value="">-- Choose Client Company --</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.companyName} ({c.contactPerson}) {c.gstin ? `[GSTIN: ${c.gstin.substring(0, 2)}...]` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-1 md:col-span-1">
                  <label className="text-[11px] font-bold text-slate-600">Select Lead *</label>
                  <select
                    value={leadId}
                    onChange={(e) => setLeadId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:ring-brand-500"
                  >
                    <option value="">-- Choose Lead Prospect --</option>
                    {leads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.companyName} ({l.contactPerson}) - {l.city || 'MH'}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">Quotation Date</label>
                <input
                  type="date"
                  value={quotationDate}
                  onChange={(e) => setQuotationDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600">Valid Until</label>
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl"
                />
              </div>
            </div>
          </div>

          {/* Dynamic Line Items Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-brand-600" />
                <span>Line Items & Deliverables ({items.length})</span>
              </h3>
              <button
                type="button"
                onClick={addItem}
                className="inline-flex items-center gap-1 text-xs text-brand-600 hover:text-brand-700 font-bold bg-brand-50 hover:bg-brand-100/80 px-2.5 py-1 rounded-xl transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Item</span>
              </button>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="bg-slate-50 border-b border-slate-200 px-3 py-2 text-[10px] font-bold text-slate-500 uppercase grid grid-cols-12 gap-2">
                <div className="col-span-5">Product / Service Item</div>
                <div className="col-span-2 text-center">Qty</div>
                <div className="col-span-2 text-right">Unit Price (₹)</div>
                <div className="col-span-1 text-right">Disc (₹)</div>
                <div className="col-span-2 text-right">Total (₹)</div>
              </div>

              <div className="divide-y divide-slate-100 bg-white">
                {items.map((item, idx) => (
                  <div key={idx} className="p-3 grid grid-cols-12 gap-2 items-start hover:bg-slate-50/50 transition">
                    <div className="col-span-5 space-y-1">
                      {catalogServices.length > 0 && (
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) applyCatalogServiceToItem(idx, e.target.value);
                          }}
                          className="w-full px-2 py-1 text-[11px] bg-brand-50/70 text-brand-700 border border-brand-200/80 rounded-lg font-semibold"
                        >
                          <option value="">Pick from Service Catalog (auto-fill price)...</option>
                          {catalogServices.map((srv) => (
                            <option key={srv.id} value={srv.id}>
                              {srv.name} ({srv.industry?.name || srv.category}) — ₹
                              {Number(srv.basePrice).toLocaleString('en-IN')}
                            </option>
                          ))}
                        </select>
                      )}
                      <input
                        type="text"
                        required
                        placeholder="Item Title (e.g. AI Workflow Engine)"
                        value={item.title}
                        onChange={(e) => updateItem(idx, 'title', e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg focus:ring-1 focus:ring-brand-500"
                      />
                      <input
                        type="text"
                        placeholder="Brief item description / deliverables"
                        value={item.description || ''}
                        onChange={(e) => updateItem(idx, 'description', e.target.value)}
                        className="w-full px-2.5 py-1 text-[11px] text-slate-600 border border-slate-100 rounded-lg focus:ring-1 focus:ring-brand-500"
                      />
                    </div>

                    <div className="col-span-2 flex items-center justify-center">
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                        className="w-16 px-2 py-1.5 text-xs text-center border border-slate-200 rounded-lg"
                      />
                    </div>

                    <div className="col-span-2">
                      <input
                        type="number"
                        min="0"
                        step="100"
                        value={item.unitPrice}
                        onChange={(e) => updateItem(idx, 'unitPrice', e.target.value)}
                        className="w-full px-2 py-1.5 text-xs text-right border border-slate-200 rounded-lg font-mono font-medium"
                      />
                    </div>

                    <div className="col-span-1">
                      <input
                        type="number"
                        min="0"
                        value={item.discount || 0}
                        onChange={(e) => updateItem(idx, 'discount', e.target.value)}
                        className="w-full px-2 py-1.5 text-xs text-right border border-slate-200 rounded-lg font-mono"
                        title="Item Discount (INR)"
                      />
                    </div>

                    <div className="col-span-2 flex items-center justify-between pl-2">
                      <span className="text-xs font-bold text-slate-900 font-mono">
                        ₹{(item.amount || 0).toLocaleString('en-IN')}
                      </span>
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeItem(idx)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                          title="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Tax Engine & Financial Summary Box */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Left: Additional Charges & Tax Rate */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                GST Tax Engine & Adjustments
              </h4>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Applicable GST Rate</label>
                  <select
                    value={taxRate}
                    onChange={(e) => setTaxRate(parseFloat(e.target.value) || 18)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-white font-bold"
                  >
                    <option value="0">0% (Nil / Exempted)</option>
                    <option value="5">5% GST</option>
                    <option value="12">12% GST</option>
                    <option value="18">18% GST (Standard IT)</option>
                    <option value="28">28% GST</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Overall Discount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Additional Charges (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={additionalCharges}
                    onChange={(e) => setAdditionalCharges(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl font-mono"
                    placeholder="e.g. 5000"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">Charges Remarks</label>
                  <input
                    type="text"
                    value={additionalChargesRemarks}
                    onChange={(e) => setAdditionalChargesRemarks(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl"
                    placeholder="e.g. Cloud Deployment Fee"
                  />
                </div>
              </div>

              {quotationToEdit && (
                <div className="pt-2 border-t border-slate-200 space-y-1">
                  <label className="text-[11px] font-bold text-amber-700">Revision Remarks (Will archive current version)</label>
                  <input
                    type="text"
                    placeholder="e.g. Revised line items as per client requirement"
                    value={revisionRemarks}
                    onChange={(e) => setRevisionRemarks(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-amber-300 rounded-xl bg-amber-50/50"
                  />
                </div>
              )}
            </div>

            {/* Right: Calculations Breakdown Card */}
            <div className="p-4 bg-brand-50/40 border border-brand-200/60 rounded-2xl flex flex-col justify-between space-y-2">
              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Gross Line Items Subtotal:</span>
                  <span className="font-mono font-semibold">₹{grossSubtotal.toLocaleString('en-IN')}</span>
                </div>

                {totalDiscount > 0 && (
                  <div className="flex justify-between text-rose-600 font-medium">
                    <span>Total Discount Applied:</span>
                    <span className="font-mono">- ₹{totalDiscount.toLocaleString('en-IN')}</span>
                  </div>
                )}

                {netAddCharges > 0 && (
                  <div className="flex justify-between text-slate-700">
                    <span>Additional Charges:</span>
                    <span className="font-mono font-semibold">+ ₹{netAddCharges.toLocaleString('en-IN')}</span>
                  </div>
                )}

                <div className="flex justify-between text-slate-700 font-bold pt-1 border-t border-slate-200">
                  <span>Taxable Value:</span>
                  <span className="font-mono">₹{taxableValue.toLocaleString('en-IN')}</span>
                </div>

                {/* Tax Breakdown */}
                {isInterState ? (
                  <div className="flex justify-between text-purple-700 text-[11px] font-medium">
                    <span>IGST ({taxRate}%):</span>
                    <span className="font-mono font-bold">₹{totalTax.toLocaleString('en-IN')}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between text-slate-600 text-[11px]">
                      <span>CGST ({(taxRate / 2).toFixed(1)}%):</span>
                      <span className="font-mono">₹{halfTax.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-slate-600 text-[11px]">
                      <span>SGST ({(taxRate / 2).toFixed(1)}%):</span>
                      <span className="font-mono">₹{(totalTax - halfTax).toLocaleString('en-IN')}</span>
                    </div>
                  </>
                )}
              </div>

              <div className="pt-3 border-t border-brand-200 flex items-center justify-between">
                <div>
                  <span className="text-xs font-extrabold text-slate-900 block">Grand Total:</span>
                  <span className="text-[10px] text-slate-500">Including all applicable taxes</span>
                </div>
                <span className="text-lg font-black text-brand-700 font-mono tracking-tight">
                  ₹{grandTotal.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>

          {/* Terms & Conditions / Notes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Special Notes & Inclusions</label>
              <textarea
                rows={3}
                placeholder="Any client-specific remarks or service SLAs..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Commercial Terms & Conditions</label>
              <textarea
                rows={3}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl font-mono text-[11px]"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-6 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>Saving Quotation...</span>
              ) : (
                <>
                  <Receipt className="w-4 h-4" />
                  <span>{quotationToEdit ? 'Save Quotation / Revision' : 'Generate Quotation'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// -------------------------------------------------------------
// 2. VIEW QUOTATION MODAL (Details, PDF Preview, History, Actions)
// -------------------------------------------------------------
interface ViewQuotationModalProps {
  quotation: Quotation | null;
  onClose: () => void;
  onEdit: (quote: Quotation) => void;
  onShare: (quote: Quotation) => void;
  onReview: (quote: Quotation) => void;
  onConvertInvoice: (quote: Quotation) => void;
  onRefresh: () => void;
  isAdmin: boolean;
}

export const ViewQuotationModal: React.FC<ViewQuotationModalProps> = ({
  quotation,
  onClose,
  onEdit,
  onShare,
  onReview,
  onConvertInvoice,
  onRefresh,
  isAdmin,
}) => {
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'PDF_PREVIEW' | 'VERSIONS' | 'APPROVALS'>('OVERVIEW');
  const [revisions, setRevisions] = useState<QuotationRevision[]>([]);
  const [loadingRevisions, setLoadingRevisions] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  useEffect(() => {
    if (quotation && activeTab === 'VERSIONS') {
      setLoadingRevisions(true);
      api
        .get(`/quotations/${quotation.id}/revisions`)
        .then((res) => setRevisions(res.data.data))
        .catch(console.error)
        .finally(() => setLoadingRevisions(false));
    }
  }, [quotation, activeTab]);

  useEffect(() => {
    if (quotation && activeTab === 'PDF_PREVIEW') {
      if (quotation.pdfPath) {
        setPdfUrl(`/api/quotations/download/${quotation.pdfPath}`);
      } else {
        api.post(`/quotations/${quotation.id}/generate-pdf`).then((res) => {
          setPdfUrl(res.data.downloadUrl);
        });
      }
    }
  }, [quotation, activeTab]);

  if (!quotation) return null;

  const clientName = quotation.client?.companyName || quotation.lead?.companyName || 'Valued Client';
  const contactPerson = quotation.client?.contactPerson || quotation.lead?.contactPerson || 'Representative';
  const clientPhone = quotation.client?.phone || quotation.lead?.phone || 'N/A';
  const clientEmail = quotation.client?.email || quotation.lead?.email || 'N/A';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl my-6 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80 rounded-t-2xl">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-extrabold text-brand-700 bg-brand-50 border border-brand-200 px-2.5 py-1 rounded-xl">
              {quotation.quotationId} (v{quotation.version})
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 truncate max-w-md" title={quotation.title}>
                {quotation.title}
              </h2>
              <p className="text-[11px] text-slate-500">{clientName} &bull; Attn: {contactPerson}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onShare(quotation)}
              className="p-1.5 text-brand-600 hover:bg-brand-50 border border-brand-200 rounded-xl text-xs font-bold flex items-center gap-1"
              title="Share Quote"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-xl transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab navigation */}
        <div className="px-6 border-b border-slate-100 flex items-center gap-6 text-xs font-bold bg-white">
          <button
            onClick={() => setActiveTab('OVERVIEW')}
            className={`py-3 border-b-2 transition ${
              activeTab === 'OVERVIEW'
                ? 'border-brand-600 text-brand-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Quotation Overview
          </button>
          <button
            onClick={() => setActiveTab('PDF_PREVIEW')}
            className={`py-3 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'PDF_PREVIEW'
                ? 'border-brand-600 text-brand-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>PDF Preview & Print</span>
          </button>
          <button
            onClick={() => setActiveTab('VERSIONS')}
            className={`py-3 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'VERSIONS'
                ? 'border-brand-600 text-brand-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Version History</span>
          </button>
          <button
            onClick={() => setActiveTab('APPROVALS')}
            className={`py-3 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'APPROVALS'
                ? 'border-brand-600 text-brand-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Audit & Logs</span>
          </button>
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'OVERVIEW' && (
            <div className="space-y-6">
              {/* Status and Summary Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Status</span>
                  <div className="mt-1">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        quotation.approvalStatus === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : quotation.approvalStatus === 'SUBMITTED'
                          ? 'bg-amber-100 text-amber-800'
                          : quotation.approvalStatus === 'REJECTED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {quotation.approvalStatus}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Total Investment</span>
                  <p className="mt-1 font-mono text-sm font-black text-brand-700">
                    ₹{Number(quotation.totalAmount).toLocaleString('en-IN')}
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Supply Classification</span>
                  <p className="mt-1 text-xs font-bold text-slate-800">
                    {quotation.isInterState ? 'Inter-State (IGST 18%)' : 'Intra-State (CGST+SGST 18%)'}
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Valid Until</span>
                  <p className="mt-1 text-xs font-semibold text-slate-700">
                    {quotation.validUntil ? new Date(quotation.validUntil).toLocaleDateString('en-IN') : '15 Days'}
                  </p>
                </div>
              </div>

              {/* Client & Recipient Information */}
              <div className="p-4 bg-slate-50/80 border border-slate-200 rounded-2xl grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase">Customer Information</span>
                  <p className="font-bold text-slate-900 mt-1">{clientName}</p>
                  <p className="text-slate-600 mt-0.5">Attention: {contactPerson}</p>
                  <p className="text-slate-500 mt-0.5">Phone: {clientPhone} | Email: {clientEmail}</p>
                </div>
                <div>
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase">Commercial Meta</span>
                  <p className="text-slate-700 mt-1">
                    Template: <span className="font-semibold text-slate-900">{quotation.templateName || 'PREMIUM_BUSINESS'}</span>
                  </p>
                  <p className="text-slate-700 mt-0.5">
                    Converted to Invoice:{' '}
                    {quotation.convertedInvoiceId ? (
                      <span className="text-emerald-700 font-bold">Yes (Locked)</span>
                    ) : (
                      <span className="text-slate-500">Not yet converted</span>
                    )}
                  </p>
                </div>
              </div>

              {/* Items Table */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-extrabold">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Service / Product</th>
                      <th className="py-2.5 px-3 text-center">Qty</th>
                      <th className="py-2.5 px-3 text-right">Unit Price</th>
                      <th className="py-2.5 px-3 text-right">Discount</th>
                      <th className="py-2.5 px-3 text-right">Net Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(quotation.items || []).map((it, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 text-slate-400 font-mono">{idx + 1}</td>
                        <td className="py-2.5 px-3">
                          <p className="font-bold text-slate-900">{it.title}</p>
                          {it.description && <p className="text-[11px] text-slate-500 mt-0.5">{it.description}</p>}
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-700">{it.quantity}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-700">₹{Number(it.unitPrice).toLocaleString('en-IN')}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-500">
                          {it.discount ? `₹${Number(it.discount).toLocaleString('en-IN')}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                          ₹{Number(it.amount).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Bottom Financial & Terms */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  {quotation.notes && (
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">Notes & Inclusions</span>
                      <p className="text-xs text-slate-700 mt-1 whitespace-pre-line">{quotation.notes}</p>
                    </div>
                  )}

                  {quotation.termsAndConditions && (
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">Terms & Conditions</span>
                      <p className="text-[11px] text-slate-600 mt-1 whitespace-pre-line font-mono">{quotation.termsAndConditions}</p>
                    </div>
                  )}
                </div>

                {/* Calculation Summary */}
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal (Gross):</span>
                    <span className="font-mono">₹{Number(quotation.subtotal).toLocaleString('en-IN')}</span>
                  </div>
                  {Number(quotation.discountAmount) > 0 && (
                    <div className="flex justify-between text-rose-600">
                      <span>Discount:</span>
                      <span className="font-mono">- ₹{Number(quotation.discountAmount).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {Number(quotation.additionalCharges) > 0 && (
                    <div className="flex justify-between text-slate-700">
                      <span>Addl Charges {quotation.additionalChargesRemarks ? `(${quotation.additionalChargesRemarks})` : ''}:</span>
                      <span className="font-mono">+ ₹{Number(quotation.additionalCharges).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {quotation.isInterState ? (
                    <div className="flex justify-between text-purple-700 font-semibold">
                      <span>IGST ({quotation.taxRate}%):</span>
                      <span className="font-mono">₹{Number(quotation.igstAmount).toLocaleString('en-IN')}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between text-slate-600">
                        <span>CGST ({(quotation.taxRate / 2).toFixed(1)}%):</span>
                        <span className="font-mono">₹{Number(quotation.cgstAmount).toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>SGST ({(quotation.taxRate / 2).toFixed(1)}%):</span>
                        <span className="font-mono">₹{Number(quotation.sgstAmount).toLocaleString('en-IN')}</span>
                      </div>
                    </>
                  )}
                  <div className="pt-2 border-t border-slate-200 flex justify-between font-extrabold text-sm text-brand-700">
                    <span>Grand Total:</span>
                    <span className="font-mono">₹{Number(quotation.totalAmount).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'PDF_PREVIEW' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Live preview of generated Quotation PDF:</span>
                <a
                  href={`/api/quotations/download/${quotation.pdfPath || `Quotation-${quotation.quotationId}.pdf`}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand-600 text-white text-xs font-bold rounded-xl shadow-sm hover:bg-brand-700 transition"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Download PDF Document</span>
                </a>
              </div>

              {pdfUrl ? (
                <div className="border border-slate-200 rounded-2xl overflow-hidden h-[550px] bg-slate-100 flex items-center justify-center">
                  <iframe src={pdfUrl} title="Quotation PDF" className="w-full h-full rounded-2xl" />
                </div>
              ) : (
                <div className="py-20 text-center text-slate-400">Rendering PDF preview...</div>
              )}
            </div>
          )}

          {activeTab === 'VERSIONS' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-extrabold text-slate-800">Version Revisions & Snapshot History</h3>
                  <p className="text-[11px] text-slate-500">Previous immutable versions saved upon modifications</p>
                </div>
              </div>

              {loadingRevisions ? (
                <div className="py-12 text-center text-slate-400">Loading version history...</div>
              ) : revisions.length === 0 ? (
                <div className="p-8 text-center text-slate-400 border border-dashed border-slate-200 rounded-2xl">
                  Currently running version v{quotation.version}. No earlier revisions archived yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {revisions.map((rev) => (
                    <div key={rev.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 bg-brand-100 text-brand-800 text-[10px] font-bold rounded-full font-mono">
                            v{rev.version}
                          </span>
                          <span className="text-xs font-bold text-slate-900">{rev.title}</span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {new Date(rev.createdAt).toLocaleString('en-IN')}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 italic">
                        &quot;{rev.revisionRemarks || 'Revision updated'}&quot; &bull; Modified by {rev.modifiedBy?.name || 'Authorized User'}
                      </p>

                      <div className="flex items-center gap-4 text-[11px] text-slate-600 font-mono pt-1 border-t border-slate-200">
                        <span>Subtotal: ₹{Number(rev.subtotal).toLocaleString('en-IN')}</span>
                        <span>Tax: ₹{Number(rev.cgstAmount + rev.sgstAmount + rev.igstAmount).toLocaleString('en-IN')}</span>
                        <span className="font-bold text-slate-900">Total: ₹{Number(rev.totalAmount).toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'APPROVALS' && (
            <div className="space-y-4">
              <h3 className="text-xs font-extrabold text-slate-800">Review & Audit Trails</h3>
              {(quotation.approvalLogs || []).length === 0 ? (
                <div className="p-8 text-center text-slate-400 border border-dashed border-slate-200 rounded-2xl">
                  No approval actions logged yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(quotation.approvalLogs || []).map((log: any, idx: number) => (
                    <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800">Action: {log.status}</span>
                        <span className="text-slate-400 text-[11px]">{new Date(log.createdAt).toLocaleString('en-IN')}</span>
                      </div>
                      {log.comments && <p className="text-slate-600 italic">&quot;{log.comments}&quot;</p>}
                      <p className="text-[10px] text-slate-400">Reviewer: {log.reviewer?.name || 'System / Auto'}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between bg-slate-50/80 rounded-b-2xl">
          <div className="flex items-center gap-2">
            {!quotation.convertedInvoiceId && quotation.approvalStatus === 'APPROVED' && (
              <button
                onClick={() => onConvertInvoice(quotation)}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center gap-1.5"
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Convert to Tax Invoice</span>
              </button>
            )}

            {isAdmin && quotation.approvalStatus === 'SUBMITTED' && (
              <button
                onClick={() => onReview(quotation)}
                className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center gap-1.5"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>Review & Approve</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onEdit(quotation)}
              className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-xl transition"
            >
              Edit / Revise
            </button>
            <button
              onClick={onClose}
              className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-xl transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// -------------------------------------------------------------
// 3. SHARE QUOTATION MODAL (Email & WhatsApp Integration)
// -------------------------------------------------------------
interface ShareQuotationModalProps {
  quotation: Quotation | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const ShareQuotationModal: React.FC<ShareQuotationModalProps> = ({ quotation, onClose, onSuccess }) => {
  const [channel, setChannel] = useState<'EMAIL' | 'WHATSAPP'>('EMAIL');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [customMessage, setCustomMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (quotation) {
      setRecipientEmail(quotation.client?.email || quotation.lead?.email || '');
      setRecipientPhone(quotation.client?.phone || quotation.lead?.phone || '');
      const contactPerson = quotation.client?.contactPerson || quotation.lead?.contactPerson || 'Client';
      const validUntilStr = quotation.validUntil ? new Date(quotation.validUntil).toLocaleDateString('en-IN') : '15 Days';
      setCustomMessage(
        `Hello ${contactPerson}, greetings from CodesSeven Technologies!\n\nPlease find attached the official commercial quotation ${quotation.quotationId} (v${quotation.version}) for "${quotation.title}".\nTotal Proposed Investment: INR ${Number(quotation.totalAmount).toLocaleString('en-IN')}.\nValid Until: ${validUntilStr}.\n\nPlease let us know if you need any adjustments.\n\nWarm regards,\nCodesSeven Technologies Team`
      );
      setErrorMsg('');
    }
  }, [quotation]);

  if (!quotation) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSending(true);
    setErrorMsg('');

    try {
      await api.post(`/quotations/${quotation.id}/send`, {
        channel,
        recipientEmail: channel === 'EMAIL' ? recipientEmail : undefined,
        recipientPhone: channel === 'WHATSAPP' ? recipientPhone : undefined,
        customMessage,
      });

      alert(`Quotation successfully dispatched via ${channel}!`);
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Failed to dispatch quotation');
    } finally {
      setIsSending(false);
    }
  };

  const handleWhatsAppWebDirect = () => {
    const phoneClean = recipientPhone.replace(/\D/g, '');
    const textEncoded = encodeURIComponent(customMessage);
    window.open(`https://wa.me/${phoneClean}?text=${textEncoded}`, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Send className="w-4 h-4 text-brand-600" />
              <span>Share Quotation ({quotation.quotationId})</span>
            </h3>
            <p className="text-xs text-slate-500">Dispatch with generated PDF attachment & official templates</p>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSend} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setChannel('EMAIL')}
              className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition ${
                channel === 'EMAIL'
                  ? 'border-brand-600 bg-brand-50 text-brand-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Mail className="w-4 h-4" />
              <span>Email Transmission</span>
            </button>
            <button
              type="button"
              onClick={() => setChannel('WHATSAPP')}
              className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition ${
                channel === 'WHATSAPP'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>WhatsApp Transmission</span>
            </button>
          </div>

          {channel === 'EMAIL' ? (
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Recipient Email Address *</label>
              <input
                type="email"
                required
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                placeholder="client@company.com"
              />
            </div>
          ) : (
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">WhatsApp Phone Number *</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xl font-mono"
                  placeholder="+91 98765 43210"
                />
                <button
                  type="button"
                  onClick={handleWhatsAppWebDirect}
                  className="px-3 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold rounded-xl transition flex items-center gap-1"
                  title="Open direct WhatsApp Web chat"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Click-to-Chat</span>
                </button>
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">Message Content</label>
            <textarea
              rows={5}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl font-mono text-[11px]"
            />
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-600 flex items-center gap-2">
            <FileDown className="w-4 h-4 text-brand-600 shrink-0" />
            <span>Generated PDF quotation will be attached and transmitted automatically.</span>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSending}
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl transition disabled:opacity-50"
            >
              {isSending ? <span>Sending...</span> : <span>Send via {channel}</span>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// -------------------------------------------------------------
// 4. CONVERT TO INVOICE DIALOG (Duplicate Safe)
// -------------------------------------------------------------
interface ConvertInvoiceModalProps {
  quotation: Quotation | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const ConvertInvoiceModal: React.FC<ConvertInvoiceModalProps> = ({ quotation, onClose, onSuccess }) => {
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [notes, setNotes] = useState('');
  const [isConverting, setIsConverting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!quotation) return null;

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsConverting(true);
    setErrorMsg('');

    try {
      const res = await api.post(`/quotations/${quotation.id}/convert-invoice`, {
        dueDate,
        notes: notes.trim() || undefined,
      });

      alert(`Quotation successfully converted to Tax Invoice ${res.data.data.invoiceId}!`);
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Invoice conversion failed');
    } finally {
      setIsConverting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Convert to Official Tax Invoice</h3>
              <p className="text-xs text-slate-500">{quotation.quotationId}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleConvert} className="space-y-4">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 space-y-1">
            <p className="font-bold flex items-center gap-1">
              <ShieldCheck className="w-4 h-4 text-amber-600" />
              <span>Duplicate-Safe Billing Conversion</span>
            </p>
            <p className="text-[11px] text-amber-700">
              This will create a new GST Tax Invoice with total value of{' '}
              <span className="font-bold font-mono">₹{Number(quotation.totalAmount).toLocaleString('en-IN')}</span> and
              link this quotation to prevent duplicate billings.
            </p>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">Invoice Payment Due Date *</label>
            <input
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">Invoice Remarks / Notes</label>
            <input
              type="text"
              placeholder="e.g. Work Order Reference or Billing Milestone"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isConverting}
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition disabled:opacity-50"
            >
              {isConverting ? <span>Creating Invoice...</span> : <span>Confirm & Generate Invoice</span>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// -------------------------------------------------------------
// 5. REVIEW / APPROVAL MODAL (Approve / Reject with remarks)
// -------------------------------------------------------------
interface ReviewQuotationModalProps {
  quotation: Quotation | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const ReviewQuotationModal: React.FC<ReviewQuotationModalProps> = ({ quotation, onClose, onSuccess }) => {
  const [action, setAction] = useState<'APPROVE' | 'REJECT' | 'REQUEST_MODIFICATION'>('APPROVE');
  const [comments, setComments] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!quotation) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (action === 'REJECT' && !comments.trim()) {
      setErrorMsg('Mandatory rejection remarks required when rejecting.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      await api.post(`/quotations/${quotation.id}/review`, {
        action,
        comments: comments.trim() || undefined,
      });

      alert(`Quotation ${action.toLowerCase()} successfully.`);
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Review processing failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-purple-50 text-purple-600 rounded-xl">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Quotation Approval Workflow</h3>
              <p className="text-xs text-slate-500">{quotation.quotationId}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setAction('APPROVE')}
              className={`p-2.5 rounded-xl border text-xs font-bold text-center transition ${
                action === 'APPROVE'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => setAction('REQUEST_MODIFICATION')}
              className={`p-2.5 rounded-xl border text-xs font-bold text-center transition ${
                action === 'REQUEST_MODIFICATION'
                  ? 'border-amber-600 bg-amber-50 text-amber-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Need Changes
            </button>
            <button
              type="button"
              onClick={() => setAction('REJECT')}
              className={`p-2.5 rounded-xl border text-xs font-bold text-center transition ${
                action === 'REJECT'
                  ? 'border-rose-600 bg-rose-50 text-rose-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Reject
            </button>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">
              {action === 'REJECT' ? 'Rejection Remarks *' : 'Review Notes / Comments'}
            </label>
            <textarea
              rows={3}
              required={action === 'REJECT'}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder={
                action === 'REJECT'
                  ? 'Specify why this quotation cannot be approved...'
                  : 'Commercial pricing verified. Approved for issue.'
              }
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={`px-5 py-2 text-white text-xs font-bold rounded-xl transition disabled:opacity-50 ${
                action === 'APPROVE'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : action === 'REJECT'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              {isSubmitting ? <span>Processing...</span> : <span>Submit Review Decision</span>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
