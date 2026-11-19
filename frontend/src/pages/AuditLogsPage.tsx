import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { AuditLog } from '../types';
import { ShieldAlert, RefreshCw, Clock, Search, Filter, Eye, X, CheckCircle2 } from 'lucide-react';

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  const fetchAuditLogs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (actionFilter) params.append('action', actionFilter);
      params.append('limit', '100');

      const res = await api.get(`/audit-logs?${params.toString()}`);
      setLogs(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAuditLogs();
  }, [actionFilter]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchAuditLogs();
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span>Team Surveillance & Security Audit Trail</span>
            <span className="text-xs bg-brand-50 text-brand-700 px-2.5 py-0.5 rounded-full font-bold border border-brand-200">
              {logs.length} Recorded Events
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Complete, immutable audit trail of employee actions, logins, lead conversions, approvals, payments, and system changes
          </p>
        </div>

        <button
          onClick={fetchAuditLogs}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Refresh Live Logs</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-3 items-center justify-between">
        <form onSubmit={handleSearch} className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by employee name, action (e.g. CONVERT_LEAD, LOGIN), entity or IP..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </form>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="w-full md:w-48 py-2 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="">All Actions</option>
            <option value="LOGIN">Staff Logins (LOGIN)</option>
            <option value="LOGIN_FAILED">Failed Login Attempts</option>
            <option value="CREATE">Record Creations (CREATE)</option>
            <option value="UPDATE">Modifications (UPDATE)</option>
            <option value="CONVERT_LEAD">Lead Conversions (CONVERT)</option>
            <option value="RECORD_PAYMENT">Payment Receipts (PAYMENT)</option>
            <option value="APPROVE">Manager Approvals (APPROVE)</option>
          </select>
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
                <th className="py-3 px-4">Target Entity</th>
                <th className="py-3 px-4">IP Address</th>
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
                    No surveillance logs found matching search.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleDateString()} {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </td>
                    <td className="py-3 px-4 font-sans font-bold text-slate-900 whitespace-nowrap">
                      {log.user ? (
                        <div>
                          <span>{log.user.name}</span>
                          <span className="text-[10px] font-normal text-slate-400 block font-mono">
                            {log.user.employeeId || log.user.role}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400">System Gateway</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                        log.action.includes('CREATE') || log.action.includes('CONVERT') ? 'bg-emerald-100 text-emerald-800' :
                        log.action.includes('APPROVE') ? 'bg-purple-100 text-purple-800' :
                        log.action.includes('FAILED') ? 'bg-rose-100 text-rose-800 border border-rose-300' :
                        log.action.includes('LOGIN') ? 'bg-blue-100 text-blue-800' :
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
                    <td className="py-3 px-4 text-slate-600 font-sans text-[11px] max-w-xs truncate">
                      {log.newValues ? (
                        <span title={log.newValues}>{log.newValues.slice(0, 50)}...</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-sans">
                      <button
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
      </div>

      {/* Snapshot Diff Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 tracking-tight">Audit Event Inspector</h3>
                <p className="text-[10px] font-mono text-slate-400">ID: {selectedLog.id}</p>
              </div>
              <button onClick={() => setSelectedLog(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-50">
                <span className="font-semibold text-slate-500">Operator:</span>
                <span className="font-bold text-slate-900">{selectedLog.user?.name || 'System'} ({selectedLog.user?.role || 'Guest'})</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50">
                <span className="font-semibold text-slate-500">Action:</span>
                <span className="font-mono font-bold text-brand-700">{selectedLog.action}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50">
                <span className="font-semibold text-slate-500">Entity:</span>
                <span className="font-mono font-bold text-slate-800">{selectedLog.entity} {selectedLog.entityId ? `(#${selectedLog.entityId})` : ''}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50">
                <span className="font-semibold text-slate-500">IP Address:</span>
                <span className="font-mono text-slate-700">{selectedLog.ipAddress || '127.0.0.1'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50">
                <span className="font-semibold text-slate-500">Timestamp:</span>
                <span className="font-mono text-slate-700">{new Date(selectedLog.createdAt).toLocaleString()}</span>
              </div>
            </div>

            {selectedLog.newValues && (
              <div>
                <p className="text-[11px] font-bold text-slate-700 mb-1">Payload / Changes Snapshot:</p>
                <pre className="p-3 bg-slate-900 text-accent-cyan rounded-xl text-[10px] font-mono overflow-x-auto max-h-48 border border-slate-800">
                  {(() => {
                    try {
                      return JSON.stringify(JSON.parse(selectedLog.newValues), null, 2);
                    } catch {
                      return selectedLog.newValues;
                    }
                  })()}
                </pre>
              </div>
            )}

            <button
              onClick={() => setSelectedLog(null)}
              className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition"
            >
              Close Inspector
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
