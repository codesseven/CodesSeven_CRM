import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  X,
  Phone,
  MessageSquare,
  Mail,
  Pencil,
  Building2,
  Clock,
  FileText,
  FileSpreadsheet,
  CheckSquare,
  User,
  Tag,
  Briefcase,
  MapPin,
  ShieldCheck,
  UserCheck,
  Calendar,
  Globe,
  ExternalLink,
  Copy,
  Check,
  Loader2,
  Trash2,
  Save,
  CheckCircle,
  AlertTriangle
} from 'lucide-react';

// ─── Types ───────────────────────────────────────────────────────────────────
export interface DashboardLead {
  id: string;
  leadId: string;
  companyName: string;
  industryName?: string | null;
  contactPerson: string;
  designation?: string | null;
  phone: string;
  whatsappNumber?: string | null;
  alternatePhone?: string | null;
  email?: string | null;
  website?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  serviceRequirement?: string | null;
  leadSource?: string;
  leadType?: string;
  decisionMaker?: string | null;
  expectedClosingDate?: string | null;
  budget?: number | null;
  priority?: string;
  status: string;
  assignedToId?: string | null;
  assignedTo?: { id: string; name: string; employeeId?: string };
  nextFollowUpDate?: string | null;
  createdAt?: string;
  notes?: string | null;
}

// ─── Toast Notification ───────────────────────────────────────────────────────
export const Toast: React.FC<{ message: string; type: 'success' | 'error'; onClose: () => void }> = ({ message, type, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3500);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className={`fixed bottom-5 right-5 z-[9999] flex items-center gap-3 px-4 py-3 rounded-xl shadow-2xl border text-sm font-semibold animate-fadeIn ${
      type === 'success'
        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
        : 'bg-rose-50 border-rose-200 text-rose-800'
    }`}>
      {type === 'success' ? <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />}
      <span>{message}</span>
      <button onClick={onClose} className="ml-1 text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
    </div>
  );
};

