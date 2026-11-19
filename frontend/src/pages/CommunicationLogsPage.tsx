import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { CommunicationLog } from '../types';
import {
  MessageSquare,
  Mail,
  Send,
  CheckCircle2,
  AlertCircle,
  Clock,
  Filter,
  RefreshCw,
  Phone
} from 'lucide-react';

export const CommunicationLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<CommunicationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [channelFilter, setChannelFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Test Modals
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testPhoneTo, setTestPhoneTo] = useState('');
  const [isTestingEmail, setIsTestingEmail] = useState(false);
  const [isTestingWhatsApp, setIsTestingWhatsApp] = useState(false);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (channelFilter) params.append('channel', channelFilter);
      if (statusFilter) params.append('status', statusFilter);

      const res = await api.get(`/integrations/logs?${params.toString()}`);
      setLogs(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [channelFilter, statusFilter]);

  const handleTestEmail = async () => {
    if (!testEmailTo) return alert('Enter test recipient email');
    setIsTestingEmail(true);
    try {
      const res = await api.post('/integrations/email/test', { to: testEmailTo });
      alert(res.data.success ? 'Test email dispatched successfully!' : `Email error: ${res.data.error}`);
      fetchLogs();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Email test failed');
    } finally {
      setIsTestingEmail(false);
    }
  };

  const handleTestWhatsApp = async () => {
    if (!testPhoneTo) return alert('Enter test recipient phone number');
    setIsTestingWhatsApp(true);
    try {
      const res = await api.post('/integrations/whatsapp/test', { toPhone: testPhoneTo });
      alert(res.data.success ? 'WhatsApp test dispatched successfully!' : `WhatsApp error: ${res.data.error}`);
      fetchLogs();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'WhatsApp test failed');
    } finally {
      setIsTestingWhatsApp(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Communication & Delivery Logs</span>
            <span className="text-xs bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full font-bold border border-brand-200">
              {logs.length} Logged
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Official WhatsApp Cloud API & SMTP/Resend transactional delivery tracking
          </p>
        </div>

        <button
          onClick={fetchLogs}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Refresh Logs</span>
        </button>
      </div>

      {/* Integration Diagnostics Bar */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Test Email Box */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <Mail className="w-4 h-4 text-brand-600" />
            <span>Test Email Dispatch (SMTP / Resend)</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="email"
              value={testEmailTo}
              onChange={(e) => setTestEmailTo(e.target.value)}
              placeholder="recipient@example.com"
              className="flex-1 p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
            />
            <button
              onClick={handleTestEmail}
              disabled={isTestingEmail}
              className="px-3.5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg transition disabled:opacity-50"
            >
              {isTestingEmail ? 'Sending...' : 'Send Test'}
            </button>
          </div>
        </div>

        {/* Test WhatsApp Box */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <MessageSquare className="w-4 h-4 text-emerald-600" />
            <span>Test WhatsApp Cloud Message</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={testPhoneTo}
              onChange={(e) => setTestPhoneTo(e.target.value)}
              placeholder="+91 98220 12345"
              className="flex-1 p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
            />
            <button
              onClick={handleTestWhatsApp}
              disabled={isTestingWhatsApp}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition disabled:opacity-50"
            >
              {isTestingWhatsApp ? 'Sending...' : 'Send WhatsApp'}
            </button>
          </div>
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-extrabold">
              <tr>
                <th className="py-3 px-4">Channel</th>
                <th className="py-3 px-4">Recipient</th>
                <th className="py-3 px-4">Template / Subject</th>
                <th className="py-3 px-4">Dispatch Timestamp</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Delivery Details / Error</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">Loading delivery logs...</td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">No communication logs recorded yet.</td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                        log.channel === 'WHATSAPP'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-blue-50 text-blue-700 border-blue-200'
                      }`}>
                        {log.channel === 'WHATSAPP' ? <MessageSquare className="w-3.5 h-3.5" /> : <Mail className="w-3.5 h-3.5" />}
                        <span>{log.channel}</span>
                      </span>
                    </td>

                    <td className="py-3.5 px-4 font-mono font-semibold text-slate-800">
                      {log.recipient}
                    </td>

                    <td className="py-3.5 px-4">
                      <p className="font-bold text-slate-900">{log.templateName || 'Direct Message'}</p>
                      {log.subject && <p className="text-[10px] text-slate-400 truncate max-w-xs">{log.subject}</p>}
                    </td>

                    <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap text-[11px]">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        log.status === 'SENT' || log.status === 'DELIVERED' || log.status === 'READ'
                          ? 'bg-emerald-100 text-emerald-800'
                          : log.status === 'PENDING'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}>
                        {log.status}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-slate-500 max-w-sm truncate text-[11px]">
                      {log.errorReason ? (
                        <span className="text-rose-600 font-medium">{log.errorReason}</span>
                      ) : (
                        <span className="text-emerald-700 font-mono text-[10px]">Verified delivery confirmation</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
