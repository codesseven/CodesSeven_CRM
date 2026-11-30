import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import {
  X,
  Phone,
  MessageSquare,
  Mail,
  Users,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Calendar,
  Save,
  Loader2,
  Trash2,
  ExternalLink,
  Copy,
  Check,
  Send,
  UserCheck,
  History,
  FileText,
  Building2,
  Tag,
  Share2
} from 'lucide-react';
import { FollowUp, Lead, Client } from '../../types';

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  employeeId: string;
  role: string;
}

// ─── 1. View Follow-Up Details & Interaction Timeline Modal ───────────────────
export const ViewFollowUpModal: React.FC<{
  followUp: FollowUp;
  onClose: () => void;
  onEdit?: (followUp: FollowUp) => void;
  onComplete?: (followUp: FollowUp) => void;
  onReschedule?: (followUp: FollowUp) => void;
  onWhatsApp?: (followUp: FollowUp) => void;
}> = ({ followUp, onClose, onEdit, onComplete, onReschedule, onWhatsApp }) => {
  const [copied, setCopied] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'DETAILS' | 'HISTORY'>('DETAILS');

  const targetId = followUp.leadId || followUp.clientId;
  const isLead = Boolean(followUp.leadId);

  useEffect(() => {
    if (targetId) {
      setHistoryLoading(true);
      const param = isLead ? `leadId=${targetId}` : `clientId=${targetId}`;
      api
        .get(`/followups/history?${param}`)
        .then((res) => {
          setTimeline(res.data.data.timeline || []);
        })
        .catch(() => {})
        .finally(() => setHistoryLoading(false));
    }
  }, [targetId, isLead]);

  const handleCopyId = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(followUp.followupId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const targetName = followUp.lead?.companyName || followUp.client?.companyName || 'Prospect Account';
  const contactName = followUp.lead?.contactPerson || followUp.client?.contactPerson || '—';
  const phone = followUp.lead?.phone || followUp.client?.phone || '';
  const email = followUp.lead?.email || followUp.client?.email || '';
  const priority = (followUp as any).priority || 'MEDIUM';

  const sched = new Date(followUp.scheduledAt);
  const isPast = sched < new Date();
  const isOverdue = followUp.status === 'PENDING' && isPast;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-scaleIn">
        {/* Header */}
        <div className="p-5 sm:p-6 bg-slate-900 text-white relative flex-shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-black tracking-wider px-2.5 py-1 bg-brand-500/20 text-brand-300 rounded-lg border border-brand-400/30 flex items-center gap-1.5">
                  <span>{followUp.followupId}</span>
                  <button onClick={handleCopyId} type="button" className="hover:text-white transition">
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </span>

                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                    followUp.status === 'COMPLETED'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : isOverdue
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                  }`}
                >
                  {isOverdue ? 'OVERDUE' : followUp.status}
                </span>

                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                    priority === 'HIGH'
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      : priority === 'LOW'
                      ? 'bg-slate-700 text-slate-300'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {priority} Priority
                </span>

                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 uppercase">
                  {followUp.type}
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-black text-white truncate">{targetName}</h2>
              <p className="text-xs text-slate-400 flex items-center gap-2">
                <span>{contactName}</span>
                {phone && (
                  <>
                    <span>•</span>
                    <span className="font-mono">{phone}</span>
                  </>
                )}
              </p>
            </div>

            <button
              onClick={onClose}
              type="button"
              className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition flex-shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-3 mt-4 pt-3 border-t border-slate-800 text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('DETAILS')}
              className={`pb-1.5 border-b-2 transition flex items-center gap-1.5 ${
                activeTab === 'DETAILS' ? 'border-brand-400 text-brand-300' : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Action Details</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('HISTORY')}
              className={`pb-1.5 border-b-2 transition flex items-center gap-1.5 ${
                activeTab === 'HISTORY' ? 'border-brand-400 text-brand-300' : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Full Interaction Timeline ({timeline.length})</span>
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 text-slate-700">
          {activeTab === 'DETAILS' && (
            <div className="space-y-4">
              {/* Timing & Officer Banner */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Scheduled Date & Time
                  </span>
                  <p className={`text-base font-black ${isOverdue ? 'text-rose-600' : 'text-slate-900'}`}>
                    {sched.toLocaleDateString('en-IN', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
                  </p>
                  <p className="text-xs font-mono text-slate-500 mt-0.5">
                    Time: {sched.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Assigned Account Officer
                  </span>
                  <p className="text-base font-black text-slate-900">
                    {followUp.assignedTo?.name || 'Unassigned'}
                  </p>
                  <p className="text-xs font-mono text-slate-500 mt-0.5">
                    ID: {followUp.assignedTo?.employeeId || 'STAFF'} • {followUp.assignedTo?.email || 'N/A'}
                  </p>
                </div>
              </div>

              {/* Remarks / Action Plan */}
              <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-1.5">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Remarks & Talking Points
                </span>
                <p className="text-xs font-medium text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {(followUp.remarks || 'No specific remarks recorded for this follow-up.').replace(/^\[(HIGH|MEDIUM|LOW)\]\s*/i, '')}
                </p>
              </div>

              {/* Outcome (if completed) */}
              {followUp.outcome && (
                <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-1.5">
                  <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Recorded Discussion Outcome</span>
                  </span>
                  <p className="text-xs font-semibold text-emerald-950 whitespace-pre-wrap leading-relaxed">
                    {followUp.outcome}
                  </p>
                  {followUp.completedAt && (
                    <p className="text-[10px] text-emerald-600 pt-1 border-t border-emerald-200/60 font-mono">
                      Completed on: {new Date(followUp.completedAt).toLocaleString('en-IN')}
                    </p>
                  )}
                </div>
              )}

              {/* Quick Communication Actions Bar */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-700">Quick Outreach:</div>
                <div className="flex items-center gap-2">
                  {phone && (
                    <a
                      href={`tel:${phone}`}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs inline-flex items-center gap-1.5 transition"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call Now</span>
                    </a>
                  )}

                  {phone && onWhatsApp && (
                    <button
                      type="button"
                      onClick={() => onWhatsApp(followUp)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs inline-flex items-center gap-1.5 transition"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>WhatsApp Template</span>
                    </button>
                  )}

                  {email && (
                    <a
                      href={`mailto:${email}`}
                      className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Email</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: TIMELINE / HISTORY */}
          {activeTab === 'HISTORY' && (
            <div className="space-y-3">
              {historyLoading ? (
                <div className="py-12 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-brand-600" />
                  <span>Loading full communication history...</span>
                </div>
              ) : timeline.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  <History className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-semibold text-slate-600">No interaction history found</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Follow-ups and messages will form the timeline here.</p>
                </div>
              ) : (
                <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                  {timeline.map((item, idx) => {
                    const isFup = item.source === 'FOLLOW_UP';
                    return (
                      <div key={item.id || idx} className="relative group">
                        <div className="absolute -left-6 top-1 w-3.5 h-3.5 rounded-full border-2 border-white bg-brand-600 shadow-xs"></div>
                        <div className="p-3 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200 transition space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-slate-800">{item.title}</span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {new Date(item.timestamp).toLocaleString('en-IN')}
                            </span>
                          </div>
                          {item.details && (
                            <p className="text-xs text-slate-600 whitespace-pre-wrap">{item.details}</p>
                          )}
                          {item.outcome && (
                            <p className="text-xs text-emerald-700 font-semibold mt-1">
                              Outcome: {item.outcome}
                            </p>
                          )}
                          {item.employeeName && (
                            <p className="text-[10px] text-slate-400 pt-1 border-t border-slate-200/60">
                              Handled by: {item.employeeName}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Buttons */}
        <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
          <div className="flex items-center gap-2">
            {followUp.status === 'PENDING' && onComplete && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onComplete(followUp);
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mark Completed</span>
              </button>
            )}

            {followUp.status === 'PENDING' && onReschedule && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReschedule(followUp);
                }}
                className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition inline-flex items-center gap-1.5"
              >
                <Clock className="w-3.5 h-3.5 text-brand-600" />
                <span>Reschedule</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(followUp);
                }}
                className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs transition"
              >
                Edit Details
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-xl transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── 2. Create / Edit Follow-Up Modal ─────────────────────────────────────────
export const CreateEditFollowUpModal: React.FC<{
  followUp?: FollowUp | null;
  initialDate?: string;
  leads: Lead[];
  clients: Client[];
  staff: StaffUser[];
  onClose: () => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ followUp, initialDate, leads, clients, staff, onClose, onSuccess, onError }) => {
  const isEditing = Boolean(followUp);

  const [form, setForm] = useState({
    targetType: followUp?.clientId ? 'CLIENT' : 'LEAD',
    leadId: followUp?.leadId || '',
    clientId: followUp?.clientId || '',
    type: followUp?.type || 'CALL',
    priority: (followUp as any)?.priority || 'MEDIUM',
    scheduledAt: followUp?.scheduledAt
      ? new Date(followUp.scheduledAt).toISOString().slice(0, 16)
      : initialDate
      ? `${initialDate}T10:00`
      : '',
    remarks: followUp?.remarks ? followUp.remarks.replace(/^\[(HIGH|MEDIUM|LOW)\]\s*/i, '') : '',
    assignedToId: followUp?.assignedToId || '',
  });

  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.scheduledAt) {
      onError('Scheduled Date and Time are required');
      return;
    }

    if (form.targetType === 'LEAD' && !form.leadId) {
      onError('Please select a target Lead');
      return;
    }

    if (form.targetType === 'CLIENT' && !form.clientId) {
      onError('Please select a target Client');
      return;
    }

    setSaving(true);
    try {
      const payload: any = {
        type: form.type,
        priority: form.priority,
        scheduledAt: form.scheduledAt,
        remarks: form.remarks,
        assignedToId: form.assignedToId || undefined,
      };

      if (form.targetType === 'LEAD') {
        payload.leadId = form.leadId;
        payload.clientId = null;
      } else {
        payload.clientId = form.clientId;
        payload.leadId = null;
      }

      if (isEditing && followUp) {
        await api.put(`/followups/${followUp.id}`, payload);
        onSuccess(`Follow-up ${followUp.followupId} updated successfully`);
      } else {
        const res = await api.post('/followups', payload);
        onSuccess(res.data.message || 'Follow-up scheduled successfully');
      }
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to save follow-up');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-medium text-slate-800 transition';
  const labelCls = 'block text-[11px] font-bold text-slate-600 mb-1';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <div className="bg-white rounded-3xl max-w-lg w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-scaleIn">
        <div className="p-5 sm:p-6 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
          <div>
            <span className="font-mono text-xs font-bold text-brand-300">
              {isEditing ? followUp?.followupId : 'NEW SCHEDULE'}
            </span>
            <h3 className="text-lg font-black text-white mt-0.5">
              {isEditing ? 'Edit Scheduled Follow-up' : 'Schedule Business Follow-up'}
            </h3>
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

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {/* Target Entity Switcher */}
          {!isEditing && (
            <div className="p-1 bg-slate-100 rounded-xl flex items-center gap-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setForm({ ...form, targetType: 'LEAD', clientId: '' })}
                className={`flex-1 py-1.5 rounded-lg transition ${
                  form.targetType === 'LEAD' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Lead Prospect ({leads.length})
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, targetType: 'CLIENT', leadId: '' })}
                className={`flex-1 py-1.5 rounded-lg transition ${
                  form.targetType === 'CLIENT' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Client Account ({clients.length})
              </button>
            </div>
          )}

          {/* Select Lead / Client */}
          {!isEditing && form.targetType === 'LEAD' && (
            <div>
              <label className={labelCls}>Select Lead Prospect *</label>
              <select
                required
                value={form.leadId}
                onChange={(e) => setForm({ ...form, leadId: e.target.value })}
                className={inputCls}
              >
                <option value="">Choose a business lead...</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.companyName} ({l.leadId}) — {l.contactPerson}
                  </option>
                ))}
              </select>
            </div>
          )}

          {!isEditing && form.targetType === 'CLIENT' && (
            <div>
              <label className={labelCls}>Select Client Account *</label>
              <select
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                className={inputCls}
              >
                <option value="">Choose a client account...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName} ({c.clientId}) — {c.contactPerson}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Type & Priority Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Communication Channel</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as any })}
                className={inputCls}
              >
                <option value="CALL">Phone Call</option>
                <option value="WHATSAPP">WhatsApp Message</option>
                <option value="EMAIL">Email Outreach</option>
                <option value="MEETING">In-Person / Online Meeting</option>
                <option value="SITE_VISIT">Client Site Visit</option>
                <option value="DEMO">Product Demo Walkthrough</option>
              </select>
            </div>

            <div>
              <label className={labelCls}>Action Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className={inputCls}
              >
                <option value="HIGH">High Priority (Urgent)</option>
                <option value="MEDIUM">Medium Priority (Standard)</option>
                <option value="LOW">Low Priority (Casual)</option>
              </select>
            </div>
          </div>

          {/* Scheduled Date & Time */}
          <div>
            <label className={labelCls}>Scheduled Date & Time *</label>
            <input
              type="datetime-local"
              required
              value={form.scheduledAt}
              onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
              className={inputCls}
            />
          </div>

          {/* Assigned Staff */}
          <div>
            <label className={labelCls}>Assign Responsible Officer</label>
            <select
              value={form.assignedToId}
              onChange={(e) => setForm({ ...form, assignedToId: e.target.value })}
              className={inputCls}
            >
              <option value="">Current User / Default Staff</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.employeeId}) — {s.role.replace('_', ' ')}
                </option>
              ))}
            </select>
          </div>

          {/* Remarks & Plan */}
          <div>
            <label className={labelCls}>Discussion Agenda / Remarks</label>
            <textarea
              rows={3}
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              placeholder="Key talking points, quotation discussion, payment reminder..."
              className={inputCls}
            />
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50 transition disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs transition disabled:opacity-70"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  {isEditing ? 'Save Changes' : 'Confirm Schedule'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── 3. Complete Follow-Up Modal (Outcome + Optional Next Follow-up) ─────────
export const CompleteFollowUpModal: React.FC<{
  followUp: FollowUp;
  onClose: () => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ followUp, onClose, onSuccess, onError }) => {
  const [outcome, setOutcome] = useState('');
  const [remarks, setRemarks] = useState(followUp.remarks ? followUp.remarks.replace(/^\[(HIGH|MEDIUM|LOW)\]\s*/i, '') : '');
  const [scheduleNext, setScheduleNext] = useState(false);
  const [nextDate, setNextDate] = useState('');
  const [nextType, setNextType] = useState('CALL');
  const [nextRemarks, setNextRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const outcomePresets = [
    'Client agreed to quotation, requested proposal PDF via WhatsApp.',
    'Product demo successfully completed. Decision maker interested.',
    'Client requested callback next week after internal discussion.',
    'Call not answered / voicemail left.',
    'Negotiation on payment terms in progress.',
    'Contract signed / project confirmed.',
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outcome.trim()) {
      onError('Discussion outcome is required to mark follow-up as complete.');
      return;
    }

    if (scheduleNext && !nextDate) {
      onError('Please select the Next Follow-up Date & Time');
      return;
    }

    setSaving(true);
    try {
      await api.put(`/followups/${followUp.id}`, {
        status: 'COMPLETED',
        outcome,
        remarks,
        nextFollowUpDate: scheduleNext ? nextDate : null,
        nextFollowUpType: scheduleNext ? nextType : undefined,
        nextFollowUpRemarks: scheduleNext ? nextRemarks : undefined,
      });

      onSuccess(`Follow-up ${followUp.followupId} marked as completed!`);
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to complete follow-up');
    } finally {
      setSaving(false);
    }
  };

  const targetName = followUp.lead?.companyName || followUp.client?.companyName || 'Prospect';
  const inputCls =
    'w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-medium text-slate-800 transition';
  const labelCls = 'block text-[11px] font-bold text-slate-600 mb-1';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <div className="bg-white rounded-3xl max-w-lg w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-scaleIn">
        <div className="p-5 sm:p-6 bg-emerald-800 text-white flex items-center justify-between flex-shrink-0">
          <div>
            <span className="font-mono text-xs font-bold text-emerald-300">
              {followUp.followupId} • COMPLETE ACTION
            </span>
            <h3 className="text-lg font-black text-white mt-0.5">Record Outcome for {targetName}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-2 text-emerald-300 hover:text-white rounded-xl transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {/* Discussion Outcome */}
          <div>
            <label className={labelCls}>Discussion Outcome *</label>
            <textarea
              rows={3}
              required
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              placeholder="e.g. Discussed proposal, client agreed on pricing and requested quotation link..."
              className={inputCls}
            />

            {/* Quick Presets */}
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="text-[10px] text-slate-400 font-bold self-center">Presets:</span>
              {outcomePresets.map((preset, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setOutcome(preset)}
                  className="text-[10px] bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200 rounded-md px-2 py-0.5 transition text-left"
                >
                  {preset.slice(0, 32)}...
                </button>
              ))}
            </div>
          </div>

          {/* Remarks */}
          <div>
            <label className={labelCls}>Final Discussion Notes</label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Any additional notes or action points..."
              className={inputCls}
            />
          </div>

          {/* Schedule Next Follow-up Checkbox */}
          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={scheduleNext}
                onChange={(e) => setScheduleNext(e.target.checked)}
                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300"
              />
              <span className="text-xs font-bold text-slate-800">
                Automatically Schedule Next Follow-up
              </span>
            </label>

            {scheduleNext && (
              <div className="space-y-3 pt-2 border-t border-slate-200 animate-fadeIn">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className={labelCls}>Next Date & Time *</label>
                    <input
                      type="datetime-local"
                      required={scheduleNext}
                      value={nextDate}
                      onChange={(e) => setNextDate(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Channel</label>
                    <select
                      value={nextType}
                      onChange={(e) => setNextType(e.target.value)}
                      className={inputCls}
                    >
                      <option value="CALL">Phone Call</option>
                      <option value="WHATSAPP">WhatsApp</option>
                      <option value="EMAIL">Email</option>
                      <option value="MEETING">Meeting</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Next Agenda / Remarks</label>
                  <input
                    type="text"
                    value={nextRemarks}
                    onChange={(e) => setNextRemarks(e.target.value)}
                    placeholder="e.g. Follow-up on quotation approval and token payment"
                    className={inputCls}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Recording...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Mark Completed
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── 4. Reschedule Follow-Up Modal ───────────────────────────────────────────
export const RescheduleFollowUpModal: React.FC<{
  followUp: FollowUp;
  onClose: () => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ followUp, onClose, onSuccess, onError }) => {
  const [rescheduledTo, setRescheduledTo] = useState(
    new Date(followUp.scheduledAt).toISOString().slice(0, 16)
  );
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduledTo) {
      onError('Please choose a valid new date and time');
      return;
    }

    setSaving(true);
    try {
      await api.put(`/followups/${followUp.id}`, {
        rescheduledTo,
        remarks: reason ? `Rescheduled: ${reason}` : followUp.remarks,
      });

      onSuccess(`Follow-up ${followUp.followupId} rescheduled successfully!`);
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to reschedule follow-up');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-medium text-slate-800 transition';
  const labelCls = 'block text-[11px] font-bold text-slate-600 mb-1';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-scaleIn">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center font-bold">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900">Reschedule Follow-up</h3>
            <p className="text-xs text-slate-500 font-mono">{followUp.followupId}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className={labelCls}>New Scheduled Date & Time *</label>
            <input
              type="datetime-local"
              required
              value={rescheduledTo}
              onChange={(e) => setRescheduledTo(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>Reason for Rescheduling</label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Client requested postponement to next Tuesday..."
              className={inputCls}
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs transition"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Clock className="w-3.5 h-3.5" />}
              <span>Save Schedule</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── 5. Delete Follow-Up Confirmation Dialog ─────────────────────────────────
export const DeleteFollowUpDialog: React.FC<{
  followUp: FollowUp;
  onClose: () => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}> = ({ followUp, onClose, onSuccess, onError }) => {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/followups/${followUp.id}`);
      onSuccess(`Follow-up ${followUp.followupId} deleted successfully`);
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to delete follow-up');
      setDeleting(false);
    }
  };

  const targetName = followUp.lead?.companyName || followUp.client?.companyName || 'Prospect';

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
            <h3 className="text-base font-extrabold text-slate-900">Delete Follow-up Action</h3>
            <p className="text-xs text-slate-500 font-mono">{followUp.followupId}</p>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 mb-4 text-xs space-y-1">
          <p className="font-bold text-slate-900">{targetName}</p>
          <p className="text-slate-500">Channel: {followUp.type} • Date: {new Date(followUp.scheduledAt).toLocaleString('en-IN')}</p>
        </div>

        <p className="text-xs text-rose-600 font-medium mb-6">
          Are you sure you want to delete this follow-up record? This action cannot be undone.
        </p>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="inline-flex items-center gap-2 px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition"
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

