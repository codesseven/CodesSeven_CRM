import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { FollowUp, Lead, Client } from '../types';
import {
  PhoneCall,
  MessageSquare,
  Mail,
  Users,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  Calendar,
  X,
  Filter
} from 'lucide-react';

export const FollowUpsPage: React.FC = () => {
  const [followups, setFollowups] = useState<FollowUp[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterView, setFilterView] = useState<'ALL' | 'OVERDUE' | 'TODAY'>('ALL');

  // New Follow-up Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [formData, setFormData] = useState({
    leadId: '',
    type: 'CALL',
    scheduledAt: '',
    remarks: '',
  });

  // Complete Follow-up Modal
  const [completingItem, setCompletingItem] = useState<FollowUp | null>(null);
  const [outcome, setOutcome] = useState('');
  const [nextDate, setNextDate] = useState('');

  const fetchFollowUps = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterType) params.append('type', filterType);
      if (filterStatus) params.append('status', filterStatus);
      if (filterView === 'OVERDUE') params.append('overdue', 'true');
      if (filterView === 'TODAY') params.append('upcoming', 'true');

      const res = await api.get(`/followups?${params.toString()}`);
      setFollowups(res.data.data);
    } catch (err) {
      console.error('Failed to load follow-ups:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFollowUps();
  }, [filterType, filterStatus, filterView]);

  useEffect(() => {
    api.get('/leads?limit=50')
      .then((res) => setLeads(res.data.data))
      .catch(() => {});
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/followups', formData);
      setIsModalOpen(false);
      setFormData({ leadId: '', type: 'CALL', scheduledAt: '', remarks: '' });
      fetchFollowUps();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to schedule follow-up');
    }
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingItem) return;

    try {
      await api.put(`/followups/${completingItem.id}`, {
        status: 'COMPLETED',
        outcome,
        nextFollowUpDate: nextDate || null,
      });
      setCompletingItem(null);
      setOutcome('');
      setNextDate('');
      fetchFollowUps();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to complete follow-up');
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'CALL': return <PhoneCall className="w-3.5 h-3.5 text-blue-600" />;
      case 'WHATSAPP': return <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />;
      case 'EMAIL': return <Mail className="w-3.5 h-3.5 text-purple-600" />;
      case 'MEETING': return <Users className="w-3.5 h-3.5 text-amber-600" />;
      default: return <Clock className="w-3.5 h-3.5 text-slate-500" />;
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Follow-up Management & Reminders</span>
            <span className="text-xs bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full font-bold border border-brand-200">
              {followups.length} Records
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Track customer communications, phone calls, meetings and overdue action items
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
        >
          <Plus className="w-4 h-4" />
          <span>Schedule Follow-up</span>
        </button>
      </div>

      {/* Tabs & Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => setFilterView('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              filterView === 'ALL'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Scheduled
          </button>
          <button
            onClick={() => setFilterView('OVERDUE')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              filterView === 'OVERDUE'
                ? 'bg-rose-600 text-white'
                : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Overdue Alerts</span>
          </button>
          <button
            onClick={() => setFilterView('TODAY')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              filterView === 'TODAY'
                ? 'bg-brand-600 text-white'
                : 'bg-brand-50 text-brand-700 hover:bg-brand-100 border border-brand-200'
            }`}
          >
            Due Today
          </button>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="py-1.5 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="">All Types (Call, WhatsApp...)</option>
            <option value="CALL">Call</option>
            <option value="WHATSAPP">WhatsApp</option>
            <option value="EMAIL">Email</option>
            <option value="MEETING">Meeting</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="py-1.5 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>
      </div>

      {/* Follow-ups List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-extrabold">
              <tr>
                <th className="py-3 px-4">Action ID</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Target Company / Contact</th>
                <th className="py-3 px-4">Scheduled Date & Time</th>
                <th className="py-3 px-4">Remarks / Plan</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Outcome</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <div className="inline-block w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
                    <p className="mt-2 text-xs">Loading follow-ups...</p>
                  </td>
                </tr>
              ) : followups.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No follow-ups matching this filter.
                  </td>
                </tr>
              ) : (
                followups.map((f) => {
                  const isPast = new Date(f.scheduledAt) < new Date();
                  const isOverdue = f.status === 'PENDING' && isPast;

                  return (
                    <tr key={f.id} className={`hover:bg-slate-50/80 transition ${isOverdue ? 'bg-rose-50/30' : ''}`}>
                      <td className="py-3.5 px-4 font-mono font-bold text-brand-700">
                        {f.followupId}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 border border-slate-200">
                          {getTypeIcon(f.type)}
                          <span>{f.type}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900">
                          {f.lead?.companyName || f.client?.companyName || 'Lead Record'}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {f.lead?.phone || f.client?.phone}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className={`font-semibold ${isOverdue ? 'text-rose-600 font-bold' : 'text-slate-700'}`}>
                          {new Date(f.scheduledAt).toLocaleDateString()}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {new Date(f.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 text-slate-600 max-w-xs truncate">
                        {f.remarks || '—'}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          f.status === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : isOverdue
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {isOverdue ? 'OVERDUE' : f.status}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-slate-700 text-[11px] max-w-xs truncate">
                        {f.outcome || (f.status === 'COMPLETED' ? 'Done' : 'Pending')}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {f.status === 'PENDING' && (
                          <button
                            onClick={() => {
                              setCompletingItem(f);
                              setOutcome('');
                              setNextDate('');
                            }}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold shadow-sm transition inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Complete</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Schedule Follow-up Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-extrabold text-slate-900">Schedule Business Follow-up</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Lead / Prospect *</label>
                <select
                  required
                  value={formData.leadId}
                  onChange={(e) => setFormData({ ...formData, leadId: e.target.value })}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                >
                  <option value="">Select a prospect...</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.companyName} ({l.leadId})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Follow-up Communication Channel</label>
                <select
                  value={formData.type}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                >
                  <option value="CALL">Phone Call</option>
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="EMAIL">Email</option>
                  <option value="MEETING">Meeting / Demo</option>
                  <option value="SITE_VISIT">Client Site Visit</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Scheduled Date & Time *</label>
                <input
                  type="datetime-local"
                  required
                  value={formData.scheduledAt}
                  onChange={(e) => setFormData({ ...formData, scheduledAt: e.target.value })}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks & Talking Points</label>
                <textarea
                  rows={3}
                  value={formData.remarks}
                  onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                  placeholder="Demo walkthrough, pricing discussion, contract terms..."
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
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
                  Confirm Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Complete Follow-up Modal */}
      {completingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-extrabold text-slate-900 mb-1">Complete Follow-up</h3>
            <p className="text-xs text-slate-500 mb-4">
              Recording outcome for <strong>{completingItem.lead?.companyName || completingItem.client?.companyName}</strong>.
            </p>

            <form onSubmit={handleComplete} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Discussion Outcome *</label>
                <textarea
                  rows={3}
                  required
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value)}
                  placeholder="e.g. Client agreed to quotation, requested proposal PDF via WhatsApp."
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                ></textarea>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Next Follow-up Date (Optional)</label>
                <input
                  type="datetime-local"
                  value={nextDate}
                  onChange={(e) => setNextDate(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={() => setCompletingItem(null)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Mark Completed
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
