import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import {
  Users,
  Briefcase,
  CheckCircle,
  Clock,
  AlertTriangle,
  FileText,
  FileSpreadsheet,
  IndianRupee,
  TrendingUp,
  Percent,
  Calendar,
  Building2,
  PhoneCall,
  ArrowRight,
  ShieldCheck,
  Eye,
  Activity,
  UserCheck,
  Radio,
  Search,
  Pencil,
  Trash2,
  X,
  Save,
  Loader2,
  ExternalLink,
  Copy,
  Check,
  Mail,
  Globe,
  MapPin,
  User,
  Tag,
  Phone,
  MessageSquare,
  CheckSquare,
  Bell,
  FolderGit2
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { Link } from 'react-router-dom';

// ─── Types ───────────────────────────────────────────────────────────────────
interface DashboardLead {
  id: string;
  leadId: string;
  companyName: string;
  industryName?: string | null;
  contactPerson: string;
  phone: string;
  budget?: number | null;
  status: string;
  nextFollowUpDate?: string | null;
  createdAt?: string;
  notes?: string | null;
  email?: string | null;
  city?: string | null;
  state?: string | null;
  whatsappNumber?: string | null;
  website?: string | null;
  address?: string | null;
  serviceRequirement?: string | null;
  leadSource?: string;
  priority?: string;
}

// ─── Toast Notification ───────────────────────────────────────────────────────
const Toast: React.FC<{ message: string; type: 'success' | 'error'; onClose: () => void }> = ({ message, type, onClose }) => {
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
const ViewLeadModal: React.FC<{
  lead: DashboardLead;
  onClose: () => void;
  onEdit?: (lead: DashboardLead) => void;
}> = ({ lead, onClose, onEdit }) => {
  const [fullLead, setFullLead] = useState<any>(null);
  const [loadingProfile, setLoadingProfile] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'FOLLOWUPS' | 'COMMERCIALS' | 'TASKS'>('OVERVIEW');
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
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <Field label="City" value={d.city} icon={MapPin} />
                  <Field label="State / Region" value={d.state || 'Maharashtra'} icon={MapPin} />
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

const EditLeadModal: React.FC<{
  lead: DashboardLead;
  onClose: () => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ lead, onClose, onSuccess, onError }) => {
  const [form, setForm] = useState({
    companyName: lead.companyName || '',
    contactPerson: lead.contactPerson || '',
    phone: lead.phone || '',
    whatsappNumber: lead.whatsappNumber || '',
    email: lead.email || '',
    website: lead.website || '',
    address: lead.address || '',
    city: lead.city || '',
    state: lead.state || '',
    industryName: lead.industryName || '',
    serviceRequirement: lead.serviceRequirement || '',
    leadSource: lead.leadSource || 'Website',
    budget: lead.budget ? String(lead.budget) : '',
    priority: lead.priority || 'MEDIUM',
    status: lead.status || 'NEW',
    nextFollowUpDate: lead.nextFollowUpDate ? new Date(lead.nextFollowUpDate).toISOString().slice(0, 16) : '',
    notes: lead.notes || '',
  });
  const [saving, setSaving] = useState(false);
  const [phoneError, setPhoneError] = useState('');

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
      await api.put(`/leads/${lead.id}`, {
        ...form,
        budget: form.budget ? Number(form.budget) : 0,
        nextFollowUpDate: form.nextFollowUpDate || null,
      });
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
                <input type="text" value={form.industryName} onChange={e => handleChange('industryName', e.target.value)} className={inputCls} placeholder="e.g. Hotel" />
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
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider mb-3 pb-1 border-b border-slate-100">Pipeline Status</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
const DeleteConfirmDialog: React.FC<{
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

export const DashboardPage: React.FC = () => {
  const { user, isEmployee, isAdmin, hasRole, hasPermission, refreshPermissions } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'SURVEILLANCE' | 'STAFF'>('OVERVIEW');
  const [surveillanceSearch, setSurveillanceSearch] = useState('');

  // Lead action modal states
  const [viewLead, setViewLead] = useState<DashboardLead | null>(null);
  const [editLead, setEditLead] = useState<DashboardLead | null>(null);
  const [deleteLead, setDeleteLead] = useState<DashboardLead | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error') => {
    setToast({ message, type });
  }, []);

  const roleScope = data?.roleScope || user?.role || 'EMPLOYEE';
  const isStrictAdmin = isAdmin || roleScope === 'SUPER_ADMIN' || roleScope === 'ADMIN';
  const isSalesManager = roleScope === 'SALES_MANAGER';
  const isAccounts = roleScope === 'ACCOUNTS';
  const canDelete = hasRole('SUPER_ADMIN', 'ADMIN', 'SALES_MANAGER');

  const fetchDashboard = useCallback(() => {
    setLoading(true);
    api.get('/dashboard/summary')
      .then((res) => setData(res.data.data))
      .catch((err) => {
        console.error('Failed to load dashboard:', err);
        if (err?.response?.status === 403) {
          void refreshPermissions();
        }
      })
      .finally(() => setLoading(false));
  }, [refreshPermissions]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleMarkNotificationRead = async (notificationId: string) => {
    try {
      await api.put(`/notifications/${notificationId}/read`);
      setData((prev: any) => {
        if (!prev) return prev;
        return {
          ...prev,
          myNotifications: (prev.myNotifications || []).map((n: any) =>
            n.id === notificationId ? { ...n, isRead: true } : n
          ),
          metrics: {
            ...prev.metrics,
            unreadNotificationsCount: Math.max(0, Number(prev.metrics?.unreadNotificationsCount || 0) - 1),
          },
        };
      });
    } catch {
      // Ignore silent read error
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">Syncing CodesSeven Command Center...</p>
        </div>
      </div>
    );
  }

  const m = data?.metrics || {};
  const teamLogs = data?.recentTeamActivity || [];
  const staffList = data?.employeePerformance || [];

  const filteredLogs = surveillanceSearch
    ? teamLogs.filter((l: any) =>
        l.action?.toLowerCase().includes(surveillanceSearch.toLowerCase()) ||
        l.entity?.toLowerCase().includes(surveillanceSearch.toLowerCase()) ||
        l.user?.name?.toLowerCase().includes(surveillanceSearch.toLowerCase()) ||
        l.ipAddress?.includes(surveillanceSearch)
      )
    : teamLogs;

  return (
    <>
    <div className="space-y-6">
      {/* Top Banner & Control Strip */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-[#0a1224] p-4 sm:p-6 rounded-2xl border border-slate-800 shadow-xl text-white relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-gradient-to-l from-brand-600/10 to-transparent pointer-events-none"></div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-1.5 flex-wrap">
              <span className="flex h-2.5 w-2.5 relative shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <span className="text-[11px] font-bold text-accent-cyan uppercase tracking-wider font-mono">
                CodesSeven Systems Online
              </span>
              <span className="text-slate-500 text-xs hidden sm:inline">•</span>
              <span className="text-[11px] text-slate-300 font-mono">
                {new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' })}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2 flex-wrap">
              <span>
                {isEmployee
                  ? `Workspace: ${user?.name}`
                  : isAccounts
                  ? 'Finance & Accounts Command Center'
                  : isSalesManager
                  ? 'Sales Team Performance Center'
                  : 'Enterprise Command Center'}
              </span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-brand-500/20 text-brand-300 border border-brand-500/30 font-bold uppercase tracking-wide">
                {user?.role.replace('_', ' ')}
              </span>
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              "We Engineer Scalable Software, Cloud & AI Systems." • Operational Pipeline & Team Governance
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {isAccounts ? (
              <>
                {hasPermission('INVOICES', 'view') && (
                  <Link
                    to="/invoices"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-brand-600 to-accent-blue hover:opacity-90 text-white text-xs font-bold rounded-xl shadow-lg shadow-brand-500/20 transition"
                  >
                    <FileText className="w-4 h-4" />
                    <span>Tax Invoices</span>
                  </Link>
                )}
                {hasPermission('PAYMENTS', 'view') && (
                  <Link
                    to="/payments"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold rounded-xl transition"
                  >
                    <IndianRupee className="w-4 h-4 text-emerald-400" />
                    <span>Payments & Balance</span>
                  </Link>
                )}
              </>
            ) : isEmployee ? (
              <>
                {hasPermission('TASKS', 'view') && (
                  <Link
                    to="/tasks"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-brand-600 to-accent-blue hover:opacity-90 text-white text-xs font-bold rounded-xl shadow-lg shadow-brand-500/20 transition"
                  >
                    <CheckSquare className="w-4 h-4" />
                    <span>My Tasks</span>
                  </Link>
                )}
                {hasPermission('PROJECTS', 'view') && (
                  <Link
                    to="/projects"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold rounded-xl transition"
                  >
                    <FolderGit2 className="w-4 h-4 text-accent-cyan" />
                    <span>My Projects</span>
                  </Link>
                )}
              </>
            ) : (
              <>
                {hasPermission('LEADS', 'view') && (
                  <Link
                    to="/leads"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-brand-600 to-accent-blue hover:opacity-90 text-white text-xs font-bold rounded-xl shadow-lg shadow-brand-500/20 transition"
                  >
                    <Users className="w-4 h-4" />
                    <span>Pipeline Leads</span>
                  </Link>
                )}
                {isStrictAdmin && hasPermission('AUDIT_LOGS', 'view') && (
                  <Link
                    to="/audit-logs"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold rounded-xl transition"
                  >
                    <Eye className="w-4 h-4 text-accent-cyan" />
                    <span>Audit Logs</span>
                  </Link>
                )}
              </>
            )}
          </div>
        </div>

        {/* Admin / Super Admin Navigation Tabs */}
        {isStrictAdmin && (
          <div className="flex items-center gap-4 mt-6 pt-4 border-t border-slate-800 text-xs font-bold overflow-x-auto no-scrollbar whitespace-nowrap">
            <button
              onClick={() => setActiveTab('OVERVIEW')}
              className={`pb-2 transition flex items-center gap-2 shrink-0 ${
                activeTab === 'OVERVIEW'
                  ? 'text-accent-cyan border-b-2 border-accent-cyan'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>Command Center Overview</span>
            </button>
            <button
              onClick={() => setActiveTab('SURVEILLANCE')}
              className={`pb-2 transition flex items-center gap-2 shrink-0 ${
                activeTab === 'SURVEILLANCE'
                  ? 'text-accent-cyan border-b-2 border-accent-cyan'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Eye className="w-4 h-4 text-emerald-400" />
              <span>Live Team Surveillance ({teamLogs.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('STAFF')}
              className={`pb-2 transition flex items-center gap-2 shrink-0 ${
                activeTab === 'STAFF'
                  ? 'text-accent-cyan border-b-2 border-accent-cyan'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserCheck className="w-4 h-4 text-amber-400" />
              <span>Staff Productivity Matrix ({staffList.length})</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: EXECUTIVE / ROLE OVERVIEW */}
      {(!isStrictAdmin || activeTab === 'OVERVIEW') && (
        <div className="space-y-6">
          {/* Role-Based KPI Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {isEmployee ? (
              <>
                <StatCard title="My Assigned Tasks" value={m.assignedTasksCount ?? 0} icon={CheckSquare} color="blue" />
                <StatCard title="Completed Tasks" value={m.completedTasksCount ?? 0} icon={CheckCircle} color="emerald" />
                <StatCard title="Pending Tasks" value={m.pendingTasksCount ?? 0} icon={Clock} color="amber" />
                <StatCard title="Overdue Tasks" value={m.overdueTasksCount ?? 0} icon={AlertTriangle} color="rose" />
                <StatCard title="My Assigned Projects" value={m.assignedProjectsCount ?? 0} icon={Briefcase} color="purple" />
                <StatCard title="My Follow-ups Due Today" value={m.todayFollowupsCount ?? 0} icon={PhoneCall} color="indigo" />
                <StatCard title="Overdue Follow-ups" value={m.overdueFollowupsCount ?? 0} icon={AlertTriangle} color="rose" />
                <StatCard title="My Unread Notifications" value={m.unreadNotificationsCount ?? 0} icon={Bell} color="cyan" />
              </>
            ) : isAccounts ? (
              <>
                <StatCard
                  title="Revenue Collected"
                  value={`₹${Number(m.totalRevenue ?? 0).toLocaleString('en-IN')}`}
                  icon={IndianRupee}
                  color="emerald"
                />
                <StatCard
                  title="Outstanding Due"
                  value={`₹${Number(m.outstandingPayments ?? 0).toLocaleString('en-IN')}`}
                  icon={TrendingUp}
                  color="rose"
                />
                <StatCard
                  title="Total Billed (GST)"
                  value={`₹${Number(m.totalBilled ?? 0).toLocaleString('en-IN')}`}
                  icon={FileText}
                  color="blue"
                />
                <StatCard
                  title="Monthly Collection"
                  value={`₹${Number(m.monthlyCollection ?? 0).toLocaleString('en-IN')}`}
                  icon={IndianRupee}
                  color="cyan"
                />
                <StatCard title="Total Invoices" value={m.totalInvoicesCount ?? 0} icon={FileSpreadsheet} color="indigo" />
                <StatCard title="Overdue Invoices" value={m.overdueInvoicesCount ?? 0} icon={AlertTriangle} color="rose" />
                <StatCard title="Pending Reconciliation" value={m.pendingReconciliationCount ?? 0} icon={Clock} color="amber" />
                <StatCard title="My Assigned Tasks" value={m.assignedTasksCount ?? 0} icon={CheckSquare} color="slate" />
              </>
            ) : isSalesManager ? (
              <>
                <StatCard title="Total Pipeline Leads" value={m.totalLeads ?? 0} icon={Users} color="blue" />
                <StatCard title="New Inquiries" value={m.newLeads ?? 0} icon={Radio} color="indigo" />
                <StatCard title="Deals Won" value={m.wonLeads ?? 0} icon={CheckCircle} color="emerald" />
                <StatCard title="Win Conversion Rate" value={m.conversionRate ?? '0%'} icon={Percent} color="cyan" />
                <StatCard title="Team Proposals" value={m.proposalsCount ?? 0} icon={FileText} color="purple" />
                <StatCard title="Commercial Quotes" value={m.quotationsCount ?? 0} icon={FileSpreadsheet} color="indigo" />
                <StatCard title="Pending Follow-ups" value={m.pendingFollowUps ?? 0} icon={Clock} color="amber" />
                <StatCard title="Overdue Follow-ups" value={m.overdueFollowUps ?? 0} icon={AlertTriangle} color="rose" />
              </>
            ) : (
              <>
                <StatCard title="Total Pipeline Leads" value={m.totalLeads ?? 0} icon={Users} color="blue" />
                <StatCard title="Clients Converted" value={m.wonLeads ?? 0} icon={CheckCircle} color="emerald" />
                <StatCard title="Win Conversion Rate" value={m.conversionRate ?? '0%'} icon={Percent} color="cyan" />
                <StatCard title="Live Software Projects" value={m.activeProjects ?? 0} icon={Briefcase} color="purple" />
                <StatCard
                  title="Revenue Collected"
                  value={`₹${Number(m.totalRevenue ?? 0).toLocaleString('en-IN')}`}
                  icon={IndianRupee}
                  color="emerald"
                />
                <StatCard
                  title="Outstanding Due"
                  value={`₹${Number(m.outstandingPayments ?? 0).toLocaleString('en-IN')}`}
                  icon={TrendingUp}
                  color="rose"
                />
                <StatCard title="Total Proposals" value={m.proposalsCount ?? 0} icon={FileText} color="indigo" />
                <StatCard title="Overdue Reminders" value={m.overdueFollowUps ?? 0} icon={AlertTriangle} color="rose" />
              </>
            )}
          </div>

          {/* Employee-Specific Personal Workspace Widgets (Tasks, Projects, Follow-ups, Notifications) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* My Assigned Tasks & Projects */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-slate-900 tracking-tight">
                    My Tasks & Assigned Projects
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {m.completedTasksCount ?? 0} completed • {m.pendingTasksCount ?? 0} pending •{' '}
                    <span className={(m.overdueTasksCount || 0) > 0 ? 'text-rose-600 font-bold' : ''}>
                      {m.overdueTasksCount ?? 0} overdue
                    </span>
                  </p>
                </div>
                {hasPermission('TASKS', 'view') && (
                  <Link to="/tasks" className="text-[11px] font-bold text-brand-600 hover:underline flex items-center gap-1">
                    <span>View Tasks</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                )}
              </div>

              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {(!data?.myTasks || data.myTasks.length === 0) ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No assigned tasks right now.</p>
                ) : (
                  data.myTasks.slice(0, 5).map((t: any) => (
                    <div
                      key={t.id}
                      className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                        t.isOverdue ? 'bg-rose-50/40 border-rose-200' : 'bg-slate-50 border-slate-200/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold text-brand-700">{t.taskId}</span>
                          <span className="font-bold text-slate-900 truncate">{t.title}</span>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          {t.project ? `${t.project.projectId} • ` : ''}
                          Due: {t.dueDate ? new Date(t.dueDate).toLocaleDateString('en-IN') : 'No due date'}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          t.status === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-700'
                            : t.isOverdue
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {t.isOverdue ? 'OVERDUE' : String(t.status).replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold text-slate-700">
                    My Assigned Projects ({data?.myProjects?.length || 0})
                  </span>
                  {hasPermission('PROJECTS', 'view') && (
                    <Link to="/projects" className="text-[11px] font-bold text-brand-600 hover:underline">
                      Open Projects
                    </Link>
                  )}
                </div>
                {(!data?.myProjects || data.myProjects.length === 0) ? (
                  <p className="text-xs text-slate-400">No projects assigned.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {data.myProjects.slice(0, 4).map((p: any) => (
                      <div key={p.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[10px] font-bold text-brand-700">{p.projectId}</span>
                          <span className="font-black text-slate-900">{p.progressPercent}%</span>
                        </div>
                        <p className="font-bold text-slate-900 truncate mt-0.5">{p.title}</p>
                        <p className="text-[10px] text-slate-500 truncate">{p.myRole}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* My Follow-ups & My Notifications */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-slate-900 tracking-tight">
                    My Follow-ups & Notifications
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {m.todayFollowupsCount ?? 0} due today • {m.overdueFollowupsCount ?? 0} overdue •{' '}
                    {m.unreadNotificationsCount ?? 0} unread alerts
                  </p>
                </div>
                {hasPermission('FOLLOWUPS', 'view') && (
                  <Link to="/followups" className="text-[11px] font-bold text-brand-600 hover:underline flex items-center gap-1">
                    <span>All Follow-ups</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                )}
              </div>

              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {[...(data?.overdueFollowups || []), ...(data?.todayFollowups || [])].length === 0 ? (
                  <p className="text-xs text-slate-400 py-3 text-center">No pending follow-ups due today or overdue.</p>
                ) : (
                  [...(data?.overdueFollowups || []), ...(data?.todayFollowups || [])]
                    .slice(0, 5)
                    .map((f: any) => {
                      const isOver = new Date(f.scheduledAt) < new Date(new Date().setHours(0, 0, 0, 0));
                      return (
                        <div
                          key={f.id}
                          className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                            isOver ? 'bg-rose-50/40 border-rose-200' : 'bg-amber-50/30 border-amber-200/70'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">{f.subject}</p>
                            <p className="text-[10px] text-slate-500 truncate">
                              {f.lead?.companyName || f.client?.companyName || 'CRM Follow-up'} •{' '}
                              {new Date(f.scheduledAt).toLocaleString('en-IN')}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              isOver ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {isOver ? 'OVERDUE' : f.type}
                          </span>
                        </div>
                      );
                    })
                )}
              </div>

              <div className="pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-brand-600" />
                    My Notifications ({m.unreadNotificationsCount ?? 0} Unread)
                  </span>
                </div>
                {(!data?.myNotifications || data.myNotifications.length === 0) ? (
                  <p className="text-xs text-slate-400">No recent notifications.</p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {data.myNotifications.slice(0, 5).map((n: any) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          if (!n.isRead) handleMarkNotificationRead(n.id);
                        }}
                        className={`w-full text-left p-2 rounded-xl border text-xs transition ${
                          n.isRead
                            ? 'bg-slate-50 border-slate-100 text-slate-600'
                            : 'bg-brand-50/50 border-brand-200 text-slate-900 font-semibold'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">{n.title}</span>
                          {!n.isRead && <span className="w-2 h-2 rounded-full bg-brand-600 shrink-0" />}
                        </div>
                        <p className="text-[10px] text-slate-500 truncate mt-0.5">{n.message}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Authorized Accounts Financial & Billing Overview */}
          {isAccounts && data?.financeSummary && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-black text-slate-900">Recent Tax Invoices</h3>
                  {hasPermission('INVOICES', 'view') && (
                    <Link to="/invoices" className="text-xs font-bold text-brand-600 hover:underline">
                      View All
                    </Link>
                  )}
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {(data.financeSummary.recentInvoices || []).map((inv: any) => (
                    <div key={inv.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-brand-700">{inv.invoiceId}</span>
                        <p className="text-[11px] text-slate-600">{inv.client?.companyName}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-slate-900">
                          ₹{Number(inv.totalAmount || 0).toLocaleString('en-IN')}
                        </p>
                        <p className="text-[10px] text-rose-600">
                          Due: ₹{Number(inv.balanceAmount || 0).toLocaleString('en-IN')}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-black text-slate-900">Recent Payment Receipts</h3>
                  {hasPermission('PAYMENTS', 'view') && (
                    <Link to="/payments" className="text-xs font-bold text-brand-600 hover:underline">
                      Reconcile
                    </Link>
                  )}
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {(data.financeSummary.recentPayments || []).map((pay: any) => (
                    <div key={pay.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-emerald-700">{pay.paymentId}</span>
                        <p className="text-[11px] text-slate-600">
                          {pay.invoice?.client?.companyName || pay.invoice?.invoiceId}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-emerald-700">
                          ₹{Number(pay.amount || 0).toLocaleString('en-IN')}
                        </p>
                        <span className="text-[10px] text-slate-500">{pay.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Charts & Lead Breakdown (Super Admin, Admin & Sales Manager) */}
          {(isStrictAdmin || isSalesManager) && data?.industryDistribution && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Industry Bar Chart */}
              <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 tracking-tight">Enterprise Pipeline by Sector</h3>
                    <p className="text-[11px] text-slate-500">Distribution across 43 industry domains (Hotels, Hospitals, IT, etc.)</p>
                  </div>
                  <span className="text-[10px] bg-brand-50 text-brand-700 font-bold px-2.5 py-1 rounded-full border border-brand-200">
                    Live Telemetry
                  </span>
                </div>

                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.industryDistribution} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="industry" tick={{ fontSize: 10, fill: '#64748b' }} interval={0} angle={-25} textAnchor="end" />
                      <YAxis tick={{ fontSize: 10, fill: '#64748b' }} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#070b14', borderRadius: '12px', border: '1px solid #1e293b', color: '#fff', fontSize: '11px' }}
                        itemStyle={{ color: '#00d2ff' }}
                      />
                      <Bar dataKey="count" fill="#1575f7" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Quick Team Snapshot */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-black text-slate-900 tracking-tight">
                    {isSalesManager ? 'Sales Team Performance' : 'Team Overview'}
                  </h3>
                  {isStrictAdmin && (
                    <button onClick={() => setActiveTab('STAFF')} className="text-[11px] font-bold text-brand-600 hover:underline">
                      View All
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mb-4">Active staff members and pipeline allocation</p>

                <div className="space-y-2.5">
                  {staffList.slice(0, 5).map((emp: any) => (
                    <div key={emp.id} className="p-3 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200/60 flex items-center justify-between transition">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-brand-500/10 text-brand-700 flex items-center justify-center font-bold text-xs border border-brand-200">
                          {emp.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2)}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-900">{emp.name}</p>
                          <p className="text-[10px] text-slate-500">{emp.designation}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-black text-brand-600">{emp.totalLeads}</span>
                        <span className="text-[9px] text-slate-400 block font-semibold">Leads</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Recent Leads Pipeline (Hidden for Accounts & hidden for Employee if no assigned leads) */}
          {!isAccounts && (!isEmployee || (data?.recentLeads && data.recentLeads.length > 0)) && (
          <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-black text-slate-900 tracking-tight">
                  {isEmployee ? 'My Assigned Opportunities' : 'Recently Sourced Opportunities'}
                </h3>
                <p className="text-[11px] text-slate-500">Latest business inquiries recorded across Maharashtra & India</p>
              </div>
              {hasPermission('LEADS', 'view') && (
                <Link to="/leads" className="text-xs font-bold text-brand-600 hover:text-brand-700 flex items-center gap-1 self-start sm:self-auto">
                  <span>Open Full Leads Table</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>

            {/* ── Mobile Responsive Cards View (Phones & Small Screens < 768px) ── */}
            <div className="space-y-3 md:hidden">
              {(!data?.recentLeads || data.recentLeads.length === 0) ? (
                <div className="py-8 text-center text-slate-400 text-xs">No recent opportunities found.</div>
              ) : (
                data.recentLeads.map((lead: DashboardLead) => (
                  <div
                    key={lead.id}
                    className="p-3.5 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200/80 transition space-y-3"
                  >
                    {/* Top Row: Lead ID & Status Badge */}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setViewLead(lead)}
                        className="font-mono font-bold text-xs text-brand-700 hover:text-brand-900 bg-brand-50 hover:bg-brand-100/90 border border-brand-200/90 px-2.5 py-1 rounded-md inline-flex items-center gap-1.5 transition active:scale-95 shadow-xs cursor-pointer group"
                        title={`Click to open total profile of ${lead.leadId}`}
                      >
                        <span>{lead.leadId}</span>
                        <ExternalLink className="w-3 h-3 text-brand-500 group-hover:translate-x-0.5 transition-transform" />
                      </button>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        lead.status === 'WON' ? 'bg-emerald-100 text-emerald-800' :
                        lead.status === 'NEW' ? 'bg-blue-100 text-blue-800' :
                        lead.status === 'LOST' ? 'bg-rose-100 text-rose-800' :
                        'bg-amber-100 text-amber-800'
                      }`}>
                        {lead.status}
                      </span>
                    </div>

                    {/* Company Name & Sector & Budget */}
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 leading-snug break-words">
                        {lead.companyName}
                      </h4>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500 flex-wrap">
                        <span className="px-2 py-0.5 bg-white text-slate-700 rounded-md border border-slate-200 text-[10px] font-medium">
                          {lead.industryName || 'Other'}
                        </span>
                        <span>•</span>
                        <span className="font-semibold text-slate-900">
                          {lead.budget ? `₹${Number(lead.budget).toLocaleString('en-IN')}` : 'Flexible'}
                        </span>
                      </div>
                    </div>

                    {/* Contact Person & Call Shortcut */}
                    <div className="flex items-center justify-between text-xs text-slate-600 pt-1 border-t border-slate-200/60 gap-2">
                      <div className="truncate">
                        <p className="font-medium text-slate-800 truncate">{lead.contactPerson}</p>
                      </div>
                      {lead.phone && (
                        <a
                          href={`tel:${lead.phone}`}
                          className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-brand-600 hover:text-brand-700 bg-white px-2 py-1 rounded-lg border border-brand-200/70 shrink-0"
                          title="Call lead"
                        >
                          <PhoneCall className="w-3 h-3 text-brand-500" />
                          <span>{lead.phone}</span>
                        </a>
                      )}
                    </div>

                    {/* Action Buttons: View, Edit, Delete */}
                    <div className="pt-2 border-t border-slate-200/60 flex items-center gap-2">
                      <button
                        onClick={() => setViewLead(lead)}
                        className="flex-1 py-1.5 px-2 bg-white hover:bg-brand-50 text-slate-700 hover:text-brand-700 border border-slate-200 hover:border-brand-300 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition active:scale-95 shadow-sm"
                      >
                        <Eye className="w-3.5 h-3.5 text-brand-600" />
                        <span>View</span>
                      </button>
                      <button
                        onClick={() => setEditLead(lead)}
                        className="flex-1 py-1.5 px-2 bg-white hover:bg-amber-50 text-slate-700 hover:text-amber-700 border border-slate-200 hover:border-amber-300 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition active:scale-95 shadow-sm"
                      >
                        <Pencil className="w-3.5 h-3.5 text-amber-600" />
                        <span>Edit</span>
                      </button>
                      {canDelete && (
                        <button
                          onClick={() => setDeleteLead(lead)}
                          className="flex-1 py-1.5 px-2 bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-300 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition active:scale-95 shadow-sm"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* ── Desktop & Tablet Table View (Screens >= 768px) ── */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase text-[10px]">
                    <th className="pb-3">Lead ID</th>
                    <th className="pb-3">Company / Client</th>
                    <th className="pb-3">Industry Vertical</th>
                    <th className="pb-3">Contact Person & Phone</th>
                    <th className="pb-3">Estimated Budget</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data?.recentLeads?.map((lead: DashboardLead) => (
                    <tr key={lead.id} className="hover:bg-slate-50/80 transition group">
                      <td className="py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setViewLead(lead)}
                          className="font-mono font-bold text-brand-700 hover:text-brand-900 hover:underline inline-flex items-center gap-1.5 cursor-pointer text-left transition group/id"
                          title={`Click to view total profile of ${lead.leadId}`}
                        >
                          <span>{lead.leadId}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-brand-500 opacity-60 group-hover/id:opacity-100 group-hover/id:translate-x-0.5 transition-all" />
                        </button>
                      </td>
                      <td className="py-3 font-bold text-slate-900">
                        {lead.companyName}
                      </td>
                      <td className="py-3">
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-700 font-semibold rounded-full text-[10px]">
                          {lead.industryName || 'Other'}
                        </span>
                      </td>
                      <td className="py-3">
                        <p className="font-semibold text-slate-800">{lead.contactPerson}</p>
                        <p className="text-[10px] text-slate-500 font-mono">{lead.phone}</p>
                      </td>
                      <td className="py-3 font-bold text-slate-900">
                        {lead.budget ? `₹${Number(lead.budget).toLocaleString('en-IN')}` : 'Flexible'}
                      </td>
                      <td className="py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          lead.status === 'WON' ? 'bg-emerald-100 text-emerald-800' :
                          lead.status === 'NEW' ? 'bg-blue-100 text-blue-800' :
                          lead.status === 'LOST' ? 'bg-rose-100 text-rose-800' :
                          'bg-amber-100 text-amber-800'
                        }`}>
                          {lead.status}
                        </span>
                      </td>
                      {/* ── Actions Cell ── */}
                      <td className="py-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          {/* View */}
                          <button
                            onClick={() => setViewLead(lead)}
                            title="View lead details"
                            className="p-1.5 text-slate-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg transition"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {/* Edit */}
                          <button
                            onClick={() => setEditLead(lead)}
                            title="Edit this lead"
                            className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {/* Delete — only for admin roles */}
                          {canDelete && (
                            <button
                              onClick={() => setDeleteLead(lead)}
                              title="Delete this lead"
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          )}
        </div>
      )}

      {/* TAB 2: LIVE TEAM SURVEILLANCE ("admin all team vr laksh theu shakto koni ky kel te") */}
      {isStrictAdmin && activeTab === 'SURVEILLANCE' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <h3 className="text-base font-black text-slate-900 tracking-tight">Real-Time Team Surveillance & Audit Stream</h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Live chronological feed of employee logins, lead conversions, quotations generated, and database modifications
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={surveillanceSearch}
                onChange={(e) => setSurveillanceSearch(e.target.value)}
                placeholder="Filter by employee or action..."
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-extrabold">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Operator / Staff</th>
                  <th className="py-3 px-4">Action Performed</th>
                  <th className="py-3 px-4">Module / Entity</th>
                  <th className="py-3 px-4">IP Address</th>
                  <th className="py-3 px-4">Event Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 font-sans">
                      No team activities matching criteria.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log: any) => (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })} • {new Date(log.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 font-sans font-bold text-slate-900 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-brand-500"></span>
                          <span>{log.user ? `${log.user.name}` : 'System'}</span>
                          {log.user && (
                            <span className="text-[10px] font-normal text-slate-400">({log.user.role})</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          log.action?.includes('CREATE') || log.action?.includes('CONVERT') ? 'bg-emerald-100 text-emerald-800' :
                          log.action?.includes('APPROVE') ? 'bg-purple-100 text-purple-800' :
                          log.action?.includes('LOGIN') ? 'bg-blue-100 text-blue-800' :
                          log.action?.includes('DELETE') ? 'bg-rose-100 text-rose-800' :
                          'bg-slate-100 text-slate-700'
                        }`}>
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-800 whitespace-nowrap">
                        {log.entity}
                      </td>
                      <td className="py-3 px-4 text-slate-500 text-[10px]">
                        {log.ipAddress || '127.0.0.1'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 font-sans text-[11px] max-w-sm truncate">
                        {log.newValues ? (
                          <span title={log.newValues}>{log.newValues.slice(0, 80)}...</span>
                        ) : 'Standard transaction logged'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: STAFF PRODUCTIVITY MATRIX */}
      {isStrictAdmin && activeTab === 'STAFF' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
          <div className="border-b border-slate-100 pb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-black text-slate-900 tracking-tight">Staff Productivity & Active Surveillance Matrix</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time tracking of team members: active workload, tasks, conversions, and last seen action
              </p>
            </div>
            {hasPermission('EMPLOYEES', 'create') && (
              <Link
                to="/employees"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl transition"
              >
                <span>+ Add New Employee</span>
              </Link>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-extrabold">
                <tr>
                  <th className="py-3 px-4">Employee ID</th>
                  <th className="py-3 px-4">Staff Member</th>
                  <th className="py-3 px-4">Role & Department</th>
                  <th className="py-3 px-4 text-center">Assigned Leads</th>
                  <th className="py-3 px-4 text-center">Active Clients</th>
                  <th className="py-3 px-4 text-center">Follow-ups Logged</th>
                  <th className="py-3 px-4 text-center">Assigned Tasks</th>
                  <th className="py-3 px-4">Last Active Operation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staffList.map((emp: any) => (
                  <tr key={emp.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4 font-mono font-bold text-brand-700">
                      {hasPermission('EMPLOYEES', 'view') || emp.id === user?.id ? (
                        <Link to={`/employees/${emp.employeeId || emp.id}`} className="hover:underline">
                          {emp.employeeId}
                        </Link>
                      ) : (
                        <span>{emp.employeeId}</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                        <div>
                          <p className="font-bold text-slate-900">{emp.name}</p>
                          <p className="text-[10px] text-slate-400">{emp.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 bg-brand-50 text-brand-700 rounded-md font-bold text-[10px] border border-brand-200 block w-fit mb-0.5">
                        {emp.role}
                      </span>
                      <span className="text-[10px] text-slate-500">{emp.designation}</span>
                    </td>
                    <td className="py-3 px-4 text-center font-bold text-slate-900">{emp.totalLeads}</td>
                    <td className="py-3 px-4 text-center font-bold text-emerald-600">{emp.totalClients}</td>
                    <td className="py-3 px-4 text-center font-bold text-indigo-600">{emp.totalFollowUps}</td>
                    <td className="py-3 px-4 text-center font-bold text-slate-700">{emp.totalTasks}</td>
                    <td className="py-3 px-4">
                      {emp.lastActivity ? (
                        <div>
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded font-mono text-[10px] font-bold">
                            {emp.lastActivity.action} ({emp.lastActivity.entity})
                          </span>
                          <span className="text-[10px] text-slate-400 block mt-0.5">
                            {new Date(emp.lastActivity.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400 text-[10px]">No recent audit event</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>

      {/* ── Lead Action Modals ───────────────────────────────────────────── */}
      {viewLead && (
        <ViewLeadModal
          lead={viewLead}
          onClose={() => setViewLead(null)}
          onEdit={(targetLead) => {
            setViewLead(null);
            setEditLead(targetLead);
          }}
        />
      )}
      {editLead && (
        <EditLeadModal
          lead={editLead}
          onClose={() => setEditLead(null)}
          onSuccess={(msg) => { showToast(msg, 'success'); fetchDashboard(); }}
          onError={(msg) => showToast(msg, 'error')}
        />
      )}
      {deleteLead && (
        <DeleteConfirmDialog
          lead={deleteLead}
          onClose={() => setDeleteLead(null)}
          onSuccess={(msg) => { showToast(msg, 'success'); fetchDashboard(); }}
          onError={(msg) => showToast(msg, 'error')}
        />
      )}
      {/* ── Toast Notification ─────────────────────────────────────────── */}
      {toast && (
        <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
      )}
    </>
  );
};

interface StatCardProps {
  title: string;
  value: string | number;
  icon: any;
  color: 'blue' | 'emerald' | 'amber' | 'rose' | 'purple' | 'indigo' | 'cyan' | 'slate';
}

const StatCard: React.FC<StatCardProps> = ({ title, value, icon: Icon, color }) => {
  const colorMap = {
    blue: 'text-brand-600 bg-brand-50 border-brand-100',
    emerald: 'text-emerald-600 bg-emerald-50 border-emerald-100',
    amber: 'text-amber-600 bg-amber-50 border-amber-100',
    rose: 'text-rose-600 bg-rose-50 border-rose-100',
    purple: 'text-purple-600 bg-purple-50 border-purple-100',
    indigo: 'text-indigo-600 bg-indigo-50 border-indigo-100',
    cyan: 'text-cyan-600 bg-cyan-50 border-cyan-100',
    slate: 'text-slate-600 bg-slate-50 border-slate-100',
  };

  return (
    <div className="bg-white p-4.5 rounded-2xl border border-slate-200/90 shadow-sm flex items-center justify-between hover:shadow-md transition">
      <div>
        <p className="text-[11px] font-semibold text-slate-500 mb-1">{title}</p>
        <p className="text-xl font-black text-slate-900 tracking-tight">{value}</p>
      </div>
      <div className={`p-3 rounded-xl border ${colorMap[color]}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
};
