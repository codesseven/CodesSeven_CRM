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
  AlertTriangle,
  FolderKanban,
  Receipt,
  CreditCard,
  LifeBuoy
} from 'lucide-react';

// ─── Types ───────────────────────────────────────────────────────────────────
export interface ClientRecord {
  id: string;
  clientId: string;
  companyName: string;
  clientType?: string;
  industryName?: string | null;
  contactPerson: string;
  designation?: string | null;
  phone: string;
  whatsappNumber?: string | null;
  alternatePhone?: string | null;
  email: string;
  website?: string | null;
  billingAddress?: string | null;
  shippingAddress?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string;
  postalCode?: string | null;
  gstin?: string | null;
  panNumber?: string | null;
  currency?: string;
  paymentTerms?: string | null;
  creditLimit?: number | null;
  preferredPaymentMode?: string | null;
  status: string;
  notes?: string | null;
  assignedToId?: string | null;
  assignedTo?: { id: string; name: string; employeeId?: string } | null;
  createdAt?: string;
  user?: {
    id: string;
    email: string;
    isActive: boolean;
  } | null;
}

// ─── View Client Profile Modal ──────────────────────────────────────────────
export const ViewClientModal: React.FC<{
  client: ClientRecord;
  onClose: () => void;
  onEdit?: (client: ClientRecord) => void;
}> = ({ client, onClose, onEdit }) => {
  const [details, setDetails] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState(false);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'FINANCIALS' | 'PROJECTS' | 'SUPPORT'>('OVERVIEW');

  useEffect(() => {
    let isMounted = true;
    api
      .get(`/clients/${client.id}`)
      .then((res) => {
        if (isMounted) setDetails(res.data.data);
      })
      .catch((err) => {
        console.error('Failed to load client details:', err);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [client.id]);

  const handleCopyId = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(client.clientId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const d = details || client;
  const invoicesCount = d.invoices?.length || 0;
  const projectsCount = d.projects?.length || 0;
  const supportCount = d.supportTickets?.length || 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-scaleIn">
        {/* Header */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white relative flex-shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-black tracking-wider px-2.5 py-1 bg-brand-500/20 text-brand-300 rounded-lg border border-brand-400/30 flex items-center gap-1.5">
                  <span>{d.clientId}</span>
                  <button
                    onClick={handleCopyId}
                    type="button"
                    title="Copy Client ID"
                    className="hover:text-white transition"
                  >
                    {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </span>

                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                    d.status === 'ACTIVE'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {d.status || 'ACTIVE'}
                </span>

                {d.user ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    <span>Portal Active</span>
                  </span>
                ) : (
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-700/60 text-slate-300">
                    No Portal Login
                  </span>
                )}
              </div>

              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white truncate">
                {d.companyName}
              </h2>
              <p className="text-xs text-slate-300 flex items-center gap-2">
                <span>{d.contactPerson}</span>
                {d.city && (
                  <>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      {d.city}, {d.state || 'Maharashtra'}
                    </span>
                  </>
                )}
              </p>
            </div>

            <button
              onClick={onClose}
              type="button"
              className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition flex-shrink-0"
              title="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Nav Tabs */}
          <div className="flex items-center gap-2 sm:gap-3 mt-5 pt-3 border-t border-slate-700/60 overflow-x-auto scrollbar-none text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('OVERVIEW')}
              className={`pb-2 px-1 border-b-2 transition flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'OVERVIEW'
                  ? 'border-brand-400 text-brand-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Overview</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('FINANCIALS')}
              className={`pb-2 px-1 border-b-2 transition flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'FINANCIALS'
                  ? 'border-brand-400 text-brand-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Invoices & Billing ({invoicesCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('PROJECTS')}
              className={`pb-2 px-1 border-b-2 transition flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'PROJECTS'
                  ? 'border-brand-400 text-brand-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <FolderKanban className="w-3.5 h-3.5" />
              <span>Projects ({projectsCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('SUPPORT')}
              className={`pb-2 px-1 border-b-2 transition flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'SUPPORT'
                  ? 'border-brand-400 text-brand-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <LifeBuoy className="w-3.5 h-3.5" />
              <span>Support & Activities ({supportCount})</span>
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6 text-slate-700">
          {loading && (
            <div className="py-2 flex items-center justify-center gap-2 text-xs text-brand-600 bg-brand-50/70 p-3 rounded-xl border border-brand-100">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Fetching latest invoices, projects and transactions...</span>
            </div>
          )}

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'OVERVIEW' && (
            <div className="space-y-6">
              {/* Primary Contact Card */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-2 text-slate-400 text-[11px] font-bold uppercase tracking-wider mb-1">
                    <User className="w-3.5 h-3.5 text-brand-600" />
                    <span>Contact Person</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900">{d.contactPerson || '—'}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{d.companyName}</p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-2 text-slate-400 text-[11px] font-bold uppercase tracking-wider mb-1">
                    <Phone className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Direct Phone</span>
                  </div>
                  <p className="text-sm font-mono font-bold text-slate-900">{d.phone || '—'}</p>
                  <a
                    href={`tel:${d.phone}`}
                    className="text-xs text-brand-600 hover:underline inline-flex items-center gap-1 mt-0.5"
                  >
                    <span>Click to call</span>
                  </a>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-2 text-slate-400 text-[11px] font-bold uppercase tracking-wider mb-1">
                    <Mail className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Email Address</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 truncate">{d.email || '—'}</p>
                  <a
                    href={`mailto:${d.email}`}
                    className="text-xs text-indigo-600 hover:underline inline-flex items-center gap-1 mt-0.5 truncate"
                  >
                    <span>Compose email</span>
                  </a>
                </div>
              </div>

              {/* Detailed Client Information Grid */}
              <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-3">
                <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider pb-1 border-b border-slate-200">
                  Corporate & Billing Profile
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-400 font-semibold block">Client ID</span>
                    <span className="font-mono font-bold text-brand-700">{d.clientId}</span>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-400 font-semibold block">Client Type &amp; Industry</span>
                    <span className="font-semibold text-slate-800">
                      {d.clientType || 'B2B'}{d.industryName ? ` • ${d.industryName}` : ''}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-400 font-semibold block">Designation</span>
                    <span className="font-semibold text-slate-800">{d.designation || '—'}</span>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-400 font-semibold block">GSTIN (Tax ID)</span>
                    <span className="font-mono font-bold text-slate-800">{d.gstin || 'Unregistered'}</span>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-400 font-semibold block">PAN Number</span>
                    <span className="font-mono font-bold text-slate-800">{d.panNumber || '—'}</span>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-400 font-semibold block">Billing City &amp; PIN</span>
                    <span className="font-semibold text-slate-800">
                      {d.city || 'Pune'}, {d.state || 'Maharashtra'}{d.postalCode ? ` - ${d.postalCode}` : ''}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-400 font-semibold block">WhatsApp / Alt Phone</span>
                    <span className="font-mono text-slate-800">
                      {d.whatsappNumber || d.phone || '—'}
                      {d.alternatePhone ? ` / ${d.alternatePhone}` : ''}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-400 font-semibold block">Commercial Terms</span>
                    <span className="font-semibold text-slate-800">
                      {d.paymentTerms || '15 Days'}
                      {d.preferredPaymentMode ? ` (${d.preferredPaymentMode})` : ''}
                      {d.creditLimit ? ` · Limit ₹${Number(d.creditLimit).toLocaleString('en-IN')}` : ''}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-400 font-semibold block">Account Manager</span>
                    <span className="font-semibold text-slate-800">{d.assignedTo?.name || 'Unassigned'}</span>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-400 font-semibold block">Official Website</span>
                    {d.website ? (
                      <a
                        href={d.website.startsWith('http') ? d.website : `https://${d.website}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-brand-600 hover:underline flex items-center gap-1 truncate"
                      >
                        <Globe className="w-3 h-3" />
                        <span className="truncate">{d.website}</span>
                      </a>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </div>

                  <div className="sm:col-span-2 md:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="text-[11px] text-slate-400 font-semibold block">Registered Billing Address</span>
                      <span className="font-medium text-slate-800">{d.billingAddress || 'No billing address provided'}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-400 font-semibold block">Shipping Address</span>
                      <span className="font-medium text-slate-800">{d.shippingAddress || d.billingAddress || 'Same as billing'}</span>
                    </div>
                  </div>

                  {d.notes && (
                    <div className="sm:col-span-2 md:col-span-3 pt-2 border-t border-slate-200">
                      <span className="text-[11px] text-slate-400 font-semibold block">Executive Notes</span>
                      <p className="font-medium text-slate-700 mt-1 whitespace-pre-wrap">{d.notes}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Portal Credentials Section */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-bold text-slate-900">Client Self-Service Portal Access</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {d.user
                      ? `Portal account is active for login email: ${d.user.email}`
                      : 'Client portal is not yet enabled for this account.'}
                  </p>
                </div>
                <div className="text-xs">
                  {d.user ? (
                    <span className="px-3 py-1 bg-emerald-100 text-emerald-800 font-bold rounded-lg border border-emerald-200">
                      Active Credentials
                    </span>
                  ) : (
                    <span className="px-3 py-1 bg-slate-200 text-slate-700 font-bold rounded-lg">
                      Pending Provisioning
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: FINANCIALS & INVOICES */}
          {activeTab === 'FINANCIALS' && (
            <div className="space-y-5">
              <div>
                <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider pb-2 border-b border-slate-100 flex items-center justify-between">
                  <span>Tax Invoices ({invoicesCount})</span>
                </h4>
                {invoicesCount === 0 ? (
                  <div className="py-8 text-center text-slate-400 text-xs">
                    <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-semibold text-slate-600">No invoices issued yet</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">GST tax invoices will appear here once generated.</p>
                  </div>
                ) : (
                  <div className="space-y-2 mt-3">
                    {d.invoices.map((inv: any) => (
                      <div
                        key={inv.id}
                        className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-brand-700">{inv.invoiceId}</span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.2 rounded-full ${
                                inv.status === 'PAID'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : inv.status === 'PARTIALLY_PAID'
                                  ? 'bg-blue-100 text-blue-800'
                                  : inv.status === 'OVERDUE'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {inv.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Date: {inv.invoiceDate ? new Date(inv.invoiceDate).toLocaleDateString('en-IN') : '—'} • Due:{' '}
                            {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString('en-IN') : '—'}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono text-xs font-black text-slate-900">
                            ₹{Number(inv.grandTotal || 0).toLocaleString('en-IN')}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            Balance: ₹{Number(inv.balanceDue || 0).toLocaleString('en-IN')}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quotations / Proposals */}
              <div>
                <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider pb-2 border-b border-slate-100">
                  Quotations & Proposals ({((d.quotations?.length || 0) + (d.proposals?.length || 0))})
                </h4>
                {((d.quotations?.length || 0) + (d.proposals?.length || 0)) === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No quotations recorded for this client.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                    {d.quotations?.map((q: any) => (
                      <div key={q.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                        <span className="font-mono text-xs font-bold text-slate-800">{q.quotationId}</span>
                        <p className="text-xs font-bold text-brand-700 mt-1">₹{Number(q.totalAmount || 0).toLocaleString('en-IN')}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">Status: {q.status}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PROJECTS */}
          {activeTab === 'PROJECTS' && (
            <div className="space-y-3">
              <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider pb-2 border-b border-slate-100">
                Active Client Projects ({projectsCount})
              </h4>
              {projectsCount === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  <FolderKanban className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-semibold text-slate-600">No projects linked</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Projects assigned to this client will appear here.</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {d.projects.map((proj: any) => (
                    <div key={proj.id} className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-mono text-xs font-bold text-brand-700">{proj.projectId}</span>
                          <h5 className="text-sm font-bold text-slate-900">{proj.name}</h5>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                          {proj.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">{proj.description || 'No description provided'}</p>
                      <div className="flex items-center justify-between text-[11px] text-slate-600 pt-2 border-t border-slate-200">
                        <span>Budget: ₹{Number(proj.budget || 0).toLocaleString('en-IN')}</span>
                        <span>Manager: {proj.manager?.name || 'Assigned'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: SUPPORT & ACTIVITIES */}
          {activeTab === 'SUPPORT' && (
            <div className="space-y-4">
              <div>
                <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider pb-2 border-b border-slate-100">
                  Support Tickets ({supportCount})
                </h4>
                {supportCount === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No open or resolved support tickets.</p>
                ) : (
                  <div className="space-y-2 mt-2">
                    {d.supportTickets.map((tck: any) => (
                      <div key={tck.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                        <div>
                          <span className="font-mono text-[11px] font-bold text-brand-700">{tck.ticketId}</span>
                          <p className="text-xs font-bold text-slate-900">{tck.subject}</p>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                          {tck.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider pb-2 border-b border-slate-100">
                  Client Activity &amp; Modification History ({d.activities?.length || 0})
                </h4>
                {(!d.activities || d.activities.length === 0) ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No activity records logged yet.</p>
                ) : (
                  <div className="space-y-2 mt-2">
                    {d.activities.map((act: any) => (
                      <div key={act.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-mono font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded border border-brand-200">
                            {act.type}
                          </span>
                          <span className="text-slate-400 font-mono">
                            {new Date(act.createdAt).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-800">{act.summary}</p>
                        {act.details && <p className="text-[11px] text-slate-500">{act.details}</p>}
                        {act.user && (
                          <p className="text-[10px] text-slate-400">
                            By: <strong>{act.user.name}</strong> ({act.user.role?.replace('_', ' ')})
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 flex-shrink-0">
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
                Edit Client Details
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-xl transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Edit Client Modal ────────────────────────────────────────────────────────
const CLIENT_STATUSES = ['ACTIVE', 'INACTIVE', 'ON_HOLD', 'ONBOARDING', 'PROJECT_ONGOING', 'COMPLETED'];

export const EditClientModal: React.FC<{
  client: ClientRecord;
  onClose: () => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ client, onClose, onSuccess, onError }) => {
  const { isSuperAdmin, isAdmin, isSalesManager } = useAuth();
  const canReassign = isSuperAdmin || isAdmin || isSalesManager;
  const [employees, setEmployees] = useState<any[]>([]);
  const [industries, setIndustries] = useState<any[]>([]);

  const [form, setForm] = useState({
    companyName: client.companyName || '',
    clientType: client.clientType || 'B2B',
    industryName: client.industryName || '',
    contactPerson: client.contactPerson || '',
    designation: client.designation || '',
    phone: client.phone || '',
    whatsappNumber: client.whatsappNumber || '',
    alternatePhone: client.alternatePhone || '',
    email: client.email || '',
    website: client.website || '',
    billingAddress: client.billingAddress || '',
    shippingAddress: client.shippingAddress || '',
    city: client.city || 'Pune',
    state: client.state || 'Maharashtra',
    postalCode: client.postalCode || '',
    country: client.country || 'India',
    gstin: client.gstin || '',
    panNumber: client.panNumber || '',
    paymentTerms: client.paymentTerms || '15 Days',
    creditLimit: client.creditLimit !== undefined && client.creditLimit !== null ? String(client.creditLimit) : '',
    preferredPaymentMode: client.preferredPaymentMode || '',
    assignedToId: client.assignedToId || client.assignedTo?.id || '',
    status: client.status || 'ACTIVE',
    notes: client.notes || '',
  });
  const [saving, setSaving] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [isCustomClientType, setIsCustomClientType] = useState(
    Boolean(client.clientType && !['B2B', 'B2C', 'Corporate'].includes(client.clientType))
  );

  useEffect(() => {
    api.get('/catalog/industries').then((res) => setIndustries(res.data.data || [])).catch(() => {});
    if (canReassign) {
      api.get('/users/employees?status=true').then((res) => setEmployees(res.data.data || [])).catch(() => {});
    }
  }, [canReassign]);

  const handleChange = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (field === 'phone') {
      const clean = value.replace(/[\s\-+]/g, '');
      if (clean && clean.length < 10) {
        setPhoneError('Phone number should have at least 10 digits');
      } else {
        setPhoneError('');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.companyName.trim()) {
      onError('Company Name is required');
      return;
    }
    if (!form.contactPerson.trim()) {
      onError('Contact Representative name is required');
      return;
    }
    if (!form.phone.trim()) {
      onError('Phone number is required');
      return;
    }
    if (!form.email.trim()) {
      onError('Email address is required');
      return;
    }

    setSaving(true);
    try {
      const payload: any = {
        ...form,
        gstin: form.gstin.trim().toUpperCase() || null,
        creditLimit: form.creditLimit ? Number(form.creditLimit) : 0,
      };
      if (!canReassign) {
        delete payload.assignedToId;
      }
      await api.put(`/clients/${client.id}`, payload);
      onSuccess(`Client ${client.clientId} (${form.companyName}) updated successfully`);
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to update client account.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-medium text-slate-800 transition';
  const labelCls = 'block text-[11px] font-bold text-slate-600 mb-1';
  const selectCls =
    'w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-bold text-slate-800 transition';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-scaleIn">
        {/* Header */}
        <div className="p-5 sm:p-6 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-black tracking-wider px-2 py-0.5 bg-brand-500/20 text-brand-300 rounded-lg border border-brand-400/30">
                {client.clientId}
              </span>
              <span className="text-xs text-slate-400">Edit Client Account</span>
            </div>
            <h3 className="text-lg font-black text-white mt-1">{client.companyName}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-2 text-slate-400 hover:text-white rounded-xl transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {/* Company & Contact */}
          <div>
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider mb-3 pb-1 border-b border-slate-100">
              Corporate & Contact Information
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Company / Organization Name *</label>
                <input
                  type="text"
                  required
                  value={form.companyName}
                  onChange={(e) => handleChange('companyName', e.target.value)}
                  className={inputCls}
                  placeholder="e.g. Paranjape Schemes Construction Ltd."
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelCls}>Client Type</label>
                  {isCustomClientType ? (
                    <div className="relative">
                      <input
                        type="text"
                        required
                        value={form.clientType}
                        onChange={(e) => handleChange('clientType', e.target.value)}
                        placeholder="Custom client type..."
                        className={`${inputCls} pr-7`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomClientType(false);
                          handleChange('clientType', 'B2B');
                        }}
                        title="Back to preset options"
                        aria-label="Back to preset options"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <select
                      value={form.clientType}
                      onChange={(e) => {
                        if (e.target.value === '__CUSTOM__') {
                          setIsCustomClientType(true);
                          handleChange('clientType', '');
                        } else {
                          handleChange('clientType', e.target.value);
                        }
                      }}
                      className={selectCls}
                    >
                      <option value="B2B">B2B</option>
                      <option value="B2C">B2C</option>
                      <option value="Corporate">Corporate</option>
                      <option value="__CUSTOM__">Other (Manual)</option>
                    </select>
                  )}
                </div>
                <div>
                  <label className={labelCls}>Industry</label>
                  <select value={form.industryName} onChange={(e) => handleChange('industryName', e.target.value)} className={inputCls}>
                    <option value="">Select...</option>
                    {industries.map((ind) => (
                      <option key={ind.id} value={ind.name}>{ind.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className={labelCls}>Contact Representative *</label>
                <input
                  type="text"
                  required
                  value={form.contactPerson}
                  onChange={(e) => handleChange('contactPerson', e.target.value)}
                  className={inputCls}
                  placeholder="e.g. Shashank Paranjape"
                />
              </div>

              <div>
                <label className={labelCls}>Designation</label>
                <input
                  type="text"
                  value={form.designation}
                  onChange={(e) => handleChange('designation', e.target.value)}
                  className={inputCls}
                  placeholder="e.g. Director"
                />
              </div>

              <div>
                <label className={labelCls}>Email Address *</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  className={inputCls}
                  placeholder="e.g. contact@company.in"
                />
              </div>

              <div>
                <label className={labelCls}>Phone Number *</label>
                <input
                  type="text"
                  required
                  value={form.phone}
                  onChange={(e) => handleChange('phone', e.target.value)}
                  className={inputCls}
                  placeholder="+91 98220 11420"
                />
                {phoneError && <p className="text-[11px] text-rose-500 mt-1">{phoneError}</p>}
              </div>

              <div>
                <label className={labelCls}>WhatsApp Number</label>
                <input
                  type="text"
                  value={form.whatsappNumber}
                  onChange={(e) => handleChange('whatsappNumber', e.target.value)}
                  className={inputCls}
                  placeholder="Defaults to phone"
                />
              </div>

              <div>
                <label className={labelCls}>Alternate Phone</label>
                <input
                  type="text"
                  value={form.alternatePhone}
                  onChange={(e) => handleChange('alternatePhone', e.target.value)}
                  className={inputCls}
                  placeholder="Alternate contact"
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelCls}>Official Website</label>
                <input
                  type="text"
                  value={form.website}
                  onChange={(e) => handleChange('website', e.target.value)}
                  className={inputCls}
                  placeholder="e.g. https://www.pscl.in"
                />
              </div>
            </div>
          </div>

          {/* Tax & Billing Details */}
          <div>
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider mb-3 pb-1 border-b border-slate-100">
              Tax, Billing & Location
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>GSTIN (15-Char Tax ID)</label>
                <input
                  type="text"
                  maxLength={15}
                  value={form.gstin}
                  onChange={(e) => handleChange('gstin', e.target.value.toUpperCase())}
                  className={`${inputCls} font-mono uppercase`}
                  placeholder="e.g. 27AAAAA0000A1Z5"
                />
              </div>

              <div>
                <label className={labelCls}>PAN Number</label>
                <input
                  type="text"
                  value={form.panNumber}
                  onChange={(e) => handleChange('panNumber', e.target.value.toUpperCase())}
                  className={`${inputCls} font-mono uppercase`}
                  placeholder="e.g. ABCDE1234F"
                />
              </div>

              <div>
                <label className={labelCls}>City</label>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => handleChange('city', e.target.value)}
                  className={inputCls}
                  placeholder="e.g. Pune"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelCls}>State</label>
                  <input
                    type="text"
                    value={form.state}
                    onChange={(e) => handleChange('state', e.target.value)}
                    className={inputCls}
                    placeholder="Maharashtra"
                  />
                </div>
                <div>
                  <label className={labelCls}>PIN Code</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={form.postalCode}
                    onChange={(e) => handleChange('postalCode', e.target.value)}
                    className={`${inputCls} font-mono`}
                    placeholder="411038"
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>Registered Billing Address</label>
                <input
                  type="text"
                  value={form.billingAddress}
                  onChange={(e) => handleChange('billingAddress', e.target.value)}
                  className={inputCls}
                  placeholder="Street address, Office no"
                />
              </div>

              <div>
                <label className={labelCls}>Shipping Address</label>
                <input
                  type="text"
                  value={form.shippingAddress}
                  onChange={(e) => handleChange('shippingAddress', e.target.value)}
                  className={inputCls}
                  placeholder="Delivery address"
                />
              </div>

              <div>
                <label className={labelCls}>Payment Terms</label>
                <select value={form.paymentTerms} onChange={(e) => handleChange('paymentTerms', e.target.value)} className={inputCls}>
                  <option value="Immediate">Immediate</option>
                  <option value="7 Days">7 Days</option>
                  <option value="15 Days">15 Days</option>
                  <option value="30 Days">30 Days</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelCls}>Credit Limit (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.creditLimit}
                    onChange={(e) => handleChange('creditLimit', e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelCls}>Preferred Mode</label>
                  <select value={form.preferredPaymentMode} onChange={(e) => handleChange('preferredPaymentMode', e.target.value)} className={inputCls}>
                    <option value="">Any</option>
                    <option value="UPI">UPI</option>
                    <option value="NEFT">NEFT</option>
                    <option value="RTGS">RTGS</option>
                    <option value="IMPS">IMPS</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
              </div>

              {canReassign && (
                <div>
                  <label className={labelCls}>Account Manager</label>
                  <select value={form.assignedToId} onChange={(e) => handleChange('assignedToId', e.target.value)} className={selectCls}>
                    <option value="">Unassigned</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.employeeId || emp.role?.replace('_', ' ')})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className={labelCls}>Account Status</label>
                <select
                  value={form.status}
                  onChange={(e) => handleChange('status', e.target.value)}
                  className={selectCls}
                >
                  {CLIENT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className={labelCls}>Internal Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => handleChange('notes', e.target.value)}
              className={inputCls}
              placeholder="Commercial terms, preferred payment schedule, account manager remarks..."
            />
          </div>

          {/* Footer Buttons */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="w-full sm:w-auto px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50 transition disabled:opacity-50 text-center"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-70 text-center"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  Save Changes
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── Delete Client Confirmation Dialog ───────────────────────────────────────
export const DeleteClientDialog: React.FC<{
  client: ClientRecord;
  onClose: () => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ client, onClose, onSuccess, onError }) => {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/clients/${client.id}`);
      onSuccess(`Client ${client.clientId} (${client.companyName}) has been permanently deleted`);
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to delete client account. Please try again.');
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => e.target === e.currentTarget && !deleting && onClose()}
    >
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-scaleIn">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 flex-shrink-0">
            <Trash2 className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Delete Client Account</h3>
            <p className="text-xs text-slate-500 font-mono">{client.clientId}</p>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 mb-4 text-xs space-y-1">
          <p className="font-bold text-slate-900">{client.companyName}</p>
          <p className="text-slate-500">Contact: {client.contactPerson} ({client.phone})</p>
          {client.city && <p className="text-slate-500">Location: {client.city}, {client.state || 'MH'}</p>}
        </div>

        <p className="text-xs text-rose-600 font-medium mb-6">
          Are you sure you want to delete this client account? This will permanently remove the client and their linked records. This action cannot be undone.
        </p>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50 transition disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="inline-flex items-center gap-2 px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-70"
          >
            {deleting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Deleting...
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" />
                Yes, Delete
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