// ─── Total Lead Profile Modal ─────────────────────────────────────────────────
export const ViewLeadModal: React.FC<{
  lead: DashboardLead;
  onClose: () => void;
  onEdit?: (lead: DashboardLead) => void;
}> = ({ lead, onClose, onEdit }) => {
  const [fullLead, setFullLead] = useState<any>(null);
  const [loadingProfile, setLoadingProfile] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'TIMELINE' | 'FOLLOWUPS' | 'COMMERCIALS' | 'TASKS'>('OVERVIEW');
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    setLoadingProfile(true);
    api.get(`/leads/${lead.id}`)
      .then((res) => {
        if (isMounted) {
          setFullLead(res.data.data);
        }
      })
      .catch((err) => {
        console.error('Failed to load total lead profile:', err);
      })
      .finally(() => {
        if (isMounted) setLoadingProfile(false);
      });
    return () => { isMounted = false; };
  }, [lead.id]);

  const d = fullLead || lead;

  const copyLeadId = () => {
    if (d?.leadId) {
      navigator.clipboard.writeText(d.leadId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const statusColor = (s: string) => {
    if (s === 'WON') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (s === 'NEW') return 'bg-blue-100 text-blue-800 border-blue-200';
    if (s === 'LOST') return 'bg-rose-100 text-rose-800 border-rose-200';
    if (s === 'PROPOSAL_SENT') return 'bg-purple-100 text-purple-800 border-purple-200';
    if (s === 'NEGOTIATION') return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    return 'bg-amber-100 text-amber-800 border-amber-200';
  };

  const priorityColor = (p?: string) => {
    if (p === 'URGENT' || p === 'HIGH') return 'bg-rose-50 text-rose-700 border-rose-200';
    if (p === 'MEDIUM') return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-slate-50 text-slate-700 border-slate-200';
  };

  const cleanPhone = (d?.whatsappNumber || d?.phone || '').replace(/[^0-9]/g, '');

  const Field: React.FC<{ label: string; value?: React.ReactNode; icon?: any }> = ({ label, value, icon: Icon }) => (
    <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-100">
      <div className="flex items-center gap-1.5 text-slate-400 mb-1">
        {Icon && <Icon className="w-3.5 h-3.5" />}
        <p className="text-[10px] font-bold uppercase tracking-wider">{label}</p>
      </div>
      <div className="text-xs font-semibold text-slate-900 break-words">
        {value || <span className="text-slate-400 font-normal">—</span>}
      </div>
    </div>
  );

  const followUpsCount = d.followUps?.length || 0;
  const activitiesCount = d.leadActivities?.length || 0;
  const commercialsCount = (d.proposals?.length || 0) + (d.quotations?.length || 0);
  const tasksCount = d.tasks?.length || 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] sm:max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 flex flex-col">
        {/* ── Header ── */}
        <div className="p-4 sm:p-6 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-slate-50/50">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-br from-brand-600 to-accent-blue text-white font-extrabold text-sm sm:text-base flex items-center justify-center shrink-0 shadow-md shadow-brand-500/20">
                {d.companyName ? d.companyName.substring(0, 2).toUpperCase() : 'LD'}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  {/* Lead ID with Copy */}
                  <button
                    onClick={copyLeadId}
                    type="button"
                    className="inline-flex items-center gap-1 font-mono text-xs font-bold text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 px-2 py-0.5 rounded-lg transition"
                    title="Click to copy Lead ID"
                  >
                    <span>{d.leadId}</span>
                    {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-brand-500" />}
                  </button>

                  {/* Status Badge */}
                  <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${statusColor(d.status)}`}>
                    {d.status}
                  </span>

                  {/* Priority Badge */}
                  {d.priority && (
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${priorityColor(d.priority)}`}>
                      {d.priority} Priority
                    </span>
                  )}

                  {/* Converted Client Tag */}
                  {d.isConverted && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Converted Client
                    </span>
                  )}
                </div>

                <h2 className="text-lg sm:text-xl font-black text-slate-900 break-words leading-tight">
                  {d.companyName}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                  <span>{d.industryName || 'Industry Not Specified'}</span>
                  <span>•</span>
                  <span>Contact: <strong className="text-slate-700 font-semibold">{d.contactPerson}</strong></span>
                  {loadingProfile && (
                    <span className="text-[11px] text-brand-600 inline-flex items-center gap-1 font-medium">
                      <Loader2 className="w-3 h-3 animate-spin" /> Syncing total profile...
                    </span>
                  )}
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition shrink-0"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Quick Action Strip */}
          <div className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-100 flex-wrap">
            {d.phone && (
              <a
                href={`tel:${d.phone}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-semibold rounded-lg border border-brand-200 transition"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call ({d.phone})</span>
              </a>
            )}

            {cleanPhone && (
              <a
                href={`https://wa.me/${cleanPhone}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold rounded-lg border border-emerald-200 transition"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            )}

            {d.email && (
              <a
                href={`mailto:${d.email}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 transition"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email</span>
              </a>
            )}

            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(d)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-semibold rounded-lg border border-amber-200 transition ml-auto"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Lead</span>
              </button>
            )}
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-1 sm:gap-2 mt-4 border-b border-slate-200 text-xs font-bold overflow-x-auto no-scrollbar whitespace-nowrap">
            <button
              onClick={() => setActiveTab('OVERVIEW')}
              className={`pb-2.5 px-2.5 transition flex items-center gap-1.5 border-b-2 ${
                activeTab === 'OVERVIEW'
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Profile & Business</span>
            </button>

            <button
              onClick={() => setActiveTab('TIMELINE')}
              className={`pb-2.5 px-2.5 transition flex items-center gap-1.5 border-b-2 ${
                activeTab === 'TIMELINE'
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Activity Timeline ({activitiesCount})</span>
            </button>

            <button
              onClick={() => setActiveTab('FOLLOWUPS')}
              className={`pb-2.5 px-2.5 transition flex items-center gap-1.5 border-b-2 ${
                activeTab === 'FOLLOWUPS'
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>Follow-ups ({followUpsCount})</span>
            </button>

            <button
              onClick={() => setActiveTab('COMMERCIALS')}
              className={`pb-2.5 px-2.5 transition flex items-center gap-1.5 border-b-2 ${
                activeTab === 'COMMERCIALS'
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>Deals & Documents ({commercialsCount})</span>
            </button>

            <button
              onClick={() => setActiveTab('TASKS')}
              className={`pb-2.5 px-2.5 transition flex items-center gap-1.5 border-b-2 ${
                activeTab === 'TASKS'
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <CheckSquare className="w-4 h-4" />
              <span>Tasks ({tasksCount})</span>
            </button>
          </div>
        </div>

        {/* ── Body: Tab Contents ── */}
        <div className="p-4 sm:p-6 space-y-5 flex-1 overflow-y-auto">
          {/* TAB 1: OVERVIEW & DETAILS */}
          {activeTab === 'OVERVIEW' && (
            <div className="space-y-5">
              {/* Key Financial & Pipeline Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-brand-50/60 p-3.5 rounded-xl border border-brand-100">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-brand-600">Estimated Budget</p>
                  <p className="text-base sm:text-lg font-black text-brand-900 mt-0.5">
                    {d.budget ? `₹${Number(d.budget).toLocaleString('en-IN')}` : 'Flexible'}
                  </p>
                </div>

                <div className="bg-emerald-50/60 p-3.5 rounded-xl border border-emerald-100">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Current Status</p>
                  <p className="text-base sm:text-lg font-black text-emerald-900 mt-0.5">
                    {d.status}
                  </p>
                </div>

                <div className="bg-amber-50/60 p-3.5 rounded-xl border border-amber-100">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600">Lead Priority</p>
                  <p className="text-base sm:text-lg font-black text-amber-900 mt-0.5">
                    {d.priority || 'MEDIUM'}
                  </p>
                </div>

                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Next Follow-Up</p>
                  <p className="text-xs sm:text-sm font-black text-slate-800 mt-1">
                    {d.nextFollowUpDate
                      ? new Date(d.nextFollowUpDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                      : 'None Scheduled'}
                  </p>
                </div>
              </div>

              {/* Contact Information */}
              <div>
                <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-brand-600" />
                  <span>Contact Information</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  <Field label="Contact Person" value={d.contactPerson} icon={User} />
                  <Field label="Designation" value={d.designation} icon={Briefcase} />
                  <Field
                    label="Primary Phone"
                    value={d.phone ? <a href={`tel:${d.phone}`} className="text-brand-600 hover:underline">{d.phone}</a> : null}
                    icon={Phone}
                  />
                  <Field
                    label="WhatsApp Number"
                    value={cleanPhone ? <a href={`https://wa.me/${cleanPhone}`} target="_blank" rel="noopener noreferrer" className="text-emerald-600 hover:underline">{d.whatsappNumber || d.phone}</a> : null}
                    icon={MessageSquare}
                  />
                  <Field label="Alternate Phone" value={d.alternatePhone} icon={Phone} />
                  <Field
                    label="Email Address"
                    value={d.email ? <a href={`mailto:${d.email}`} className="text-brand-600 hover:underline">{d.email}</a> : null}
                    icon={Mail}
                  />
                  <Field
                    label="Website"
                    value={d.website ? <a href={d.website.startsWith('http') ? d.website : `https://${d.website}`} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline inline-flex items-center gap-1">{d.website} <ExternalLink className="w-3 h-3" /></a> : null}
                    icon={Globe}
                  />
                  <Field label="Industry Sector" value={d.industryName} icon={Tag} />
                  <Field label="Lead Type" value={d.leadType || 'B2B'} icon={Building2} />
                </div>
              </div>

              {/* Requirement & Sourcing */}
              <div>
                <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-brand-600" />
                  <span>Service Requirements & Source</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  <Field label="Requirement / Project Scope" value={d.serviceRequirement} icon={Briefcase} />
                  <Field label="Decision Maker" value={d.decisionMaker} icon={UserCheck} />
                  <Field
                    label="Expected Closing Date"
                    value={d.expectedClosingDate ? new Date(d.expectedClosingDate).toLocaleDateString('en-IN') : null}
                    icon={Calendar}
                  />
                  <Field label="Lead Source" value={d.leadSource} icon={Tag} />
                  <Field label="Source Reference / URL" value={d.sourceUrl} icon={Globe} />
                </div>
              </div>

              {/* Location Details */}
              <div>
                <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-brand-600" />
                  <span>Location & Address</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <Field label="City" value={d.city} icon={MapPin} />
                  <Field label="State / Region" value={d.state || 'Maharashtra'} icon={MapPin} />
                  <Field label="PIN Code" value={d.pincode} icon={MapPin} />
                  <Field label="Office / Site Address" value={d.address} icon={MapPin} />
                </div>
              </div>

              {/* Staff Assignment & System Audit */}
              <div>
                <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-brand-600" />
                  <span>Account Officer & Governance</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <Field
                    label="Assigned Officer"
                    value={d.assignedTo ? `${d.assignedTo.name} (${d.assignedTo.employeeId || 'Staff'})` : 'Unassigned'}
                    icon={UserCheck}
                  />
                  <Field
                    label="Created By"
                    value={d.createdBy?.name || 'System / Direct'}
                    icon={User}
                  />
                  <Field
                    label="Date Recorded"
                    value={d.createdAt ? new Date(d.createdAt).toLocaleString('en-IN') : null}
                    icon={Calendar}
                  />
                </div>
              </div>

              {/* Notes & Requirements Discussion */}
              {d.notes && (
                <div>
                  <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-brand-600" />
                    <span>Client Requirements Discussion & Remarks</span>
                  </h4>
                  <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                    {d.notes}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 1.5: ACTIVITY TIMELINE */}
          {activeTab === 'TIMELINE' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <p className="text-xs font-bold text-slate-700">Lead Audit & Activity Timeline ({activitiesCount})</p>
                <span className="text-[10px] text-slate-400">Real-time creation, reassignment, status & budget logs</span>
              </div>

              {activitiesCount === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  <ShieldCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-semibold text-slate-600">No activity logs recorded yet</p>
                </div>
              ) : (
                <div className="relative pl-6 border-l-2 border-slate-200 space-y-4 my-2">
                  {d.leadActivities.map((act: any) => (
                    <div key={act.id} className="relative bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <span className="absolute -left-[31px] top-3 w-3.5 h-3.5 rounded-full bg-brand-600 border-2 border-white shadow-xs"></span>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 bg-brand-50 text-brand-700 rounded border border-brand-200">
                          {act.type.replace('_', ' ')}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {new Date(act.createdAt).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-800">{act.remarks || act.type}</p>
                      {(act.oldValue || act.newValue) && (
                        <div className="flex items-center gap-2 text-[11px] mt-1 font-mono bg-white p-1.5 rounded border border-slate-100">
                          {act.oldValue && <span className="text-rose-600 line-through">{act.oldValue}</span>}
                          {act.oldValue && act.newValue && <span className="text-slate-400">→</span>}
                          {act.newValue && <span className="text-emerald-600 font-bold">{act.newValue}</span>}
                        </div>
                      )}
                      {act.user && (
                        <p className="text-[10px] text-slate-500 mt-1.5">
                          By: <strong>{act.user.name}</strong> ({act.user.role?.replace('_', ' ')})
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: FOLLOW-UPS & CRM CALLS */}
          {activeTab === 'FOLLOWUPS' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <p className="text-xs font-bold text-slate-700">Follow-up Call & Meeting Records ({followUpsCount})</p>
                <span className="text-[10px] text-slate-400">Chronological communication stream</span>
              </div>

              {followUpsCount === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-semibold text-slate-600">No follow-ups recorded yet</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Follow-up calls and meetings for this lead will appear here.</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {d.followUps.map((fu: any) => (
                    <div key={fu.id} className="p-3 bg-slate-50 hover:bg-slate-100/70 rounded-xl border border-slate-200 transition">
                      <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] font-bold text-brand-700 bg-white px-2 py-0.5 rounded border border-brand-200">
                            {fu.followupId || 'FOLLOWUP'}
                          </span>
                          <span className="text-xs font-bold text-slate-900 uppercase">
                            {fu.type}
                          </span>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          fu.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' :
                          fu.status === 'PENDING' ? 'bg-amber-100 text-amber-800' :
                          'bg-slate-100 text-slate-700'
                        }`}>
                          {fu.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">{fu.remarks || 'No remarks logged.'}</p>
                      {fu.outcome && (
                        <p className="text-[11px] text-slate-500 mt-1">
                          Outcome: <strong className="text-slate-800">{fu.outcome}</strong>
                        </p>
                      )}
                      <p className="text-[10px] text-slate-400 mt-2 font-mono">
                        Scheduled: {new Date(fu.scheduledAt).toLocaleString('en-IN')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: COMMERCIALS & DOCUMENTS */}
          {activeTab === 'COMMERCIALS' && (
            <div className="space-y-4">
              {/* Proposals */}
              <div>
                <h5 className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-brand-600" />
                  <span>Proposals Generated ({d.proposals?.length || 0})</span>
                </h5>
                {(!d.proposals || d.proposals.length === 0) ? (
                  <p className="text-xs text-slate-400 p-3 bg-slate-50 rounded-xl border border-slate-100">No proposals linked to this lead.</p>
                ) : (
                  <div className="space-y-2">
                    {d.proposals.map((prop: any) => (
                      <div key={prop.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold text-slate-900">{prop.title}</p>
                          <p className="text-[10px] text-slate-500 font-mono mt-0.5">{prop.proposalId} • v{prop.version}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-black text-brand-700">₹{Number(prop.totalAmount || 0).toLocaleString('en-IN')}</p>
                          <span className="text-[10px] font-bold text-slate-500 uppercase">{prop.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quotations */}
              <div>
                <h5 className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Commercial Quotations ({d.quotations?.length || 0})</span>
                </h5>
                {(!d.quotations || d.quotations.length === 0) ? (
                  <p className="text-xs text-slate-400 p-3 bg-slate-50 rounded-xl border border-slate-100">No quotations generated for this lead.</p>
                ) : (
                  <div className="space-y-2">
                    {d.quotations.map((quote: any) => (
                      <div key={quote.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold text-slate-900">{quote.title}</p>
                          <p className="text-[10px] text-slate-500 font-mono mt-0.5">{quote.quotationId} • v{quote.version}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-black text-emerald-700">₹{Number(quote.totalAmount || 0).toLocaleString('en-IN')}</p>
                          <span className="text-[10px] font-bold text-slate-500 uppercase">{quote.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: TASKS */}
          {activeTab === 'TASKS' && (
            <div className="space-y-3">
              <p className="text-xs font-bold text-slate-700 pb-2 border-b border-slate-100">Assigned Operational Tasks ({tasksCount})</p>
              {tasksCount === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  <CheckSquare className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-semibold text-slate-600">No tasks assigned</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Tasks created for this lead will appear here.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {d.tasks.map((task: any) => (
                    <div key={task.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-slate-900">{task.title}</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">Due: {task.dueDate ? new Date(task.dueDate).toLocaleDateString('en-IN') : 'No due date'}</p>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {task.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Footer ── */}
        <div className="flex items-center justify-between p-4 sm:p-6 pt-3 border-t border-slate-100 bg-slate-50/50">
          <p className="text-[11px] text-slate-400 font-mono hidden sm:block">
            Database Record ID: {d.id}
          </p>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(d)}
                className="w-full sm:w-auto px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
              >
                Edit Lead Details
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Edit Lead Modal ──────────────────────────────────────────────────────────
const LEAD_STATUSES = ['NEW', 'CONTACTED', 'INTERESTED', 'FOLLOW_UP', 'PROPOSAL_SENT', 'NEGOTIATION', 'WON', 'LOST', 'ON_HOLD'];
const LEAD_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

export const EditLeadModal: React.FC<{
  lead: DashboardLead;
  onClose: () => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ lead, onClose, onSuccess, onError }) => {
  const { isSuperAdmin, isAdmin, isSalesManager } = useAuth();
  const canReassign = isSuperAdmin || isAdmin || isSalesManager;
  const [employees, setEmployees] = useState<any[]>([]);

  const [form, setForm] = useState({
    companyName: lead.companyName || '',
    contactPerson: lead.contactPerson || '',
    designation: lead.designation || '',
    phone: lead.phone || '',
    whatsappNumber: lead.whatsappNumber || '',
    alternatePhone: lead.alternatePhone || '',
    email: lead.email || '',
    website: lead.website || '',
    address: lead.address || '',
    city: lead.city || '',
    state: lead.state || '',
    pincode: lead.pincode || '',
    industryName: lead.industryName || '',
    serviceRequirement: lead.serviceRequirement || '',
    leadSource: lead.leadSource || 'Website',
    leadType: lead.leadType || 'B2B',
    decisionMaker: lead.decisionMaker || '',
    expectedClosingDate: lead.expectedClosingDate ? new Date(lead.expectedClosingDate).toISOString().slice(0, 10) : '',
    budget: lead.budget ? String(lead.budget) : '',
    priority: lead.priority || 'MEDIUM',
    status: lead.status || 'NEW',
    assignedToId: lead.assignedToId || lead.assignedTo?.id || '',
    nextFollowUpDate: lead.nextFollowUpDate ? new Date(lead.nextFollowUpDate).toISOString().slice(0, 16) : '',
    notes: lead.notes || '',
  });
  const [saving, setSaving] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [industriesList, setIndustriesList] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    api.get('/catalog/industries?activeOnly=true')
      .then((res) => setIndustriesList(res.data.data || []))
      .catch(() => {});

    if (canReassign) {
      api.get('/users/employees?status=true')
        .then((res) => setEmployees(res.data.data || []))
        .catch(() => {});
    }
  }, [canReassign]);

  const handleChange = (field: string, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
    if (field === 'phone') setPhoneError('');
  };

  const validate = () => {
    if (!form.companyName.trim()) { onError('Company name is required'); return false; }
    if (!form.contactPerson.trim()) { onError('Contact person is required'); return false; }
    if (!form.phone.trim()) { setPhoneError('Phone number is required'); return false; }
    if (form.phone.trim().length < 7) { setPhoneError('Enter a valid phone number'); return false; }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSaving(true);
    try {
      const payload: any = {
        ...form,
        budget: form.budget ? Number(form.budget) : 0,
        nextFollowUpDate: form.nextFollowUpDate || null,
        expectedClosingDate: form.expectedClosingDate || null,
      };
      if (!canReassign) {
        delete payload.assignedToId;
      }
      await api.put(`/leads/${lead.id}`, payload);
      onSuccess(`Lead ${lead.leadId} updated successfully`);
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to update lead. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls = "w-full p-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none";
  const selectCls = "w-full p-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 outline-none bg-white";
  const labelCls = "block text-[11px] font-semibold text-slate-600 mb-1";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn" onClick={(e) => e.target === e.currentTarget && !saving && onClose()}>
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] sm:max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-slate-100">
          <div className="min-w-0 pr-2">
            <h3 className="text-base font-extrabold text-slate-900">Edit Lead</h3>
            <p className="text-xs text-slate-400 mt-0.5 font-mono truncate">{lead.leadId} · {lead.companyName}</p>
          </div>
          <button onClick={onClose} disabled={saving} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition disabled:opacity-50 shrink-0"><X className="w-5 h-5" /></button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 sm:space-y-5">
          {/* Contact Details */}
          <div>
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider mb-3 pb-1 border-b border-slate-100">Contact Details</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Company / Business Name *</label>
                <input type="text" required value={form.companyName} onChange={e => handleChange('companyName', e.target.value)} className={inputCls} placeholder="e.g. Hotel Grand Residency" />
              </div>
              <div>
                <label className={labelCls}>Contact Person *</label>
                <input type="text" required value={form.contactPerson} onChange={e => handleChange('contactPerson', e.target.value)} className={inputCls} placeholder="e.g. Sunil Jagtap" />
              </div>
              <div>
                <label className={labelCls}>Phone Number *</label>
                <input type="text" value={form.phone} onChange={e => handleChange('phone', e.target.value)} className={`${inputCls} ${phoneError ? 'border-rose-400 focus:border-rose-500' : ''}`} placeholder="+91 98220 12345" />
                {phoneError && <p className="text-[10px] text-rose-600 mt-0.5 font-medium">{phoneError}</p>}
              </div>
              <div>
                <label className={labelCls}>WhatsApp Number</label>
                <input type="text" value={form.whatsappNumber} onChange={e => handleChange('whatsappNumber', e.target.value)} className={inputCls} placeholder="Defaults to phone" />
              </div>
              <div>
                <label className={labelCls}>Email Address</label>
                <input type="email" value={form.email} onChange={e => handleChange('email', e.target.value)} className={inputCls} placeholder="contact@company.com" />
              </div>
              <div>
                <label className={labelCls}>Website</label>
                <input type="text" value={form.website} onChange={e => handleChange('website', e.target.value)} className={inputCls} placeholder="https://company.com" />
              </div>
            </div>
          </div>

          {/* Location */}
          <div>
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider mb-3 pb-1 border-b border-slate-100">Location</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>City</label>
                <input type="text" value={form.city} onChange={e => handleChange('city', e.target.value)} className={inputCls} placeholder="e.g. Pune" />
              </div>
              <div>
                <label className={labelCls}>State</label>
                <input type="text" value={form.state} onChange={e => handleChange('state', e.target.value)} className={inputCls} placeholder="e.g. Maharashtra" />
              </div>
              <div>
                <label className={labelCls}>Address</label>
                <input type="text" value={form.address} onChange={e => handleChange('address', e.target.value)} className={inputCls} placeholder="Street address" />
              </div>
            </div>
          </div>

          {/* Business Info */}
          <div>
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider mb-3 pb-1 border-b border-slate-100">Business Info</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Industry Sector</label>
                <select
                  value={form.industryName}
                  onChange={(e) => handleChange('industryName', e.target.value)}
                  className={inputCls}
                >
                  {form.industryName &&
                    !industriesList.some(
                      (ind) => ind.name.toLowerCase() === form.industryName.toLowerCase()
                    ) && (
                      <option value={form.industryName}>{form.industryName}</option>
                    )}
                  {industriesList.map((ind) => (
                    <option key={ind.id} value={ind.name}>
                      {ind.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Service Requirement</label>
                <input type="text" value={form.serviceRequirement} onChange={e => handleChange('serviceRequirement', e.target.value)} className={inputCls} placeholder="e.g. Hotel Management Software" />
              </div>
              <div>
                <label className={labelCls}>Lead Source</label>
                <input type="text" value={form.leadSource} onChange={e => handleChange('leadSource', e.target.value)} className={inputCls} placeholder="e.g. Website, Referral" />
              </div>
              <div>
                <label className={labelCls}>Estimated Budget (₹)</label>
                <input type="number" min="0" value={form.budget} onChange={e => handleChange('budget', e.target.value)} className={inputCls} placeholder="e.g. 75000" />
              </div>
            </div>
          </div>

          {/* Pipeline */}
          <div>
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider mb-3 pb-1 border-b border-slate-100">Pipeline & Assignment</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className={labelCls}>Status</label>
                <select value={form.status} onChange={e => handleChange('status', e.target.value)} className={selectCls}>
                  {LEAD_STATUSES.map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Priority</label>
                <select value={form.priority} onChange={e => handleChange('priority', e.target.value)} className={selectCls}>
                  {LEAD_PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Next Follow-up Date</label>
                <input type="datetime-local" value={form.nextFollowUpDate} onChange={e => handleChange('nextFollowUpDate', e.target.value)} className={inputCls} />
              </div>
              {canReassign && (
                <div>
                  <label className={labelCls}>Reassign Employee</label>
                  <select value={form.assignedToId} onChange={e => handleChange('assignedToId', e.target.value)} className={selectCls}>
                    <option value="">Select Employee...</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.employeeId || emp.role?.replace('_', ' ')})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className={labelCls}>Notes & Requirements</label>
            <textarea rows={3} value={form.notes} onChange={e => handleChange('notes', e.target.value)} className={inputCls} placeholder="Customer requirements, discussion notes..." />
          </div>

          {/* Footer Buttons */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3 pt-3 border-t border-slate-100">
            <button type="button" onClick={onClose} disabled={saving} className="w-full sm:w-auto px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50 transition disabled:opacity-50 text-center">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-70 text-center">
              {saving ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />Saving...</> : <><Save className="w-3.5 h-3.5" />Save Changes</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── Delete Confirmation Dialog ───────────────────────────────────────────────
export const DeleteConfirmDialog: React.FC<{
  lead: DashboardLead;
  onClose: () => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ lead, onClose, onSuccess, onError }) => {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/leads/${lead.id}`);
      onSuccess(`Lead ${lead.leadId} has been permanently deleted`);
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to delete lead. Please try again.');
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn" onClick={(e) => e.target === e.currentTarget && !deleting && onClose()}>
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200">
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-slate-100 flex items-start gap-3">
          <div className="p-2.5 bg-rose-100 rounded-xl shrink-0">
            <Trash2 className="w-5 h-5 text-rose-600" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Delete Lead</h3>
            <p className="text-xs text-slate-500 mt-0.5">This action is permanent and cannot be reversed.</p>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6">
          <p className="text-sm text-slate-700 leading-relaxed break-words">
            Are you sure you want to delete lead{' '}
            <span className="font-bold text-rose-700 font-mono">{lead.leadId}</span>{' '}
            — <span className="font-bold">{lead.companyName}</span>?
          </p>
          <p className="text-xs text-slate-500 mt-2">
            This action cannot be undone. All follow-ups and activities linked to this lead will also be removed.
          </p>
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3 p-4 sm:p-6 pt-0">
          <button onClick={onClose} disabled={deleting} className="w-full sm:w-auto px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50 transition disabled:opacity-50 text-center">
            Cancel
          </button>
          <button onClick={handleDelete} disabled={deleting} className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-70 text-center">
            {deleting ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />Deleting...</> : <><Trash2 className="w-3.5 h-3.5" />Yes, Delete</>}
          </button>
        </div>
      </div>
    </div>
  );
};