// ─── 6. WhatsApp Click-to-Chat & Predefined Templates Modal ───────────────────
export const WhatsAppChatModal: React.FC<{
  followUp: FollowUp;
  onClose: () => void;
  onLogged?: () => void;
}> = ({ followUp, onClose, onLogged }) => {
  const company = followUp.lead?.companyName || followUp.client?.companyName || 'Valued Client';
  const contact = followUp.lead?.contactPerson || followUp.client?.contactPerson || 'Customer';
  const rawPhone = followUp.lead?.phone || followUp.client?.phone || '';
  const cleanPhone = rawPhone.replace(/[^0-9]/g, '');

  const templates = [
    {
      id: 'INTRO',
      name: 'Introductory Inquiry Follow-up',
      text: `Hello ${contact}, this is from CodesSeven Technologies. Following up on your inquiry for ${company} regarding our software and cloud solutions. When would be a convenient time for a quick 5-minute call today?`,
    },
    {
      id: 'PROPOSAL',
      name: 'Proposal & Quotation Follow-up',
      text: `Dear ${contact}, greetings from CodesSeven Technologies! We are following up regarding the technical proposal and quotation prepared for ${company}. Did you get a chance to review the terms? Please let us know if you have any questions or require custom adjustments.`,
    },
    {
      id: 'DEMO',
      name: 'Meeting & Demo Confirmation',
      text: `Hi ${contact}, confirming our scheduled interactive walkthrough and demo for ${company}. Looking forward to connecting with your team!`,
    },
    {
      id: 'POST_CALL',
      name: 'Post-Call Summary & Next Steps',
      text: `Thank you for your valuable time on the call today, ${contact}! As discussed, we are compiling the final scope and commercial schedule for ${company} and will share it shortly.`,
    },
    {
      id: 'PAYMENT',
      name: 'Payment & Invoice Reminder',
      text: `Dear ${contact}, gentle reminder from CodesSeven Technologies regarding the outstanding milestone invoice for ${company}. Kindly let us know once the transfer is initiated so we can update our accounts.`,
    },
  ];

  const [selectedTemplate, setSelectedTemplate] = useState(templates[0].id);
  const [messageText, setMessageText] = useState(templates[0].text);
  const [copied, setCopied] = useState(false);

  const handleSelectTemplate = (tmplId: string) => {
    setSelectedTemplate(tmplId);
    const found = templates.find((t) => t.id === tmplId);
    if (found) setMessageText(found.text);
  };

  const handleSendWhatsApp = () => {
    if (!cleanPhone) {
      alert('No valid phone number found for this contact.');
      return;
    }
    const fullPhone = cleanPhone.startsWith('91') || cleanPhone.length > 10 ? cleanPhone : `91${cleanPhone}`;
    const url = `https://wa.me/${fullPhone}?text=${encodeURIComponent(messageText)}`;
    window.open(url, '_blank');

    // Optionally log this activity to CRM
    api
      .post('/activities', {
        leadId: followUp.leadId || undefined,
        clientId: followUp.clientId || undefined,
        type: 'WHATSAPP',
        summary: `WhatsApp message initiated (${selectedTemplate}) to ${contact}`,
        details: messageText,
      })
      .catch(() => {})
      .finally(() => {
        if (onLogged) onLogged();
      });
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(messageText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white rounded-3xl max-w-lg w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-scaleIn">
        {/* Header */}
        <div className="p-5 sm:p-6 bg-emerald-800 text-white flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white">
              <MessageSquare className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h3 className="text-base font-black text-white">WhatsApp Click-to-Chat</h3>
              <p className="text-xs text-emerald-200">
                {company} • {cleanPhone || 'No Phone'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-emerald-200 hover:text-white rounded-xl transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
              Choose Predefined Message Template
            </label>
            <div className="space-y-1.5">
              {templates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectTemplate(t.id)}
                  className={`w-full p-2.5 rounded-xl border text-left text-xs font-bold transition flex items-center justify-between ${
                    selectedTemplate === t.id
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-300 ring-1 ring-emerald-300'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>{t.name}</span>
                  {selectedTemplate === t.id && <Check className="w-4 h-4 text-emerald-600" />}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-bold text-slate-600">
                Message Preview (Editable Before Send)
              </label>
              <button
                type="button"
                onClick={handleCopy}
                className="text-[11px] font-semibold text-brand-600 hover:underline flex items-center gap-1"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'Copied' : 'Copy Text'}</span>
              </button>
            </div>
            <textarea
              rows={5}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-medium text-slate-800 leading-relaxed"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 flex-shrink-0">
          <p className="text-[11px] text-slate-400">
            Opens official WhatsApp Web / App
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSendWhatsApp}
              className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send via WhatsApp</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
