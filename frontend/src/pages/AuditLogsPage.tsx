import React, { useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { AuditLog, Role } from '../types';
import {
  ShieldAlert,
  RefreshCw,
  Clock,
  Search,
  Filter,
  X,
  Download,
  FileSpreadsheet,
  FileText,
  AlertTriangle,
  Lock,
  Monitor,
  User as UserIcon,
  Calendar,
  ChevronLeft,
  ChevronRight,
  KeyRound,
} from 'lucide-react';
import { Toast } from '../components/leads/LeadModals';

interface StaffFilterOption {
  id: string;
  employeeId?: string | null;
  name: string;
  role: Role;
}

interface RepeatedFailAlert {
  target: string;
  ipAddress: string;
  attempts: number;
  lastAttemptAt: string;
  severity: 'WARNING' | 'CRITICAL';
  message: string;
}

interface SecuritySummary {
  failedLoginCount24h: number;
  passwordAndPermissionChanges24h: number;
  repeatedFailedAlerts: RepeatedFailAlert[];
  recentSecurityEvents: AuditLog[];
  retentionPolicy: {
    immutable: boolean;
    retentionDays: number;
    note: string;
  };
}

interface EmployeeTimelineData {
  employee: {
    id: string;
    employeeId?: string | null;
    name: string;
    email: string;
    role: Role;
    isActive: boolean;
    employeeProfile?: { designation?: string; department?: string } | null;
  };
  summary: {
    totalEvents: number;
    logins: number;
    failedLogins: number;
    changes: number;
    approvals: number;
    deletions: number;
  };
  groupedByDate: Array<{ date: string; events: AuditLog[] }>;
}

const formatReadableJson = (raw?: string | null): string => {
  if (!raw) return '—';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
};

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [employees, setEmployees] = useState<StaffFilterOption[]>([]);
  const [securitySummary, setSecuritySummary] = useState<SecuritySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Advanced Filters
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [moduleFilter, setModuleFilter] = useState('ALL');

  // Inspect, Timeline, Security Events & Exports
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [showSecurityDrawer, setShowSecurityDrawer] = useState(false);
  const [timelineData, setTimelineData] = useState<EmployeeTimelineData | null>(null);
  const [loadingTimeline, setLoadingTimeline] = useState(false);
  const [exporting, setExporting] = useState<'excel' | 'csv' | 'pdf' | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const buildFilterParams = useCallback(
    (includePaging = true) => {
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      if (fromDate) params.append('fromDate', fromDate);
      if (toDate) params.append('toDate', toDate);
      if (employeeFilter !== 'ALL') params.append('userId', employeeFilter);
      if (roleFilter !== 'ALL') params.append('role', roleFilter);
      if (actionFilter !== 'ALL') params.append('action', actionFilter);
      if (moduleFilter !== 'ALL') params.append('module', moduleFilter);
      if (includePaging) {
        params.append('page', String(page));
        params.append('limit', '50');
      }
      return params;
    },
    [search, fromDate, toDate, employeeFilter, roleFilter, actionFilter, moduleFilter, page]
  );

  const fetchAuditLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = buildFilterParams(true);
      const res = await api.get(`/audit-logs?${params.toString()}`);
      setLogs(res.data.data || []);
      setTotalCount(res.data.pagination?.total ?? (res.data.data?.length || 0));
      setTotalPages(Math.max(1, res.data.pagination?.totalPages ?? 1));
      if (Array.isArray(res.data.employees)) setEmployees(res.data.employees);
      if (res.data.securitySummary) setSecuritySummary(res.data.securitySummary);
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.message || 'Failed to load audit logs',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [buildFilterParams]);

  useEffect(() => {
    fetchAuditLogs();
  }, [fetchAuditLogs]);

  const handleClearFilters = () => {
    setSearch('');
    setFromDate('');
    setToDate('');
    setEmployeeFilter('ALL');
    setRoleFilter('ALL');
    setActionFilter('ALL');
    setModuleFilter('ALL');
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(search.trim()) ||
    Boolean(fromDate) ||
    Boolean(toDate) ||
    employeeFilter !== 'ALL' ||
    roleFilter !== 'ALL' ||
    actionFilter !== 'ALL' ||
    moduleFilter !== 'ALL';

  const openEmployeeTimeline = async (empIdOrCode: string) => {
    setLoadingTimeline(true);
    try {
      const res = await api.get(`/audit-logs/employee/${empIdOrCode}`);
      setTimelineData(res.data.data);
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.message || 'Failed to load employee timeline',
        type: 'error',
      });
    } finally {
      setLoadingTimeline(false);
    }
  };

  const handleExport = async (format: 'excel' | 'csv' | 'pdf') => {
    setExporting(format);
    try {
      const params = buildFilterParams(false);
      params.append('format', format);
      const response = await api.get(`/audit-logs/export?${params.toString()}`, {
        responseType: 'blob',
      });

      const mimeMap = {
        excel: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        csv: 'text/csv; charset=utf-8',
        pdf: 'application/pdf',
      };
      const extMap = { excel: 'xlsx', csv: 'csv', pdf: 'pdf' };
      const stamp = new Date().toISOString().slice(0, 10);

      const blob = new Blob([response.data], { type: mimeMap[format] });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `CodesSeven-Audit-Logs-${stamp}.${extMap[format]}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1500);

      setToast({ message: `Audit logs exported (${format.toUpperCase()})`, type: 'success' });
      fetchAuditLogs();
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.message || `Failed to export ${format.toUpperCase()} report`,
        type: 'error',
      });
    } finally {
      setExporting(null);
    }
  };

  const getActionBadgeClass = (action: string) => {
    if (action.includes('FAILED') || action.includes('BLOCKED') || action.includes('TAMPER')) {
      return 'bg-rose-100 text-rose-800 border border-rose-300';
    }
    if (action.includes('DELETE')) return 'bg-rose-50 text-rose-700 border border-rose-200';
    if (action.includes('CREATE') || action.includes('CONVERT')) return 'bg-emerald-100 text-emerald-800';
    if (action.includes('APPROVE')) return 'bg-purple-100 text-purple-800';
    if (action.includes('PASSWORD')) return 'bg-amber-100 text-amber-800 border border-amber-200';
    if (action.includes('EXPORT')) return 'bg-cyan-100 text-cyan-800';
    if (action.includes('LOGIN')) return 'bg-blue-100 text-blue-800';
    return 'bg-slate-100 text-slate-700';
  };

  const alerts = securitySummary?.repeatedFailedAlerts || [];

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2 flex-wrap">
            <span>Team Surveillance & Security Audit Trail</span>
            <span className="text-xs bg-brand-50 text-brand-700 px-2.5 py-0.5 rounded-full font-bold border border-brand-200">
              {totalCount} Recorded Events
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-bold border border-slate-200">
              <Lock className="w-3 h-3 text-emerald-600" />
              Immutable ({securitySummary?.retentionPolicy?.retentionDays ?? 365}d Retention)
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Complete, immutable audit trail of employee actions, logins, security alerts, approvals, payments, and system changes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExport('excel')}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold rounded-xl transition"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{exporting === 'excel' ? 'Exporting...' : 'Excel'}</span>
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting === 'csv' ? 'Exporting...' : 'CSV'}</span>
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl transition"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{exporting === 'pdf' ? 'Exporting...' : 'PDF'}</span>
          </button>
          <button
            type="button"
            onClick={fetchAuditLogs}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Live Logs</span>
          </button>
        </div>
      </div>

      {/* Security Monitoring Strip */}
      {securitySummary && (
        <div className="space-y-3">
          {alerts.length > 0 && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-xs font-extrabold text-rose-900 uppercase tracking-wider">
                    Suspicious Activity Alert: Repeated Failed Logins Detected
                  </h3>
                  <ul className="mt-1 space-y-0.5 text-xs text-rose-800">
                    {alerts.slice(0, 3).map((al, i) => (
                      <li key={i}>• {al.message}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActionFilter('LOGIN_FAILED');
                  setPage(1);
                }}
                className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 shrink-0"
              >
                Inspect Failed Logins
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Failed Logins (24h)</p>
                <p className="text-lg font-black text-rose-600">{securitySummary.failedLoginCount24h}</p>
              </div>
              <AlertTriangle className="w-5 h-5 text-rose-500" />
            </div>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Password & Security Events (24h)</p>
                <p className="text-lg font-black text-amber-600">{securitySummary.passwordAndPermissionChanges24h}</p>
              </div>
              <KeyRound className="w-5 h-5 text-amber-500" />
            </div>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Recent Security Feed</p>
                <p className="text-xs font-bold text-slate-800 mt-0.5">
                  {securitySummary.recentSecurityEvents.length} recent event(s) logged
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSecurityDrawer((v) => !v)}
                className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
              >
                {showSecurityDrawer ? 'Hide Feed' : 'View Feed'}
              </button>
            </div>
          </div>

          {showSecurityDrawer && (
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
              <h4 className="text-xs font-extrabold uppercase text-slate-700">
                Recent Security Events (Failed Logins, Password Changes & Tamper Guards)
              </h4>
              {securitySummary.recentSecurityEvents.length === 0 ? (
                <p className="text-xs text-slate-400">No security alerts in the last 24 hours.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {securitySummary.recentSecurityEvents.map((ev) => (
                    <div key={ev.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${getActionBadgeClass(ev.action)}`}>
                          {ev.action}
                        </span>
                        <span className="font-bold text-slate-900">{ev.user?.name || 'System Gateway'}</span>
                        <span className="font-mono text-[11px] text-slate-500">{ev.ipAddress}</span>
                        <span className="text-[11px] text-slate-500">{ev.deviceInfo?.summary}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-400">
                          {new Date(ev.createdAt).toLocaleString('en-IN')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedLog(ev)}
                          className="text-brand-600 font-bold hover:underline text-[11px]"
                        >
                          Inspect
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Advanced Filters Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
          <div className="relative md:col-span-4">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search employee, action, record ID, or IP..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              title="From Date"
              className="w-full py-2 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700"
            />
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5">
            <span className="text-[11px] text-slate-400">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              title="To Date"
              className="w-full py-2 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700"
            />
          </div>

          <div className="md:col-span-4 flex flex-wrap items-center justify-end gap-2">
            <select
              value={employeeFilter}
              onChange={(e) => {
                setEmployeeFilter(e.target.value);
                setPage(1);
              }}
              className="flex-1 min-w-[140px] py-2 px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Employees</option>
              <option value="SYSTEM">System Gateway</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} {emp.employeeId ? `(${emp.employeeId})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2.5">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Roles</option>
              <option value="SUPER_ADMIN">Super Admin</option>
              <option value="ADMIN">Admin</option>
              <option value="SALES_MANAGER">Sales Manager</option>
              <option value="EMPLOYEE">Employee</option>
              <option value="ACCOUNTS">Accounts</option>
              <option value="CLIENT">Client</option>
            </select>

            <select
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
              className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Actions</option>
              <option value="LOGIN">Logins (LOGIN)</option>
              <option value="LOGIN_FAILED">Failed Logins (LOGIN_FAILED)</option>
              <option value="CREATE">Creations (CREATE)</option>
              <option value="UPDATE">Updates (UPDATE)</option>
              <option value="DELETE">Deletions (DELETE)</option>
              <option value="EXPORT">Exports (EXPORT)</option>
              <option value="APPROVE">Approvals (APPROVE)</option>
              <option value="PASSWORD">Password & Security Events</option>
            </select>

            <select
              value={moduleFilter}
              onChange={(e) => {
                setModuleFilter(e.target.value);
                setPage(1);
              }}
              className="py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Modules</option>
              <option value="LEADS">Leads</option>
              <option value="CLIENTS">Clients</option>
              <option value="INVOICES">Invoices & Payments</option>
              <option value="QUOTATIONS">Quotations & Proposals</option>
              <option value="PROJECTS">Projects</option>
              <option value="TASKS">Tasks</option>
              <option value="EMPLOYEES">Employees</option>
              <option value="SETTINGS">Settings & Catalog</option>
              <option value="AUDIT">Audit Logs</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:text-rose-800"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear All Filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-extrabold">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Operator / Employee</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Target Module</th>
                <th className="py-3 px-4">IP & Device</th>
                <th className="py-3 px-4">Event Snapshot</th>
                <th className="py-3 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 font-sans">
                    Loading live audit trail...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 font-sans">
                    No surveillance logs found matching your criteria.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleDateString('en-IN')}{' '}
                      {new Date(log.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-4 font-sans font-bold text-slate-900 whitespace-nowrap">
                      {log.user ? (
                        <button
                          type="button"
                          onClick={() => openEmployeeTimeline(log.user!.employeeId || log.user!.id || log.userId!)}
                          className="text-left group cursor-pointer"
                          title="Click to open Employee Activity Timeline"
                        >
                          <span className="text-brand-700 group-hover:underline">{log.user.name}</span>
                          <span className="text-[10px] font-normal text-slate-400 block font-mono">
                            {log.user.employeeId || log.user.role} • {log.user.role}
                          </span>
                        </button>
                      ) : (
                        <span className="text-slate-400">System Gateway</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${getActionBadgeClass(log.action)}`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-bold text-slate-800 block">{log.entity}</span>
                      {log.entityId && (
                        <span className="text-[10px] text-slate-400">#{log.entityId.slice(0, 12)}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500 text-[10px] whitespace-nowrap">
                      <span className="block font-semibold text-slate-700">{log.ipAddress || '127.0.0.1'}</span>
                      <span className="font-sans text-[10px] text-slate-400">
                        {log.deviceInfo?.summary || 'Unknown'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-sans text-[11px] max-w-xs truncate">
                      {log.newValues ? (
                        <span title={log.newValues}>{log.newValues.slice(0, 60)}</span>
                      ) : log.oldValues ? (
                        <span title={log.oldValues}>{log.oldValues.slice(0, 60)}</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-sans">
                      <button
                        type="button"
                        onClick={() => setSelectedLog(log)}
                        className="p-1 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-brand-600 font-bold text-[11px] transition"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 bg-slate-50/50">
            <span>
              Page {page} of {totalPages} ({totalCount} events)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detailed Audit Event Inspector Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
              <div>
                <h3 className="text-sm font-black text-slate-900 tracking-tight">Audit Event Inspector</h3>
                <p className="text-[10px] font-mono text-slate-400">Event ID: {selectedLog.id}</p>
              </div>
              <button onClick={() => setSelectedLog(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200/70">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Employee Name & ID</span>
                  <span className="font-bold text-slate-900">
                    {selectedLog.user?.name || 'System Gateway'}{' '}
                    {selectedLog.user?.employeeId ? `(${selectedLog.user.employeeId})` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Role</span>
                  <span className="font-bold text-brand-700">{selectedLog.user?.role || 'SYSTEM'}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Action Performed</span>
                  <span className="font-mono font-bold text-slate-900">{selectedLog.action}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Target Module & Record ID</span>
                  <span className="font-mono font-bold text-slate-800">
                    {selectedLog.entity} {selectedLog.entityId ? `(#${selectedLog.entityId})` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Timestamp</span>
                  <span className="font-mono text-slate-700">{new Date(selectedLog.createdAt).toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">IP Address</span>
                  <span className="font-mono text-slate-700">{selectedLog.ipAddress || '127.0.0.1'}</span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                    <Monitor className="w-3 h-3" /> Browser & Device Information
                  </span>
                  <span className="font-semibold text-slate-800 block mt-0.5">
                    {selectedLog.deviceInfo?.summary || 'Unknown'}
                  </span>
                  {selectedLog.userAgent && (
                    <span className="text-[10px] font-mono text-slate-400 break-all block mt-0.5">
                      {selectedLog.userAgent}
                    </span>
                  )}
                </div>
              </div>

              {(selectedLog.oldValues || selectedLog.newValues) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {selectedLog.oldValues && (
                    <div>
                      <p className="text-[11px] font-bold text-amber-700 mb-1">Before Values (Previous State):</p>
                      <pre className="p-3 bg-slate-900 text-amber-300 rounded-xl text-[10px] font-mono overflow-x-auto max-h-52 border border-slate-800">
                        {formatReadableJson(selectedLog.oldValues)}
                      </pre>
                    </div>
                  )}
                  {selectedLog.newValues && (
                    <div className={!selectedLog.oldValues ? 'md:col-span-2' : ''}>
                      <p className="text-[11px] font-bold text-emerald-700 mb-1">
                        {selectedLog.oldValues ? 'After Values (Updated State):' : 'Event Snapshot (JSON):'}
                      </p>
                      <pre className="p-3 bg-slate-900 text-accent-cyan rounded-xl text-[10px] font-mono overflow-x-auto max-h-52 border border-slate-800">
                        {formatReadableJson(selectedLog.newValues)}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              onClick={() => setSelectedLog(null)}
              className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition shrink-0"
            >
              Close Inspector
            </button>
          </div>
        </div>
      )}

      {/* Employee Activity Timeline Modal */}
      {(loadingTimeline || timelineData) && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden">
            {loadingTimeline ? (
              <div className="py-12 text-center text-xs text-slate-500">Loading employee chronological timeline...</div>
            ) : (
              timelineData && (
                <>
                  <div className="flex items-start justify-between border-b border-slate-100 pb-3 shrink-0">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-brand-600 text-white flex items-center justify-center font-bold text-xs">
                        <UserIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-black text-slate-900">
                          {timelineData.employee.name}{' '}
                          <span className="text-xs font-mono text-brand-700">
                            ({timelineData.employee.employeeId || timelineData.employee.role})
                          </span>
                        </h3>
                        <p className="text-xs text-slate-500">
                          {timelineData.employee.role} • {timelineData.employee.employeeProfile?.department || 'Staff'} •{' '}
                          {timelineData.employee.email}
                        </p>
                      </div>
                    </div>
                    <button onClick={() => setTimelineData(null)} className="text-slate-400 hover:text-slate-600">
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Summary KPIs */}
                  <div className="grid grid-cols-5 gap-2 py-3 border-b border-slate-100 text-center text-xs shrink-0">
                    <div className="p-2 rounded-lg bg-slate-50">
                      <span className="font-black text-slate-900 block">{timelineData.summary.totalEvents}</span>
                      <span className="text-[10px] text-slate-500">Total</span>
                    </div>
                    <div className="p-2 rounded-lg bg-blue-50">
                      <span className="font-black text-blue-700 block">{timelineData.summary.logins}</span>
                      <span className="text-[10px] text-blue-600">Logins</span>
                    </div>
                    <div className="p-2 rounded-lg bg-emerald-50">
                      <span className="font-black text-emerald-700 block">{timelineData.summary.changes}</span>
                      <span className="text-[10px] text-emerald-600">Changes</span>
                    </div>
                    <div className="p-2 rounded-lg bg-purple-50">
                      <span className="font-black text-purple-700 block">{timelineData.summary.approvals}</span>
                      <span className="text-[10px] text-purple-600">Approvals</span>
                    </div>
                    <div className="p-2 rounded-lg bg-rose-50">
                      <span className="font-black text-rose-700 block">
                        {timelineData.summary.deletions + timelineData.summary.failedLogins}
                      </span>
                      <span className="text-[10px] text-rose-600">Del / Failed</span>
                    </div>
                  </div>

                  {/* Date-wise Chronological Timeline */}
                  <div className="flex-1 overflow-y-auto py-4 space-y-4">
                    {timelineData.groupedByDate.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-8">
                        No audit events recorded for this employee yet.
                      </p>
                    ) : (
                      timelineData.groupedByDate.map((group) => (
                        <div key={group.date} className="space-y-2">
                          <div className="sticky top-0 bg-white py-1">
                            <span className="text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                              {group.date}
                            </span>
                          </div>
                          <div className="space-y-1.5 pl-3 border-l-2 border-slate-200 ml-2">
                            {group.events.map((ev) => (
                              <div
                                key={ev.id}
                                className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${getActionBadgeClass(ev.action)}`}>
                                      {ev.action}
                                    </span>
                                    <span className="font-bold text-slate-900">{ev.entity}</span>
                                    {ev.entityId && (
                                      <span className="font-mono text-[10px] text-slate-500">#{ev.entityId.slice(0, 12)}</span>
                                    )}
                                  </div>
                                  <p className="text-[10px] text-slate-500 mt-1">
                                    {ev.ipAddress} • {ev.deviceInfo?.summary}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="text-[10px] text-slate-400 flex items-center gap-1">
                                    <Clock className="w-3 h-3" />
                                    {new Date(ev.createdAt).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedLog(ev)}
                                    className="text-[11px] font-bold text-brand-600 hover:underline"
                                  >
                                    Inspect
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
};
