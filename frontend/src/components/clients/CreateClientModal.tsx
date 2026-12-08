import React, { useState, useEffect, useRef } from 'react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Industry, User } from '../../types';
import {
  X,
  Building2,
  User as UserIcon,
  MapPin,
  CreditCard,
  ShieldCheck,
  Phone,
  MessageSquare,
  Mail,
  Globe,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Loader2,
  ChevronDown,
  UserCheck,
} from 'lucide-react';

interface CreateClientModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const INDIAN_PHONE_REGEX = /^(?:\+91|91)?[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PINCODE_REGEX = /^\d{6}$/;

export const CreateClientModal: React.FC<CreateClientModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { user, isSuperAdmin, isAdmin, isSalesManager } = useAuth();
  const canAssignAny = isSuperAdmin || isAdmin || isSalesManager;

  const [industries, setIndustries] = useState<Industry[]>([]);
  const [employees, setEmployees] = useState<User[]>([]);

  // Collapsible section toggles (all core sections open by default; financial/optional collapsible cleanly)
  const [openSections, setOpenSections] = useState({
    company: true,
    contact: true,
    address: true,
    financial: true,
    management: true,
  });

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const initialForm = {
    // 1. Company Information
    companyName: '',
    clientType: 'B2B',
    industryName: '',
    website: '',
    gstin: '',

    // 2. Contact Information
    contactPerson: '',
    designation: '',
    phone: '',
    whatsappNumber: '',
    alternatePhone: '',
    email: '',

    // 3. Address Information
    billingAddress: '',
    shippingAddress: '',
    city: '',
    state: 'Maharashtra',
    postalCode: '',
    country: 'India',

    // 4. Financial Information (Optional)
    paymentTerms: '15 Days',
    creditLimit: '',
    preferredPaymentMode: '',

    // 5. Account Management
    assignedToId: user?.id || '',
    status: 'ACTIVE',
    notes: '',
  };

  const [formData, setFormData] = useState(initialForm);
  const [isCustomClientType, setIsCustomClientType] = useState(false);
  const [usePrimaryForWhatsApp, setUsePrimaryForWhatsApp] = useState(true);
  const [sameAsBilling, setSameAsBilling] = useState(true);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Duplicate Detection
  const [duplicateMatches, setDuplicateMatches] = useState<any[]>([]);
  const [isDuplicateGstin, setIsDuplicateGstin] = useState(false);
  const [allowDuplicateOverride, setAllowDuplicateOverride] = useState(false);
  const dupTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    api
      .get('/catalog/industries')
      .then((res) => setIndustries(res.data.data || []))
      .catch(() => {});

    if (canAssignAny) {
      api
        .get('/users/employees?status=true')
        .then((res) => setEmployees(res.data.data || []))
        .catch(() => {});
    }

    setFormData({
      ...initialForm,
      assignedToId: user?.id || '',
    });
    setIsCustomClientType(false);
    setUsePrimaryForWhatsApp(true);
    setSameAsBilling(true);
    setFieldErrors({});
    setApiError('');
    setDuplicateMatches([]);
    setIsDuplicateGstin(false);
    setAllowDuplicateOverride(false);
  }, [isOpen, canAssignAny, user?.id]);

  // Duplicate checker (GSTIN, phone, email)
  const triggerDuplicateCheck = (phoneVal: string, emailVal: string, gstinVal: string) => {
    if (dupTimerRef.current) clearTimeout(dupTimerRef.current);

    const cleanP = phoneVal.replace(/[^\d]/g, '').slice(-10);
    const cleanE = emailVal.trim();
    const cleanG = gstinVal.trim().toUpperCase();

    if (cleanP.length < 10 && !cleanE && cleanG.length < 15) {
      setDuplicateMatches([]);
      setIsDuplicateGstin(false);
      return;
    }

    dupTimerRef.current = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (cleanP.length >= 10) params.append('phone', cleanP);
        if (cleanE) params.append('email', cleanE);
        if (cleanG.length === 15) params.append('gstin', cleanG);

        const res = await api.get(`/clients/check-duplicate?${params.toString()}`);
        setDuplicateMatches(res.data?.matches || []);
        setIsDuplicateGstin(Boolean(res.data?.isDuplicateGstin));
      } catch (err) {
        console.error('Duplicate check failed:', err);
      }
    }, 350);
  };

  const handleFieldChange = (field: string, value: string) => {
    const next = { ...formData, [field]: value };

    if (fieldErrors[field]) {
      const copy = { ...fieldErrors };
      delete copy[field];
      setFieldErrors(copy);
    }
    if (apiError) setApiError('');

    if (field === 'phone') {
      if (usePrimaryForWhatsApp) {
        next.whatsappNumber = value;
      }
      triggerDuplicateCheck(value, next.email, next.gstin);
    } else if (field === 'email') {
      triggerDuplicateCheck(next.phone, value, next.gstin);
    } else if (field === 'gstin') {
      const upperGstin = value.toUpperCase();
      next.gstin = upperGstin;
      triggerDuplicateCheck(next.phone, next.email, upperGstin);
    } else if (field === 'billingAddress' && sameAsBilling) {
      next.shippingAddress = value;
    }

    setFormData(next);
  };

  const handleToggleWhatsAppSync = (checked: boolean) => {
    setUsePrimaryForWhatsApp(checked);
    if (checked) {
      setFormData((prev) => ({ ...prev, whatsappNumber: prev.phone }));
    }
  };

  const handleToggleSameAsBilling = (checked: boolean) => {
    setSameAsBilling(checked);
    if (checked) {
      setFormData((prev) => ({ ...prev, shippingAddress: prev.billingAddress }));
    }
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!formData.companyName.trim()) {
      errors.companyName = 'Company Name is required';
    }
    if (!formData.clientType.trim()) {
      errors.clientType = 'Client Type is required';
    }
    if (!formData.contactPerson.trim()) {
      errors.contactPerson = 'Contact Person Name is required';
    }

    if (!formData.phone.trim()) {
      errors.phone = 'Primary Phone Number is required';
    } else {
      const cleanPhone = formData.phone.replace(/[\s-]/g, '');
      if (!INDIAN_PHONE_REGEX.test(cleanPhone)) {
        errors.phone = 'Enter a valid 10-digit Indian mobile number (starts with 6-9)';
      }
    }

    if (formData.alternatePhone.trim()) {
      const cleanAlt = formData.alternatePhone.replace(/[\s-]/g, '');
      if (!INDIAN_PHONE_REGEX.test(cleanAlt)) {
        errors.alternatePhone = 'Enter a valid 10-digit Indian mobile number';
      }
    }

    if (!formData.email.trim()) {
      errors.email = 'Email Address is required';
    } else if (!EMAIL_REGEX.test(formData.email.trim())) {
      errors.email = 'Enter a valid email address';
    }

    if (formData.gstin.trim()) {
      const g = formData.gstin.trim().toUpperCase();
      if (g.length !== 15 || !GSTIN_REGEX.test(g)) {
        errors.gstin = 'GSTIN must be a valid 15-character code (e.g. 27AAACS1234F1Z9)';
      }
    }

    if (formData.postalCode.trim() && !PINCODE_REGEX.test(formData.postalCode.trim())) {
      errors.postalCode = 'PIN code must be exactly 6 digits';
    }

    if (formData.creditLimit.trim()) {
      const cl = Number(formData.creditLimit);
      if (isNaN(cl) || cl < 0) {
        errors.creditLimit = 'Credit limit must be a non-negative amount';
      }
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      // Ensure sections with errors are open
      setOpenSections({
        company: true,
        contact: true,
        address: true,
        financial: true,
        management: true,
      });
      return false;
    }
    return true;
  };

  const handleSubmit = async (saveAndAddAnother = false) => {
    setApiError('');
    if (!validateForm()) return;

    if (isDuplicateGstin) {
      setApiError('Duplicate GSTIN detected. A client with this GSTIN already exists and cannot be duplicated.');
      return;
    }

    if (duplicateMatches.length > 0 && !allowDuplicateOverride) {
      setApiError('A potential duplicate phone/email match was found. Please review the warning banner or confirm override.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        companyName: formData.companyName.trim(),
        clientType: formData.clientType.trim() || 'B2B',
        industryName: formData.industryName || undefined,
        website: formData.website.trim() || undefined,
        gstin: formData.gstin.trim().toUpperCase() || undefined,

        contactPerson: formData.contactPerson.trim(),
        designation: formData.designation.trim() || undefined,
        phone: formData.phone.replace(/[\s-]/g, ''),
        whatsappNumber: formData.whatsappNumber.trim() || undefined,
        usePrimaryForWhatsApp,
        alternatePhone: formData.alternatePhone.trim() || undefined,
        email: formData.email.trim().toLowerCase(),

        billingAddress: formData.billingAddress.trim() || undefined,
        shippingAddress: sameAsBilling
          ? formData.billingAddress.trim() || undefined
          : formData.shippingAddress.trim() || undefined,
        sameAsBilling,
        city: formData.city.trim() || undefined,
        state: formData.state.trim() || 'Maharashtra',
        postalCode: formData.postalCode.trim() || undefined,
        country: formData.country.trim() || 'India',

        paymentTerms: formData.paymentTerms || '15 Days',
        creditLimit: formData.creditLimit ? Number(formData.creditLimit) : 0,
        preferredPaymentMode: formData.preferredPaymentMode || undefined,

        assignedToId: canAssignAny ? formData.assignedToId : user?.id,
        status: formData.status,
        notes: formData.notes.trim() || undefined,
        allowDuplicate: allowDuplicateOverride,
      };

      const res = await api.post('/clients', payload);
      const created = res.data?.data;
      onSuccess(`Client ${created?.clientId || ''} (${created?.companyName}) registered successfully!`);

      if (saveAndAddAnother) {
        setFormData({
          ...initialForm,
          industryName: formData.industryName,
          assignedToId: formData.assignedToId,
        });
        setIsCustomClientType(false);
        setUsePrimaryForWhatsApp(true);
        setSameAsBilling(true);
        setFieldErrors({});
        setDuplicateMatches([]);
        setIsDuplicateGstin(false);
        setAllowDuplicateOverride(false);
      } else {
        onClose();
      }
    } catch (err: any) {
      const data = err?.response?.data;
      if (data?.duplicateClient) {
        setDuplicateMatches([data.duplicateClient]);
        if (data?.isDuplicateGstin) setIsDuplicateGstin(true);
      }
      setApiError(data?.message || 'Failed to register client account. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const inputCls =
    'w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-medium text-slate-800 transition';
  const errorInputCls =
    'w-full p-2.5 text-xs bg-white border border-rose-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 font-medium text-slate-800 transition';
  const labelCls = 'block text-[11px] font-bold text-slate-700 mb-1';
  const optTag = <span className="text-[10px] font-normal text-slate-400 ml-1">(Optional)</span>;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => e.target === e.currentTarget && !isSubmitting && onClose()}
    >
      <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-scaleIn">
        {/* Dark Branded Modal Header (Matches ClientModals styling) */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white flex items-center justify-between flex-shrink-0">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-[11px] font-black tracking-wider px-2.5 py-0.5 bg-brand-500/20 text-brand-300 rounded-lg border border-brand-400/30">
                AUTO-ID: CS-CL-XXXXXX
              </span>
              <span className="text-[11px] font-semibold text-slate-300">
                Client Account Registration Form
              </span>
            </div>
            <h3 className="text-lg sm:text-xl font-black text-white mt-1 tracking-tight">
              Add New Client Account
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition disabled:opacity-50"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit(false);
          }}
          className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 text-xs"
        >
          {/* API Error Banner */}
          {apiError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2.5 animate-fadeIn">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs font-semibold">{apiError}</div>
            </div>
          )}

          {/* Duplicate Detection Alert */}
          {duplicateMatches.length > 0 && (
            <div
              className={`p-3.5 rounded-xl border text-xs space-y-2 animate-fadeIn ${
                isDuplicateGstin
                  ? 'bg-rose-50 border-rose-300 text-rose-900'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 ${isDuplicateGstin ? 'text-rose-600' : 'text-amber-600'}`}
                />
                <span>
                  {isDuplicateGstin
                    ? 'Duplicate GSTIN Blocked — Already Registered in CRM'
                    : `Potential Duplicate Contact Detected (${duplicateMatches.length} match found)`}
                </span>
              </div>

              <div className="space-y-1.5 pl-6">
                {duplicateMatches.map((m, idx) => (
                  <div
                    key={idx}
                    className="bg-white/90 p-2 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono font-bold text-brand-700">{m.clientId}</span> ·{' '}
                      <strong>{m.companyName}</strong> ({m.contactPerson}) · {m.phone}
                    </div>
                    <div className="flex items-center gap-2 text-[10px]">
                      {m.gstin && <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">GSTIN: {m.gstin}</span>}
                      {m.status && <span className="px-1.5 py-0.5 bg-slate-100 rounded font-bold">{m.status}</span>}
                    </div>
                  </div>
                ))}
              </div>

              {!isDuplicateGstin && (
                <div className="pl-6 pt-1">
                  <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowDuplicateOverride}
                      onChange={(e) => setAllowDuplicateOverride(e.target.checked)}
                      className="rounded text-brand-600 focus:ring-0 w-4 h-4"
                    />
                    <span>Confirm intentional new client account despite matching phone/email</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* 1. COMPANY INFORMATION */}
          <div className="bg-slate-50/70 rounded-2xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('company')}
              className="w-full px-4 py-3 flex items-center justify-between text-left bg-slate-100/60 hover:bg-slate-100 transition"
            >
              <span className="flex items-center gap-2 font-extrabold uppercase tracking-wider text-slate-800 text-[11px]">
                <Building2 className="w-4 h-4 text-brand-600" />
                <span>1. Company Information</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  openSections.company ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openSections.company && (
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className={labelCls}>
                    Company Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.companyName}
                    onChange={(e) => handleFieldChange('companyName', e.target.value)}
                    placeholder="e.g. Akshay Palace Banquets Pvt. Ltd."
                    className={fieldErrors.companyName ? errorInputCls : inputCls}
                  />
                  {fieldErrors.companyName && (
                    <p className="text-[10px] text-rose-600 mt-1 font-semibold">{fieldErrors.companyName}</p>
                  )}
                </div>

                <div>
                  <label className={labelCls}>
                    Client Type <span className="text-rose-500">*</span>
                  </label>

                  {isCustomClientType ? (
                    <div className="relative">
                      <input
                        type="text"
                        required
                        autoFocus
                        value={formData.clientType}
                        onChange={(e) => handleFieldChange('clientType', e.target.value)}
                        placeholder="Type client type (e.g. Government, NGO, Franchise)..."
                        className={`${fieldErrors.clientType ? errorInputCls : inputCls} pr-8`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomClientType(false);
                          handleFieldChange('clientType', 'B2B');
                        }}
                        title="Back to preset options"
                        aria-label="Back to preset options"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <select
                      value={formData.clientType}
                      onChange={(e) => {
                        if (e.target.value === '__CUSTOM__') {
                          setIsCustomClientType(true);
                          handleFieldChange('clientType', '');
                        } else {
                          handleFieldChange('clientType', e.target.value);
                        }
                      }}
                      className={inputCls}
                    >
                      <option value="B2B">B2B (Business-to-Business)</option>
                      <option value="B2C">B2C (Direct Consumer)</option>
                      <option value="Corporate">Corporate / Enterprise</option>
                      <option value="__CUSTOM__">Other / Custom (Enter Manually)</option>
                    </select>
                  )}
                  {fieldErrors.clientType && (
                    <p className="text-[10px] text-rose-600 mt-1 font-semibold">{fieldErrors.clientType}</p>
                  )}
                </div>

                <div>
                  <label className={labelCls}>Industry Sector {optTag}</label>
                  <select
                    value={formData.industryName}
                    onChange={(e) => handleFieldChange('industryName', e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Select Industry Category...</option>
                    {industries.map((ind) => (
                      <option key={ind.id} value={ind.name}>
                        {ind.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelCls}>Company Website {optTag}</label>
                  <div className="relative">
                    <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={formData.website}
                      onChange={(e) => handleFieldChange('website', e.target.value)}
                      placeholder="https://www.company.com"
                      className={`${inputCls} pl-9`}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelCls}>GSTIN (15-Character Tax ID) {optTag}</label>
                  <input
                    type="text"
                    maxLength={15}
                    value={formData.gstin}
                    onChange={(e) => handleFieldChange('gstin', e.target.value)}
                    placeholder="e.g. 27AAACS1234F1Z9"
                    className={`${fieldErrors.gstin || isDuplicateGstin ? errorInputCls : inputCls} font-mono uppercase`}
                  />
                  {fieldErrors.gstin && (
                    <p className="text-[10px] text-rose-600 mt-1 font-semibold">{fieldErrors.gstin}</p>
                  )}
                </div>

                <div>
                  <label className={labelCls}>Client ID</label>
                  <input
                    type="text"
                    disabled
                    value="Automatically generated on save (CS-CL-XXXXXX)"
                    className="w-full p-2.5 text-xs bg-slate-100 border border-slate-200 rounded-xl text-slate-500 font-mono cursor-not-allowed"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 2. CONTACT INFORMATION */}
          <div className="bg-slate-50/70 rounded-2xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('contact')}
              className="w-full px-4 py-3 flex items-center justify-between text-left bg-slate-100/60 hover:bg-slate-100 transition"
            >
              <span className="flex items-center gap-2 font-extrabold uppercase tracking-wider text-slate-800 text-[11px]">
                <UserIcon className="w-4 h-4 text-emerald-600" />
                <span>2. Contact Information</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  openSections.contact ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openSections.contact && (
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className={labelCls}>
                    Contact Person Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.contactPerson}
                    onChange={(e) => handleFieldChange('contactPerson', e.target.value)}
                    placeholder="e.g. Akshay Shinde"
                    className={fieldErrors.contactPerson ? errorInputCls : inputCls}
                  />
                  {fieldErrors.contactPerson && (
                    <p className="text-[10px] text-rose-600 mt-1 font-semibold">{fieldErrors.contactPerson}</p>
                  )}
                </div>

                <div>
                  <label className={labelCls}>Designation {optTag}</label>
                  <input
                    type="text"
                    value={formData.designation}
                    onChange={(e) => handleFieldChange('designation', e.target.value)}
                    placeholder="e.g. Director / Procurement Head"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    Primary Phone Number <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={formData.phone}
                      onChange={(e) => handleFieldChange('phone', e.target.value)}
                      placeholder="+91 98220 12345"
                      className={`${fieldErrors.phone ? errorInputCls : inputCls} pl-9 font-mono`}
                    />
                  </div>
                  {fieldErrors.phone && (
                    <p className="text-[10px] text-rose-600 mt-1 font-semibold">{fieldErrors.phone}</p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-700">
                      WhatsApp Number {optTag}
                    </label>
                    <label className="inline-flex items-center gap-1 text-[10px] font-semibold text-brand-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={usePrimaryForWhatsApp}
                        onChange={(e) => handleToggleWhatsAppSync(e.target.checked)}
                        className="rounded text-brand-600 focus:ring-0 w-3.5 h-3.5"
                      />
                      <span>Use primary phone</span>
                    </label>
                  </div>
                  <div className="relative">
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      value={formData.whatsappNumber}
                      onChange={(e) => {
                        setUsePrimaryForWhatsApp(false);
                        handleFieldChange('whatsappNumber', e.target.value);
                      }}
                      placeholder="WhatsApp contact number"
                      className={`${inputCls} pl-9 font-mono`}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Alternate Phone Number {optTag}</label>
                  <input
                    type="tel"
                    value={formData.alternatePhone}
                    onChange={(e) => handleFieldChange('alternatePhone', e.target.value)}
                    placeholder="e.g. 98220 55443"
                    className={`${fieldErrors.alternatePhone ? errorInputCls : inputCls} font-mono`}
                  />
                  {fieldErrors.alternatePhone && (
                    <p className="text-[10px] text-rose-600 mt-1 font-semibold">{fieldErrors.alternatePhone}</p>
                  )}
                </div>

                <div>
                  <label className={labelCls}>
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => handleFieldChange('email', e.target.value)}
                      placeholder="billing@company.com"
                      className={`${fieldErrors.email ? errorInputCls : inputCls} pl-9`}
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="text-[10px] text-rose-600 mt-1 font-semibold">{fieldErrors.email}</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 3. ADDRESS INFORMATION */}
          <div className="bg-slate-50/70 rounded-2xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('address')}
              className="w-full px-4 py-3 flex items-center justify-between text-left bg-slate-100/60 hover:bg-slate-100 transition"
            >
              <span className="flex items-center gap-2 font-extrabold uppercase tracking-wider text-slate-800 text-[11px]">
                <MapPin className="w-4 h-4 text-amber-600" />
                <span>3. Address Information</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  openSections.address ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openSections.address && (
              <div className="p-4 space-y-3.5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className={labelCls}>Billing Address {optTag}</label>
                    <textarea
                      rows={2}
                      value={formData.billingAddress}
                      onChange={(e) => handleFieldChange('billingAddress', e.target.value)}
                      placeholder="Registered office street, plot/building, landmark..."
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-bold text-slate-700">
                        Shipping Address {optTag}
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-brand-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sameAsBilling}
                          onChange={(e) => handleToggleSameAsBilling(e.target.checked)}
                          className="rounded text-brand-600 focus:ring-0 w-3.5 h-3.5"
                        />
                        <span>Shipping address same as billing address</span>
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      disabled={sameAsBilling}
                      value={sameAsBilling ? formData.billingAddress : formData.shippingAddress}
                      onChange={(e) => handleFieldChange('shippingAddress', e.target.value)}
                      placeholder="Site / delivery location address..."
                      className={`${inputCls} ${sameAsBilling ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
                  <div>
                    <label className={labelCls}>City {optTag}</label>
                    <input
                      type="text"
                      value={formData.city}
                      onChange={(e) => handleFieldChange('city', e.target.value)}
                      placeholder="e.g. Pune"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>State {optTag}</label>
                    <input
                      type="text"
                      value={formData.state}
                      onChange={(e) => handleFieldChange('state', e.target.value)}
                      placeholder="e.g. Maharashtra"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>PIN Code {optTag}</label>
                    <input
                      type="text"
                      maxLength={6}
                      value={formData.postalCode}
                      onChange={(e) => handleFieldChange('postalCode', e.target.value)}
                      placeholder="e.g. 411038"
                      className={`${fieldErrors.postalCode ? errorInputCls : inputCls} font-mono`}
                    />
                    {fieldErrors.postalCode && (
                      <p className="text-[10px] text-rose-600 mt-1 font-semibold">{fieldErrors.postalCode}</p>
                    )}
                  </div>

                  <div>
                    <label className={labelCls}>Country</label>
                    <input
                      type="text"
                      value={formData.country}
                      onChange={(e) => handleFieldChange('country', e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4. FINANCIAL INFORMATION (Optional) */}
          <div className="bg-slate-50/70 rounded-2xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('financial')}
              className="w-full px-4 py-3 flex items-center justify-between text-left bg-slate-100/60 hover:bg-slate-100 transition"
            >
              <span className="flex items-center gap-2 font-extrabold uppercase tracking-wider text-slate-800 text-[11px]">
                <CreditCard className="w-4 h-4 text-purple-600" />
                <span>4. Financial Information (Optional Commercials)</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  openSections.financial ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openSections.financial && (
              <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div>
                  <label className={labelCls}>Payment Terms {optTag}</label>
                  <select
                    value={formData.paymentTerms}
                    onChange={(e) => handleFieldChange('paymentTerms', e.target.value)}
                    className={inputCls}
                  >
                    <option value="Immediate">Immediate</option>
                    <option value="7 Days">7 Days</option>
                    <option value="15 Days">15 Days</option>
                    <option value="30 Days">30 Days</option>
                  </select>
                </div>

                <div>
                  <label className={labelCls}>Credit Limit (₹) {optTag}</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={formData.creditLimit}
                    onChange={(e) => handleFieldChange('creditLimit', e.target.value)}
                    placeholder="e.g. 500000"
                    className={`${fieldErrors.creditLimit ? errorInputCls : inputCls} font-mono`}
                  />
                  {fieldErrors.creditLimit && (
                    <p className="text-[10px] text-rose-600 mt-1 font-semibold">{fieldErrors.creditLimit}</p>
                  )}
                </div>

                <div>
                  <label className={labelCls}>Preferred Payment Mode {optTag}</label>
                  <select
                    value={formData.preferredPaymentMode}
                    onChange={(e) => handleFieldChange('preferredPaymentMode', e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Not Specified</option>
                    <option value="UPI">UPI</option>
                    <option value="NEFT">NEFT</option>
                    <option value="RTGS">RTGS</option>
                    <option value="IMPS">IMPS</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* 5. ACCOUNT MANAGEMENT */}
          <div className="bg-slate-50/70 rounded-2xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('management')}
              className="w-full px-4 py-3 flex items-center justify-between text-left bg-slate-100/60 hover:bg-slate-100 transition"
            >
              <span className="flex items-center gap-2 font-extrabold uppercase tracking-wider text-slate-800 text-[11px]">
                <ShieldCheck className="w-4 h-4 text-brand-600" />
                <span>5. Account Management & Ownership</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  openSections.management ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openSections.management && (
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className={labelCls}>Account Manager</label>
                  {canAssignAny ? (
                    <select
                      value={formData.assignedToId}
                      onChange={(e) => handleFieldChange('assignedToId', e.target.value)}
                      className={inputCls}
                    >
                      <option value={user?.id || ''}>Myself ({user?.name})</option>
                      {employees
                        .filter((emp) => emp.id !== user?.id)
                        .map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name} ({emp.employeeId || emp.role.replace('_', ' ')})
                          </option>
                        ))}
                    </select>
                  ) : (
                    <div className="w-full p-2.5 text-xs bg-slate-100 border border-slate-200 rounded-xl font-medium text-slate-700 flex items-center gap-1.5 cursor-not-allowed">
                      <UserCheck className="w-3.5 h-3.5 text-brand-600" />
                      <span>{user?.name} (Assigned to you)</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className={labelCls}>Client Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => handleFieldChange('status', e.target.value)}
                    className={inputCls}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                    <option value="ON_HOLD">On Hold</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className={labelCls}>Internal Notes {optTag}</label>
                  <textarea
                    rows={2}
                    value={formData.notes}
                    onChange={(e) => handleFieldChange('notes', e.target.value)}
                    placeholder="Onboarding instructions, commercial commitments, escalation preferences..."
                    className={inputCls}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Footer Buttons: Save Client, Save & Add Another, Cancel */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200">
            <p className="text-[11px] text-slate-400 font-medium">
              <span className="text-rose-500 font-bold">*</span> Required: Company Name, Contact Person, Primary Phone, Email Address.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50 transition disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => handleSubmit(true)}
                disabled={isSubmitting}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5 text-brand-600" />
                )}
                <span>Save &amp; Add Another</span>
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center gap-1.5 disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Save Client</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
