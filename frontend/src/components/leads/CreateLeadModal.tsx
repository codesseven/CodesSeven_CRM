import React, { useState, useEffect, useRef } from 'react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Industry, ServiceItem, User } from '../../types';
import {
  X,
  Building2,
  User as UserIcon,
  Briefcase,
  MapPin,
  ShieldCheck,
  Phone,
  MessageSquare,
  Mail,
  Globe,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Loader2,
  Tag,
  DollarSign,
  UserCheck,
  ChevronDown,
} from 'lucide-react';

interface CreateLeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
  industries: Industry[];
}

export const CreateLeadModal: React.FC<CreateLeadModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  industries,
}) => {
  const { user, isSuperAdmin, isAdmin, isSalesManager } = useAuth();
  const canAssignAny = isSuperAdmin || isAdmin || isSalesManager;

  // Active employees list for assignment
  const [employees, setEmployees] = useState<User[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);

  // Form State
  const initialForm = {
    // 1. Lead Information
    companyName: '',
    website: '',
    industryName: 'General Business',
    leadSource: 'Website',
    leadType: 'B2B', // B2B, B2C, Corporate

    // 2. Contact Information
    contactPerson: '',
    designation: '',
    phone: '',
    whatsappNumber: '',
    alternatePhone: '',
    email: '',

    // 3. Business Requirements
    serviceRequirement: '',
    budget: '',
    decisionMaker: '',
    expectedClosingDate: '',
    notes: '',

    // 4. Location Details
    city: '',
    state: 'Maharashtra',
    pincode: '',
    address: '',

    // 5. Sales Management & Assignment
    priority: 'MEDIUM',
    status: 'NEW',
    assignedToId: user?.id || '',
    nextFollowUpDate: '',
  };

  const [formData, setFormData] = useState(initialForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Duplicate Lead Detection
  const [duplicateMatches, setDuplicateMatches] = useState<any[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);
  const [allowDuplicateOverride, setAllowDuplicateOverride] = useState(false);
  const duplicateTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch active employees & active services if modal opens
  useEffect(() => {
    if (isOpen) {
      if (canAssignAny) {
        setLoadingEmployees(true);
        api
          .get('/users/employees?status=true')
          .then((res) => {
            setEmployees(res.data.data || []);
          })
          .catch(console.error)
          .finally(() => setLoadingEmployees(false));
      }

      api
        .get('/catalog/services?activeOnly=true')
        .then((res) => setServices(res.data.data || []))
        .catch(() => {});

      // Initialize form with defaults
      setFormData({
        ...initialForm,
        industryName: industries.length > 0 ? industries[0].name : 'General Business',
        assignedToId: user?.id || '',
      });
      setFieldErrors({});
      setDuplicateMatches([]);
      setAllowDuplicateOverride(false);
    }
  }, [isOpen]);

  // Duplicate Check trigger
  const runDuplicateCheck = (phoneVal: string, emailVal: string, companyVal: string) => {
    if (duplicateTimeoutRef.current) clearTimeout(duplicateTimeoutRef.current);

    const cleanP = phoneVal.replace(/[^\d]/g, '').slice(-10);
    const cleanE = emailVal.trim();
    const cleanC = companyVal.trim();

    if (cleanP.length < 10 && !cleanE && cleanC.length < 3) {
      setDuplicateMatches([]);
      return;
    }

    duplicateTimeoutRef.current = setTimeout(async () => {
      setCheckingDuplicate(true);
      try {
        const params = new URLSearchParams();
        if (cleanP.length >= 10) params.append('phone', cleanP);
        if (cleanE) params.append('email', cleanE);
        if (cleanC.length >= 3) params.append('companyName', cleanC);

        const res = await api.get(`/leads/check-duplicate?${params.toString()}`);
        if (res.data.isDuplicate) {
          setDuplicateMatches(res.data.matches || []);
        } else {
          setDuplicateMatches([]);
        }
      } catch (e) {
        console.error('Duplicate check error:', e);
      } finally {
        setCheckingDuplicate(false);
      }
    }, 400);
  };

  const handleInputChange = (field: string, value: string) => {
    const updated = { ...formData, [field]: value };

    // Clear specific field error
    if (fieldErrors[field]) {
      const errs = { ...fieldErrors };
      delete errs[field];
      setFieldErrors(errs);
    }

    // WhatsApp auto-sync if user hasn't explicitly customized it
    if (field === 'phone') {
      if (!formData.whatsappNumber || formData.whatsappNumber === formData.phone) {
        updated.whatsappNumber = value;
      }
      runDuplicateCheck(value, formData.email, formData.companyName);
    } else if (field === 'email') {
      runDuplicateCheck(formData.phone, value, formData.companyName);
    } else if (field === 'companyName') {
      runDuplicateCheck(formData.phone, formData.email, value);
    }

    setFormData(updated);
  };

  // Form Validation
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    // 1. Mandatory Fields
    if (!formData.companyName.trim()) {
      errors.companyName = 'Company / Business Name is required';
    }

    if (!formData.contactPerson.trim()) {
      errors.contactPerson = 'Contact Person Name is required';
    }

    if (!formData.phone.trim()) {
      errors.phone = 'Primary Phone Number is required';
    } else {
      const cleanPhone = formData.phone.replace(/[\s-]/g, '');
      const INDIAN_PHONE_REGEX = /^(?:\+91|91)?[6-9]\d{9}$/;
      if (!INDIAN_PHONE_REGEX.test(cleanPhone)) {
        errors.phone = 'Enter a valid 10-digit Indian mobile number (starts with 6, 7, 8, 9)';
      }
    }

    // 2. Email format validation
    if (formData.email.trim()) {
      const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!EMAIL_REGEX.test(formData.email.trim())) {
        errors.email = 'Enter a valid email address';
      }
    }

    // 3. PIN Code validation
    if (formData.pincode.trim()) {
      const PINCODE_REGEX = /^\d{6}$/;
      if (!PINCODE_REGEX.test(formData.pincode.trim())) {
        errors.pincode = 'PIN Code must be exactly 6 digits';
      }
    }

    // 4. Positive budget validation
    if (formData.budget.trim()) {
      const b = Number(formData.budget);
      if (isNaN(b) || b < 0) {
        errors.budget = 'Budget must be a positive number';
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const submitLead = async (saveAndAddAnother = false) => {
    if (!validateForm()) return;

    // Check duplicate warning
    if (duplicateMatches.length > 0 && !allowDuplicateOverride) {
      alert('A potential duplicate lead was detected. Please review the matching lead record below or check the override box to proceed.');
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanPhone = formData.phone.replace(/[\s-]/g, '');
      const finalWhatsApp = formData.whatsappNumber.trim() ? formData.whatsappNumber.trim() : cleanPhone;

      const payload = {
        companyName: formData.companyName.trim(),
        website: formData.website.trim() || undefined,
        industryName: formData.industryName,
        leadSource: formData.leadSource,
        leadType: formData.leadType,

        contactPerson: formData.contactPerson.trim(),
        designation: formData.designation.trim() || undefined,
        phone: cleanPhone,
        whatsappNumber: finalWhatsApp,
        alternatePhone: formData.alternatePhone.trim() || undefined,
        email: formData.email.trim() || undefined,

        serviceRequirement: formData.serviceRequirement.trim() || undefined,
        budget: formData.budget ? Number(formData.budget) : 0,
        decisionMaker: formData.decisionMaker.trim() || undefined,
        expectedClosingDate: formData.expectedClosingDate || undefined,
        notes: formData.notes.trim() || undefined,

        city: formData.city.trim() || undefined,
        state: formData.state.trim() || 'Maharashtra',
        pincode: formData.pincode.trim() || undefined,
        address: formData.address.trim() || undefined,

        priority: formData.priority,
        status: formData.status,
        assignedToId: canAssignAny ? formData.assignedToId : user?.id,
        nextFollowUpDate: formData.nextFollowUpDate || undefined,
        allowDuplicate: allowDuplicateOverride,
      };

      const res = await api.post('/leads', payload);
      const createdLead = res.data.data;
      onSuccess(`Business Lead ${createdLead?.leadId || ''} created and assigned successfully!`);

      if (saveAndAddAnother) {
        // Reset form for next entry
        setFormData({
          ...initialForm,
          industryName: formData.industryName,
          leadSource: formData.leadSource,
          leadType: formData.leadType,
          assignedToId: formData.assignedToId,
        });
        setFieldErrors({});
        setDuplicateMatches([]);
        setAllowDuplicateOverride(false);
      } else {
        onClose();
      }
    } catch (err: any) {
      if (err?.response?.data?.isDuplicate) {
        setDuplicateMatches([err.response.data.duplicateLead]);
        alert(err.response.data.message || 'Duplicate lead detected!');
      } else {
        alert(err?.response?.data?.message || 'Failed to create business lead');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-slate-200 flex flex-col">
        {/* Modal Header */}
        <div className="flex items-start justify-between pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black text-slate-900 tracking-tight">
                Create New Business Lead
              </h2>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200 uppercase tracking-wider">
                Enterprise Lead Acquisition
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Capture verified business leads with automated CS-LD ID generation, duplicate detection, and employee assignment.
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Duplicate Detection Alert Banner */}
        {duplicateMatches.length > 0 && (
          <div className="mt-4 p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs space-y-2 animate-fadeIn">
            <div className="flex items-center gap-2 font-bold text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Potential Duplicate Lead Record Detected ({duplicateMatches.length} match found)</span>
            </div>
            <div className="space-y-1.5 pl-6">
              {duplicateMatches.map((m, idx) => (
                <div key={idx} className="bg-white/80 p-2 rounded-lg border border-amber-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-brand-700">{m.leadId}</span> • <strong>{m.companyName}</strong> ({m.contactPerson}) • Phone: {m.phone}
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-slate-500">Assigned: <strong>{m.assignedTo?.name || 'Unassigned'}</strong></span>
                    <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded font-semibold text-[10px]">{m.status}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="pt-2 pl-6 flex items-center gap-2">
              <label className="flex items-center gap-2 font-semibold text-amber-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowDuplicateOverride}
                  onChange={(e) => setAllowDuplicateOverride(e.target.checked)}
                  className="rounded text-brand-600 focus:ring-0 w-4 h-4"
                />
                <span>I confirm this is an intentional new lead (Super Admin / Staff Override)</span>
              </label>
            </div>
          </div>
        )}

        {/* 5-Section Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitLead(false);
          }}
          className="mt-4 space-y-6 text-xs"
        >
          {/* ======================================================== */}
          {/* SECTION 1: LEAD INFORMATION */}
          {/* ======================================================== */}
          <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-200/80">
              <Building2 className="w-4 h-4 text-brand-600" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                1. Lead Information
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Company Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Company / Business Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.companyName}
                  onChange={(e) => handleInputChange('companyName', e.target.value)}
                  placeholder="e.g. Paranjape Schemes Construction Ltd."
                  className={`w-full p-2.5 text-xs bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 font-semibold ${
                    fieldErrors.companyName ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-brand-500'
                  }`}
                />
                {fieldErrors.companyName && (
                  <p className="text-[10px] text-rose-500 mt-1 font-semibold">{fieldErrors.companyName}</p>
                )}
              </div>

              {/* Company Website */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Company Website
                </label>
                <div className="relative">
                  <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={formData.website}
                    onChange={(e) => handleInputChange('website', e.target.value)}
                    placeholder="e.g. https://www.paranjape.com"
                    className="w-full pl-9 pr-3 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  />
                </div>
              </div>

              {/* Industry Sector */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Industry Sector *
                </label>
                <select
                  required
                  value={formData.industryName}
                  onChange={(e) => handleInputChange('industryName', e.target.value)}
                  className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-medium"
                >
                  {industries.length > 0 ? (
                    industries.map((ind) => (
                      <option key={ind.id} value={ind.name}>
                        {ind.name}
                      </option>
                    ))
                  ) : (
                    <option value="Other">Other</option>
                  )}
                </select>
              </div>

              {/* Lead Source & Lead Type */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Lead Source *
                  </label>
                  <select
                    value={formData.leadSource}
                    onChange={(e) => handleInputChange('leadSource', e.target.value)}
                    className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  >
                    <option value="Website">Website</option>
                    <option value="Google">Google</option>
                    <option value="Facebook">Facebook</option>
                    <option value="Instagram">Instagram</option>
                    <option value="LinkedIn">LinkedIn</option>
                    <option value="Referral">Referral</option>
                    <option value="Cold Calling">Cold Calling</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Lead Type *
                  </label>
                  <select
                    value={formData.leadType}
                    onChange={(e) => handleInputChange('leadType', e.target.value)}
                    className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-bold"
                  >
                    <option value="B2B">B2B</option>
                    <option value="B2C">B2C</option>
                    <option value="Corporate">Corporate</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* ======================================================== */}
          {/* SECTION 2: CONTACT INFORMATION */}
          {/* ======================================================== */}
          <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-200/80">
              <UserIcon className="w-4 h-4 text-emerald-600" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                2. Contact Information
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {/* Contact Person Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Contact Person Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.contactPerson}
                  onChange={(e) => handleInputChange('contactPerson', e.target.value)}
                  placeholder="e.g. Shashank Paranjape"
                  className={`w-full p-2.5 text-xs bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 ${
                    fieldErrors.contactPerson ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-brand-500'
                  }`}
                />
                {fieldErrors.contactPerson && (
                  <p className="text-[10px] text-rose-500 mt-1 font-semibold">{fieldErrors.contactPerson}</p>
                )}
              </div>

              {/* Designation */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Designation / Role
                </label>
                <input
                  type="text"
                  value={formData.designation}
                  onChange={(e) => handleInputChange('designation', e.target.value)}
                  placeholder="e.g. Managing Director / CTO"
                  className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>

              {/* Primary Phone */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Primary Phone Number *
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={formData.phone}
                    onChange={(e) => handleInputChange('phone', e.target.value)}
                    placeholder="+91 98220 11420"
                    className={`w-full pl-9 pr-3 py-2.5 text-xs bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 font-mono font-bold ${
                      fieldErrors.phone ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-brand-500'
                    }`}
                  />
                </div>
                {fieldErrors.phone && (
                  <p className="text-[10px] text-rose-500 mt-1 font-semibold">{fieldErrors.phone}</p>
                )}
              </div>

              {/* WhatsApp Number (auto-fallback) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  WhatsApp Number
                </label>
                <div className="relative">
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={formData.whatsappNumber}
                    onChange={(e) => handleInputChange('whatsappNumber', e.target.value)}
                    placeholder="Defaults to Primary Phone"
                    className="w-full pl-9 pr-3 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-mono"
                  />
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5">Empty = automatically uses Primary Phone</p>
              </div>

              {/* Alternate Phone Number */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alternate Phone Number
                </label>
                <input
                  type="tel"
                  value={formData.alternatePhone}
                  onChange={(e) => handleInputChange('alternatePhone', e.target.value)}
                  placeholder="e.g. 020-25667788"
                  className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-mono"
                />
              </div>

              {/* Email Address */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => handleInputChange('email', e.target.value)}
                    placeholder="contact@company.com"
                    className={`w-full pl-9 pr-3 py-2.5 text-xs bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 ${
                      fieldErrors.email ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-brand-500'
                    }`}
                  />
                </div>
                {fieldErrors.email && (
                  <p className="text-[10px] text-rose-500 mt-1 font-semibold">{fieldErrors.email}</p>
                )}
              </div>
            </div>
          </div>

          {/* ======================================================== */}
          {/* SECTION 3: BUSINESS REQUIREMENTS */}
          {/* ======================================================== */}
          <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-200/80">
              <Briefcase className="w-4 h-4 text-purple-600" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                3. Business Requirements & Commercials
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {/* Service Requirement & Catalog Quick-Select */}
              <div className="md:col-span-2 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Service Requirement / Solution Requested
                  </label>
                  {services.length > 0 && (
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const srv = services.find((s) => s.id === e.target.value);
                        if (srv) {
                          setFormData((prev) => ({
                            ...prev,
                            serviceRequirement: srv.name,
                            budget: prev.budget ? prev.budget : String(srv.basePrice || ''),
                          }));
                        }
                      }}
                      className="px-2 py-1 text-[11px] bg-brand-50 text-brand-700 border border-brand-200 rounded-lg font-semibold"
                    >
                      <option value="">Quick-fill from Service Catalog...</option>
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.industry?.name || s.category}) — ₹{Number(s.basePrice).toLocaleString('en-IN')}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <input
                  type="text"
                  value={formData.serviceRequirement}
                  onChange={(e) => handleInputChange('serviceRequirement', e.target.value)}
                  placeholder="e.g. Enterprise Cloud ERP, Mobile Field App, AI Assistant..."
                  className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>

              {/* Estimated Budget */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Estimated Budget (₹)
                </label>
                <div className="relative">
                  <span className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 font-bold font-mono">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={formData.budget}
                    onChange={(e) => handleInputChange('budget', e.target.value)}
                    placeholder="e.g. 500000"
                    className={`w-full pl-8 pr-3 py-2.5 text-xs bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 font-mono font-bold ${
                      fieldErrors.budget ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-brand-500'
                    }`}
                  />
                </div>
                {fieldErrors.budget && (
                  <p className="text-[10px] text-rose-500 mt-1 font-semibold">{fieldErrors.budget}</p>
                )}
              </div>

              {/* Decision Maker Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Decision Maker Name
                </label>
                <input
                  type="text"
                  value={formData.decisionMaker}
                  onChange={(e) => handleInputChange('decisionMaker', e.target.value)}
                  placeholder="e.g. Board of Directors / CEO"
                  className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>

              {/* Expected Closing Date */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Expected Closing Date
                </label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="date"
                    value={formData.expectedClosingDate}
                    onChange={(e) => handleInputChange('expectedClosingDate', e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  />
                </div>
              </div>

              {/* Requirement Notes & Discussion */}
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Requirement Notes & Technical Scope Discussion
                </label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => handleInputChange('notes', e.target.value)}
                  placeholder="Client objectives, current challenges, technical stack requested, initial discovery call notes..."
                  className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>
            </div>
          </div>

          {/* ======================================================== */}
          {/* SECTION 4: LOCATION DETAILS */}
          {/* ======================================================== */}
          <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-200/80">
              <MapPin className="w-4 h-4 text-amber-600" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                4. Location Details
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {/* City */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={formData.city}
                  onChange={(e) => handleInputChange('city', e.target.value)}
                  placeholder="e.g. Pune / Mumbai"
                  className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>

              {/* State */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  State
                </label>
                <input
                  type="text"
                  value={formData.state}
                  onChange={(e) => handleInputChange('state', e.target.value)}
                  placeholder="e.g. Maharashtra"
                  className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>

              {/* PIN Code */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  PIN Code
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={formData.pincode}
                  onChange={(e) => handleInputChange('pincode', e.target.value)}
                  placeholder="e.g. 411038"
                  className={`w-full p-2.5 text-xs bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 font-mono ${
                    fieldErrors.pincode ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-brand-500'
                  }`}
                />
                {fieldErrors.pincode && (
                  <p className="text-[10px] text-rose-500 mt-1 font-semibold">{fieldErrors.pincode}</p>
                )}
              </div>

              {/* Complete Business Address */}
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Complete Business Address
                </label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => handleInputChange('address', e.target.value)}
                  placeholder="Office No. / Building, Road, Landmark, Industrial Area..."
                  className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>
            </div>
          </div>

          {/* ======================================================== */}
          {/* SECTION 5: SALES MANAGEMENT & ASSIGNMENT */}
          {/* ======================================================== */}
          <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-200/80">
              <ShieldCheck className="w-4 h-4 text-brand-600" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                5. Sales Management & Role-Based Assignment
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
              {/* Lead Priority */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Lead Priority
                </label>
                <select
                  value={formData.priority}
                  onChange={(e) => handleInputChange('priority', e.target.value)}
                  className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-bold"
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>

              {/* Lead Status */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Lead Status
                </label>
                <select
                  value={formData.status}
                  onChange={(e) => handleInputChange('status', e.target.value)}
                  className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-semibold"
                >
                  <option value="NEW">New</option>
                  <option value="CONTACTED">Contacted</option>
                  <option value="INTERESTED">Interested</option>
                  <option value="NEGOTIATION">Negotiation</option>
                  <option value="PROPOSAL_SENT">Proposal Sent</option>
                  <option value="WON">Won (Converted)</option>
                  <option value="LOST">Lost</option>
                </select>
              </div>

              {/* Assigned Employee (Role-based) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Employee *
                </label>
                {canAssignAny ? (
                  <select
                    value={formData.assignedToId}
                    onChange={(e) => handleInputChange('assignedToId', e.target.value)}
                    className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-medium"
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
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {canAssignAny ? 'Super Admin can assign to any active team member' : 'Leads created by employee are assigned to self'}
                </p>
              </div>

              {/* Next Follow-up Date */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Next Follow-up Date
                </label>
                <input
                  type="datetime-local"
                  value={formData.nextFollowUpDate}
                  onChange={(e) => handleInputChange('nextFollowUpDate', e.target.value)}
                  className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-medium"
                />
              </div>
            </div>
          </div>

          {/* Action Buttons: Save Lead, Save & Add Another, Cancel */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200">
            <p className="text-[11px] text-slate-400 font-medium">
              * Required fields: Company Name, Contact Person, Primary Phone, Industry Sector.
            </p>

            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold rounded-xl transition disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => submitLead(true)}
                disabled={isSubmitting}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5 text-brand-600" />}
                <span>Save & Add Another</span>
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-md shadow-brand-500/20 transition flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Allocating ID & Saving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Save Lead</span>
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
