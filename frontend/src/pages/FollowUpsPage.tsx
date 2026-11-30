import React, { useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { FollowUp, Lead, Client } from '../types';
import { downloadEntityExport } from '../utils/exportUtils';
import { FollowUpCalendar } from '../components/followups/FollowUpCalendar';
import {
  ViewFollowUpModal,
  CreateEditFollowUpModal,
  CompleteFollowUpModal,
  RescheduleFollowUpModal,
  DeleteFollowUpDialog,
  WhatsAppChatModal,
  StaffUser
} from '../components/followups/FollowUpModals';
import { Toast } from '../components/leads/LeadModals';
import {
  Search,
  Filter,
  Plus,
  Download,
  PhoneCall,
  MessageSquare,
  Mail,
  Users,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Calendar as CalendarIcon,
  LayoutList,
  X,
  ExternalLink,
  Eye,
  Pencil,
  Trash2,
  RotateCcw,
  RefreshCw,
  Bell,
  User,
  ShieldCheck
} from 'lucide-react';

export const FollowUpsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const canDelete = hasRole('SUPER_ADMIN', 'ADMIN', 'SALES_MANAGER');

  // Main Data States
  const [followups, setFollowups] = useState<FollowUp[]>([]);
  const [reminders, setReminders] = useState<{
    todayCount: number;
    overdueCount: number;
    dueSoonCount: number;
    todayPending: any[];
    overdue: any[];
    dueSoon: any[];
  } | null>(null);

  const [loading, setLoading] = useState(true);

  // References
  const [leads, setLeads] = useState<Lead[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [staff, setStaff] = useState<StaffUser[]>([]);

  // View Mode: Table vs Calendar
  const [viewMode, setViewMode] = useState<'TABLE' | 'CALENDAR'>('TABLE');

  // Advanced Filters State
  const [search, setSearch] = useState('');
  const [filterTimeframe, setFilterTimeframe] = useState('all'); // all, today, tomorrow, this_week, this_month, overdue
  const [filterType, setFilterType] = useState('ALL');
  const [filterPriority, setFilterPriority] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterEmployeeId, setFilterEmployeeId] = useState('');

  // Modals State
  const [viewItem, setViewItem] = useState<FollowUp | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [scheduleForDate, setScheduleForDate] = useState<string | undefined>(undefined);
  const [editingItem, setEditingItem] = useState<FollowUp | null>(null);
  const [completingItem, setCompletingItem] = useState<FollowUp | null>(null);
  const [reschedulingItem, setReschedulingItem] = useState<FollowUp | null>(null);
  const [deletingItem, setDeletingItem] = useState<FollowUp | null>(null);
  const [whatsAppItem, setWhatsAppItem] = useState<FollowUp | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Fetch Follow-ups list with current filters
  const fetchFollowUps = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (filterTimeframe && filterTimeframe !== 'all') params.append('timeframe', filterTimeframe);
      if (filterType && filterType !== 'ALL') params.append('type', filterType);
      if (filterPriority && filterPriority !== 'ALL') params.append('priority', filterPriority);
      if (filterStatus && filterStatus !== 'ALL') params.append('status', filterStatus);
      if (filterEmployeeId) params.append('assignedToId', filterEmployeeId);

      const res = await api.get(`/followups?${params.toString()}`);
      setFollowups(res.data.data || []);
    } catch (err) {
      console.error('Failed to load follow-ups:', err);
    } finally {
      setLoading(false);
    }
  }, [search, filterTimeframe, filterType, filterPriority, filterStatus, filterEmployeeId]);

  // Fetch Reminders
  const fetchReminders = useCallback(async () => {
    try {
      const remindersRes = await api.get('/followups/reminders');
      setReminders(remindersRes.data.data);
    } catch (err) {
      console.error('Failed to load follow-up reminders:', err);
    }
  }, []);

  // Initial reference lookups (leads, clients, staff)
  useEffect(() => {
    api.get('/leads?limit=100').then((r) => setLeads(r.data.data || [])).catch(() => {});
    api.get('/clients?limit=100').then((r) => setClients(r.data.data || [])).catch(() => {});
    api.get('/followups/staff').then((r) => setStaff(r.data.data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    fetchFollowUps();
  }, [fetchFollowUps]);

  useEffect(() => {
    fetchReminders();
  }, [fetchReminders]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchFollowUps();
  };

  const handleResetFilters = () => {
    setSearch('');
    setFilterTimeframe('all');
    setFilterType('ALL');
    setFilterPriority('ALL');
    setFilterStatus('ALL');
    setFilterEmployeeId('');
  };

  // Export Follow-ups (Excel / CSV)
  const handleExport = async (format: 'xlsx' | 'csv') => {
    setIsExporting(true);
    try {
      const extraParams: Record<string, any> = {
        timeframe: filterTimeframe !== 'all' ? filterTimeframe : undefined,
        type: filterType !== 'ALL' ? filterType : undefined,
        priority: filterPriority !== 'ALL' ? filterPriority : undefined,
        status: filterStatus !== 'ALL' ? filterStatus : undefined,
        assignedToId: filterEmployeeId || undefined,
      };

      await downloadEntityExport(
        '/followups/export',
        `CodesSeven_FollowUps_${Date.now()}.${format}`,
        format,
        extraParams
      );
      setToast({ message: `Exported follow-ups successfully (${format.toUpperCase()})`, type: 'success' });
    } catch (err) {
      setToast({ message: 'Failed to export follow-up records', type: 'error' });
    } finally {
      setIsExporting(false);
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'CALL':
        return <PhoneCall className="w-3.5 h-3.5 text-blue-600" />;
      case 'WHATSAPP':
        return <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />;
      case 'EMAIL':
        return <Mail className="w-3.5 h-3.5 text-purple-600" />;
      case 'MEETING':
        return <Users className="w-3.5 h-3.5 text-amber-600" />;
      default:
        return <Clock className="w-3.5 h-3.5 text-slate-500" />;
    }
  };

  return (
    <div className="space-y-4">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Follow-up Management & Reminders</span>
            <span className="text-xs bg-brand-50 text-brand-700 px-2.5 py-0.5 rounded-full font-bold border border-brand-200">
              {followups.length} Filtered
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Omnichannel outreach automation, smart reminders, call logs & calendar scheduling
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Table vs Calendar Toggle */}
          <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1 text-xs font-bold border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('TABLE')}
              className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 ${
                viewMode === 'TABLE' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('CALENDAR')}
              className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 ${
                viewMode === 'CALENDAR' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>Calendar</span>
            </button>
          </div>

          {/* Export to Excel */}
          <button
            type="button"
            onClick={() => handleExport('xlsx')}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition disabled:opacity-50 border border-slate-200"
            title="Download Follow-up report as Excel spreadsheet"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={() => handleExport('csv')}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition disabled:opacity-50 border border-slate-200"
            title="Download Follow-up data as CSV"
          >
            <span>CSV</span>
          </button>

          {/* Schedule Follow-up Button */}
          <button
            type="button"
            onClick={() => {
              setScheduleForDate(undefined);
              setEditingItem(null);
              setCreateModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>Schedule Follow-up</span>
          </button>
        </div>
      </div>

      {/* ── Smart Reminders & Overdue Alerts Banner ── */}
      {reminders && (reminders.overdueCount > 0 || reminders.todayCount > 0) && (
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-4 rounded-2xl text-white shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-3 border border-slate-800 animate-fadeIn">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-500/20 text-brand-300 flex items-center justify-center flex-shrink-0 border border-brand-400/30">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-brand-300">
                  Smart Reminders Queue
                </span>
                {reminders.overdueCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                    {reminders.overdueCount} Overdue
                  </span>
                )}
                {reminders.todayCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                    {reminders.todayCount} Due Today
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {reminders.overdueCount > 0
                  ? 'Urgent client inquiries past scheduled date require immediate review.'
                  : 'Action items scheduled for today are queued for team outreach.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end md:self-auto">
            {reminders.overdueCount > 0 && (
              <button
                type="button"
                onClick={() => setFilterTimeframe('overdue')}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition"
              >
                View Overdue ({reminders.overdueCount})
              </button>
            )}
            {reminders.todayCount > 0 && (
              <button
                type="button"
                onClick={() => setFilterTimeframe('today')}
                className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold rounded-xl transition"
              >
                View Today ({reminders.todayCount})
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── Advanced Filter Toolbar ── */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        {/* Top search & timeframe pills */}
        <div className="flex flex-col md:flex-row items-center gap-3">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, contact person, phone, follow-up ID (CS-FUP-...)..."
              className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-medium"
            />
          </form>

          {/* Timeframe Quick Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto scrollbar-none pb-1 md:pb-0 text-xs font-bold">
            {[
              { id: 'all', label: 'All' },
              { id: 'today', label: 'Today' },
              { id: 'tomorrow', label: 'Tomorrow' },
              { id: 'this_week', label: 'This Week' },
              { id: 'this_month', label: 'This Month' },
              { id: 'overdue', label: 'Overdue', badge: reminders?.overdueCount },
            ].map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => setFilterTimeframe(tf.id)}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition flex items-center gap-1 border ${
                  filterTimeframe === tf.id
                    ? tf.id === 'overdue'
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : tf.id === 'overdue' && (tf.badge || 0) > 0
                    ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{tf.label}</span>
                {tf.badge !== undefined && tf.badge > 0 && (
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                    filterTimeframe === tf.id ? 'bg-white/20 text-white' : 'bg-rose-200 text-rose-900'
                  }`}>
                    {tf.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Secondary Filter Dropdowns */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 text-xs">
          {/* Channel Type */}
          <div>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="w-full py-1.5 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-500 font-medium text-slate-700"
            >
              <option value="ALL">All Channels (Call, WhatsApp...)</option>
              <option value="CALL">Phone Call</option>
              <option value="WHATSAPP">WhatsApp</option>
              <option value="EMAIL">Email</option>
              <option value="MEETING">Meeting</option>
              <option value="SITE_VISIT">Site Visit</option>
              <option value="DEMO">Demo</option>
            </select>
          </div>

          {/* Priority */}
          <div>
            <select
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value)}
              className="w-full py-1.5 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-500 font-medium text-slate-700"
            >
              <option value="ALL">All Priorities</option>
              <option value="HIGH">High Priority</option>
              <option value="MEDIUM">Medium Priority</option>
              <option value="LOW">Low Priority</option>
            </select>
          </div>

          {/* Status */}
          <div>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full py-1.5 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-500 font-medium text-slate-700"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="COMPLETED">Completed</option>
              <option value="RESCHEDULED">Rescheduled</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>

          {/* Officer Assignment */}
          <div className="flex items-center gap-1">
            <select
              value={filterEmployeeId}
              onChange={(e) => setFilterEmployeeId(e.target.value)}
              className="w-full py-1.5 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-500 font-medium text-slate-700 truncate"
            >
              <option value="">All Assigned Staff</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.employeeId})
                </option>
              ))}
            </select>

            {(search || filterTimeframe !== 'all' || filterType !== 'ALL' || filterPriority !== 'ALL' || filterStatus !== 'ALL' || filterEmployeeId) && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-slate-100 rounded-xl transition flex-shrink-0"
                title="Reset all filters"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Main View (Table or Calendar) ── */}
      {viewMode === 'CALENDAR' ? (
        <FollowUpCalendar
          followups={followups}
          onSelectFollowUp={(f) => setViewItem(f)}
          onScheduleForDate={(dateStr) => {
            setScheduleForDate(dateStr);
            setEditingItem(null);
            setCreateModalOpen(true);
          }}
          onReschedule={(f, newDate) => {
            api
              .put(`/followups/${f.id}`, { rescheduledTo: newDate })
              .then(() => {
                setToast({ message: `Rescheduled ${f.followupId} successfully`, type: 'success' });
                fetchFollowUps();
                fetchReminders();
              })
              .catch((err) => {
                setToast({ message: err?.response?.data?.message || 'Failed to reschedule', type: 'error' });
              });
          }}
        />
      ) : (
        /* TABLE VIEW (with table-fixed layout so it NEVER cuts off on the sides!) */
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs table-fixed">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-extrabold">
                <tr>
                  <th className="py-2.5 px-2.5 w-[14%] min-w-[115px]">Action ID</th>
                  <th className="py-2.5 px-2 w-[11%] min-w-[90px]">Channel</th>
                  <th className="py-2.5 px-2.5 w-[20%] min-w-[150px]">Prospect / Client</th>
                  <th className="py-2.5 px-2 w-[8%] min-w-[65px] text-center">Priority</th>
                  <th className="py-2.5 px-2 w-[14%] min-w-[110px]">Scheduled Time</th>
                  <th className="py-2.5 px-2 w-[11%] min-w-[90px]">Assigned Officer</th>
                  <th className="py-2.5 px-2 w-[8%] min-w-[70px] text-center">Status</th>
                  <th className="py-2.5 px-2.5 w-[14%] min-w-[115px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      <div className="inline-block w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
                      <p className="mt-2 text-xs">Loading follow-up records...</p>
                    </td>
                  </tr>
                ) : followups.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No follow-ups found matching your current filter criteria.
                    </td>
                  </tr>
                ) : (
                  followups.map((f) => {
                    const sched = new Date(f.scheduledAt);
                    const isPast = sched < new Date();
                    const isOverdue = f.status === 'PENDING' && isPast;
                    const isDone = f.status === 'COMPLETED';
                    const priority = (f as any).priority || 'MEDIUM';
                    const targetName = f.lead?.companyName || f.client?.companyName || 'Prospect Account';
                    const contact = f.lead?.contactPerson || f.client?.contactPerson || '—';
                    const phone = f.lead?.phone || f.client?.phone || '';

                    return (
                      <tr
                        key={f.id}
                        className={`hover:bg-slate-50/80 transition group ${
                          isOverdue ? 'bg-rose-50/20' : ''
                        }`}
                      >
                        {/* Action ID (Click to View) */}
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setViewItem(f)}
                            className="font-mono font-bold text-xs text-brand-700 hover:text-brand-900 hover:underline inline-flex items-center gap-1 cursor-pointer text-left transition group/id"
                            title={`Click to view full details of ${f.followupId}`}
                          >
                            <span className="truncate">{f.followupId}</span>
                            <ExternalLink className="w-3 h-3 text-brand-500 opacity-60 group-hover/id:opacity-100 group-hover/id:translate-x-0.5 transition-all flex-shrink-0" />
                          </button>
                        </td>

                        {/* Channel Type */}
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            {getTypeIcon(f.type)}
                            <span>{f.type}</span>
                          </span>
                        </td>

                        {/* Prospect / Company */}
                        <td className="py-2.5 px-2.5">
                          <p className="font-bold text-slate-900 text-xs truncate" title={targetName}>
                            {targetName}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5 text-slate-500 text-[10px] truncate">
                            <span className="truncate">{contact}</span>
                            {phone && (
                              <>
                                <span>•</span>
                                <span className="font-mono flex-shrink-0">{phone}</span>
                              </>
                            )}
                          </div>
                        </td>

                        {/* Priority Badge */}
                        <td className="py-2.5 px-2 whitespace-nowrap text-center">
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold inline-block ${
                              priority === 'HIGH'
                                ? 'bg-rose-100 text-rose-700 border border-rose-200'
                                : priority === 'LOW'
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-amber-100 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {priority}
                          </span>
                        </td>

                        {/* Scheduled Date & Time */}
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <p className={`text-xs ${isOverdue ? 'font-bold text-rose-600' : 'font-semibold text-slate-800'}`}>
                            {sched.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono mt-0.2">
                            {sched.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </td>

                        {/* Assigned Officer */}
                        <td className="py-2.5 px-2 truncate" title={f.assignedTo?.name || 'Unassigned'}>
                          <p className="font-medium text-slate-800 text-xs truncate">
                            {f.assignedTo?.name || 'Unassigned'}
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            {f.assignedTo?.employeeId || 'STAFF'}
                          </p>
                        </td>

                        {/* Status Badge */}
                        <td className="py-2.5 px-2 whitespace-nowrap text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold inline-block ${
                              isDone
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : isOverdue
                                ? 'bg-rose-100 text-rose-800 border border-rose-200 animate-pulse'
                                : f.status === 'RESCHEDULED'
                                ? 'bg-purple-100 text-purple-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {isOverdue ? 'OVERDUE' : f.status}
                          </span>
                        </td>

                        {/* Actions (View, WhatsApp, Edit, Reschedule, Complete, Delete) */}
                        <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            {/* View */}
                            <button
                              type="button"
                              onClick={() => setViewItem(f)}
                              title="View details & interaction history"
                              className="p-1 text-slate-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg transition"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            {/* WhatsApp template */}
                            {phone && (
                              <button
                                type="button"
                                onClick={() => setWhatsAppItem(f)}
                                title="Open WhatsApp message templates"
                                className="p-1 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Edit */}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingItem(f);
                                setCreateModalOpen(true);
                              }}
                              title="Edit follow-up schedule"
                              className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>

                            {/* Reschedule */}
                            {f.status === 'PENDING' && (
                              <button
                                type="button"
                                onClick={() => setReschedulingItem(f)}
                                title="Reschedule to another date"
                                className="p-1 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition"
                              >
                                <Clock className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Complete */}
                            {f.status === 'PENDING' && (
                              <button
                                type="button"
                                onClick={() => setCompletingItem(f)}
                                className="p-1 px-1.5 text-emerald-600 hover:bg-emerald-50 rounded-md text-[10px] font-bold flex items-center gap-0.5 border border-emerald-200 transition"
                                title="Record outcome & mark completed"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Done</span>
                              </button>
                            )}

                            {/* Delete */}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setDeletingItem(f)}
                                title="Delete follow-up record"
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Modals Mounting ── */}

      {/* 1. View Details & Interaction History Timeline */}
      {viewItem && (
        <ViewFollowUpModal
          followUp={viewItem}
          onClose={() => setViewItem(null)}
          onEdit={(target) => {
            setEditingItem(target);
            setCreateModalOpen(true);
          }}
          onComplete={(target) => setCompletingItem(target)}
          onReschedule={(target) => setReschedulingItem(target)}
          onWhatsApp={(target) => setWhatsAppItem(target)}
        />
      )}

      {/* 2. Create / Edit Follow-up Modal */}
      {createModalOpen && (
        <CreateEditFollowUpModal
          followUp={editingItem}
          initialDate={scheduleForDate}
          leads={leads}
          clients={clients}
          staff={staff}
          onClose={() => {
            setCreateModalOpen(false);
            setEditingItem(null);
          }}
          onSuccess={(msg) => {
            setToast({ message: msg, type: 'success' });
            fetchFollowUps();
            fetchReminders();
          }}
          onError={(msg) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {/* 3. Complete Follow-up Modal */}
      {completingItem && (
        <CompleteFollowUpModal
          followUp={completingItem}
          onClose={() => setCompletingItem(null)}
          onSuccess={(msg) => {
            setToast({ message: msg, type: 'success' });
            fetchFollowUps();
            fetchReminders();
          }}
          onError={(msg) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {/* 4. Reschedule Follow-up Modal */}
      {reschedulingItem && (
        <RescheduleFollowUpModal
          followUp={reschedulingItem}
          onClose={() => setReschedulingItem(null)}
          onSuccess={(msg) => {
            setToast({ message: msg, type: 'success' });
            fetchFollowUps();
            fetchReminders();
          }}
          onError={(msg) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {/* 5. Delete Follow-up Confirmation Dialog */}
      {deletingItem && (
        <DeleteFollowUpDialog
          followUp={deletingItem}
          onClose={() => setDeletingItem(null)}
          onSuccess={(msg) => {
            setToast({ message: msg, type: 'success' });
            fetchFollowUps();
            fetchReminders();
          }}
          onError={(msg) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {/* 6. WhatsApp Chat & Template Modal */}
      {whatsAppItem && (
        <WhatsAppChatModal
          followUp={whatsAppItem}
          onClose={() => setWhatsAppItem(null)}
          onLogged={() => {
            setToast({ message: 'WhatsApp activity logged to CRM timeline', type: 'success' });
            fetchReminders();
          }}
        />
      )}

      {/* Notification Toast */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
};
