import React, { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import {
  Activity,
  Database,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  MonitorSmartphone,
  LogOut,
  AlertTriangle,
  History,
  UserCog,
  RefreshCw,
  Copy,
  Check,
  Loader2,
  Lock,
} from 'lucide-react';

interface SecurityMonitoringTabProps {
  settings: Record<string, string>;
  canEdit?: boolean;
  canManage?: boolean;
  onChange: (key: string, value: string) => void;
  onToast: (msg: string, type: 'success' | 'error') => void;
}

export const SecurityMonitoringTab: React.FC<SecurityMonitoringTabProps> = ({
  settings,
  canEdit = true,
  canManage = true,
  onChange,
  onToast,
}) => {
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeLogSubTab, setActiveLogSubTab] = useState<'failed' | 'config' | 'admin'>('failed');

  // 2FA setup state
  const [setupData, setSetupData] = useState<{ secret: string; otpauthUri: string; accountEmail: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [disablePassword, setDisablePassword] = useState('');
  const [showDisableModal, setShowDisableModal] = useState(false);
  const [twoFaBusy, setTwoFaBusy] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/settings/security/overview');
      setOverview(res.data.data);
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to load security telemetry', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const handleRevokeSession = async (sessionId: string) => {
    try {
      const res = await api.post(`/settings/security/sessions/${sessionId}/revoke`);
      onToast(res.data.message || 'Session revoked', 'success');
      fetchOverview();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to revoke session', 'error');
    }
  };

  const handleRevokeAllOther = async () => {
    try {
      const keepRefreshToken = localStorage.getItem('cs_refresh_token');
      const res = await api.post('/settings/security/sessions/revoke-all', { keepRefreshToken });
      onToast(res.data.message || 'Other sessions revoked', 'success');
      fetchOverview();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to revoke sessions', 'error');
    }
  };

  const handleStart2faSetup = async () => {
    setTwoFaBusy(true);
    setBackupCodes(null);
    try {
      const res = await api.post('/settings/security/2fa/setup');
      setSetupData(res.data.data);
      setTotpCode('');
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to start 2FA setup', 'error');
    } finally {
      setTwoFaBusy(false);
    }
  };

  const handleVerifyEnable2fa = async () => {
    if (!totpCode.trim()) {
      onToast('Enter the 6-digit code from your authenticator app.', 'error');
      return;
    }
    setTwoFaBusy(true);
    try {
      const res = await api.post('/settings/security/2fa/verify', { code: totpCode.trim() });
      setBackupCodes(res.data.data.backupCodes || []);
      setSetupData(null);
      setTotpCode('');
      onToast('Two-Factor Authentication enabled!', 'success');
      fetchOverview();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Verification failed', 'error');
    } finally {
      setTwoFaBusy(false);
    }
  };

  const handleDisable2fa = async () => {
    if (!disablePassword) {
      onToast('Password is required to disable 2FA.', 'error');
      return;
    }
    setTwoFaBusy(true);
    try {
      const res = await api.post('/settings/security/2fa/disable', { password: disablePassword });
      onToast(res.data.message || '2FA disabled', 'success');
      setShowDisableModal(false);
      setDisablePassword('');
      fetchOverview();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to disable 2FA', 'error');
    } finally {
      setTwoFaBusy(false);
    }
  };

  if (loading && !overview) {
    return <div className="p-8 text-center text-xs text-slate-400">Loading security & system monitoring...</div>;
  }

  const apiHealth = overview?.apiHealth;
  const dbHealth = overview?.databaseHealth;
  const lastBackup = overview?.lastBackupStatus;
  const currentUser2fa = overview?.twoFactor?.currentUser;
  const activeSessions = overview?.activeSessions || [];
  const failedEvents = overview?.failedLogins?.events || [];
  const configHistory = overview?.configChangeHistory || [];
  const adminLogs = overview?.adminActivityLogs || [];

  return (
    <div className="space-y-6">
      {/* Live System Telemetry Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase">API Health Status</span>
            <Activity className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-sm font-extrabold text-emerald-700 mt-1.5 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Healthy ({apiHealth?.environment})
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Uptime: {Math.floor((apiHealth?.uptimeSeconds || 0) / 60)}m • RAM: {apiHealth?.memoryRssMb} MB
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase">Database Connection</span>
            <Database className={`w-4 h-4 ${dbHealth?.connected ? 'text-brand-600' : 'text-rose-600'}`} />
          </div>
          <p className={`text-sm font-extrabold mt-1.5 ${dbHealth?.connected ? 'text-slate-900' : 'text-rose-700'}`}>
            {dbHealth?.connected ? `Connected (${dbHealth?.latencyMs})` : 'Disconnected'}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {dbHealth?.engine} • {dbHealth?.activeConnections ?? 0} active conns
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase">Last Backup Status</span>
            <ShieldCheck className="w-4 h-4 text-brand-600" />
          </div>
          <p className="text-sm font-extrabold text-slate-900 mt-1.5">
            {lastBackup ? lastBackup.verificationStatus : 'No Backups'}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">
            {lastBackup ? new Date(lastBackup.createdAt).toLocaleString() : 'Trigger backup in Backup tab'}
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase">Failed Logins (24h)</span>
            <ShieldAlert className={`w-4 h-4 ${(overview?.failedLogins?.count24h || 0) > 0 ? 'text-amber-600' : 'text-emerald-600'}`} />
          </div>
          <p className="text-sm font-extrabold text-slate-900 mt-1.5">
            {overview?.failedLogins?.count24h || 0} attempts
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {activeSessions.length} active session(s)
          </p>
        </div>
      </div>

      {/* Two-Factor Authentication & Security Policies */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Two-Factor Authentication (2FA) & Access Policies</h3>
              <p className="text-[11px] text-slate-500">
                Protect Super Admin & Admin accounts with TOTP authenticator verification and backup recovery codes
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchOverview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Telemetry</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Personal Super Admin 2FA Setup */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-900">Your Account 2FA Status</p>
                <p className="text-[11px] text-slate-500">{currentUser2fa?.email}</p>
              </div>
              {currentUser2fa?.twoFactorEnabled ? (
                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Enabled (TOTP)
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                  Not Enabled
                </span>
              )}
            </div>

            {!currentUser2fa?.twoFactorEnabled && !setupData && canManage && (
              <button
                type="button"
                onClick={handleStart2faSetup}
                disabled={twoFaBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl transition disabled:opacity-50"
              >
                {twoFaBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                <span>Enable Two-Factor Authentication</span>
              </button>
            )}

            {setupData && (
              <div className="p-3.5 bg-white rounded-xl border border-brand-200 space-y-3">
                <p className="text-xs font-bold text-slate-800">Step 1: Add Secret Key to Authenticator App</p>
                <p className="text-[11px] text-slate-500">
                  Enter this setup key in Google Authenticator, Microsoft Authenticator, or Authy:
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-3 py-2 bg-slate-100 rounded-lg font-mono text-xs font-bold text-slate-900 select-all">
                    {setupData.secret}
                  </code>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(setupData.secret);
                      setCopiedSecret(true);
                      setTimeout(() => setCopiedSecret(false), 2000);
                    }}
                    className="p-2 bg-slate-100 hover:bg-slate-200 rounded-lg"
                    title="Copy Secret Key"
                  >
                    {copiedSecret ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>

                <p className="text-xs font-bold text-slate-800 pt-1">Step 2: Enter 6-Digit Verification Code</p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="123456"
                    className="w-36 px-3 py-2 text-xs border border-slate-300 rounded-xl font-mono font-bold tracking-widest text-center"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyEnable2fa}
                    disabled={twoFaBusy}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition disabled:opacity-50"
                  >
                    Verify & Activate
                  </button>
                  <button
                    type="button"
                    onClick={() => setSetupData(null)}
                    className="px-3 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {backupCodes && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                <p className="text-xs font-bold text-amber-900">Save Your One-Time Recovery Codes</p>
                <p className="text-[11px] text-amber-800">
                  Store these securely. Each code can be used once if you lose access to your authenticator app.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {backupCodes.map((c) => (
                    <code key={c} className="px-2 py-1 bg-white rounded border border-amber-200 text-[11px] font-mono font-bold text-center">
                      {c}
                    </code>
                  ))}
                </div>
              </div>
            )}

            {currentUser2fa?.twoFactorEnabled && canManage && (
              <button
                type="button"
                onClick={() => setShowDisableModal(true)}
                className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl transition"
              >
                Disable 2FA
              </button>
            )}
          </div>

          {/* Organization 2FA Policy */}
          <fieldset disabled={!canEdit} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3 disabled:opacity-90">
            <p className="text-xs font-bold text-slate-900">System Security Policy (Save Changes to Apply)</p>
            <label className="flex items-start gap-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={settings.SECURITY_2FA_ENFORCED_ADMINS === 'true'}
                onChange={(e) => onChange('SECURITY_2FA_ENFORCED_ADMINS', e.target.checked ? 'true' : 'false')}
                className="mt-0.5 rounded border-slate-300 text-brand-600"
              />
              <div>
                <span className="font-semibold text-slate-800">Require 2FA for Admin & Super Admin Users</span>
                <p className="text-[11px] text-slate-500">Flags admin accounts without 2FA enabled in compliance monitoring</p>
              </div>
            </label>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Session Timeout (mins)</label>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  value={settings.SECURITY_SESSION_TIMEOUT_MINS || '15'}
                  onChange={(e) => onChange('SECURITY_SESSION_TIMEOUT_MINS', e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Failed Login Alert Threshold</label>
                <input
                  type="number"
                  min={3}
                  max={50}
                  value={settings.SECURITY_MAX_LOGIN_ATTEMPTS || '5'}
                  onChange={(e) => onChange('SECURITY_MAX_LOGIN_ATTEMPTS', e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
                />
              </div>
            </div>
          </fieldset>
        </div>
      </div>

      {/* Active Sessions */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
              <MonitorSmartphone className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Active Authenticated Sessions ({activeSessions.length})</h3>
              <p className="text-[11px] text-slate-500">Monitor and revoke active refresh token sessions across workstations</p>
            </div>
          </div>

          {activeSessions.length > 1 && canManage && (
            <button
              type="button"
              onClick={handleRevokeAllOther}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Revoke All Other Sessions</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                <th className="py-2 pr-3">User</th>
                <th className="py-2 px-3">Role</th>
                <th className="py-2 px-3">Device / Browser</th>
                <th className="py-2 px-3">IP Address</th>
                <th className="py-2 px-3">Last Active</th>
                <th className="py-2 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeSessions.map((sess: any) => (
                <tr key={sess.id} className="hover:bg-slate-50/60">
                  <td className="py-2.5 pr-3">
                    <p className="font-bold text-slate-800">{sess.user?.name}</p>
                    <p className="text-[10px] text-slate-400">{sess.user?.email}</p>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                      {sess.user?.role}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{sess.device?.summary || 'Unknown'}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-500">{sess.ipAddress}</td>
                  <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                    {new Date(sess.lastUsedAt || sess.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleRevokeSession(sess.id)}
                        className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold transition"
                      >
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {activeSessions.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-slate-400">
                    No active sessions found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Security & Configuration Logs Switcher */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveLogSubTab('failed')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                activeLogSubTab === 'failed'
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Failed Logins ({failedEvents.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveLogSubTab('config')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                activeLogSubTab === 'config'
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Config Change History ({configHistory.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveLogSubTab('admin')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                activeLogSubTab === 'admin'
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <UserCog className="w-3.5 h-3.5" />
              <span>Admin Activity Logs ({adminLogs.length})</span>
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto text-xs">
          {(activeLogSubTab === 'failed'
            ? failedEvents
            : activeLogSubTab === 'config'
            ? configHistory
            : adminLogs
          ).map((item: any) => (
            <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      item.action.includes('FAIL') || item.action.includes('DELETE') || item.action.includes('REVOKE')
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-brand-50 text-brand-700 border border-brand-200'
                    }`}
                  >
                    {item.action}
                  </span>
                  <span className="font-bold text-slate-800">{item.entity}</span>
                  {item.entityId && <span className="font-mono text-[10px] text-slate-500">#{item.entityId}</span>}
                  <span className="text-slate-500">by {item.user?.name || 'System / Unauthenticated'}</span>
                </div>
                {item.newValues && (
                  <p className="text-[11px] font-mono text-slate-500 break-all line-clamp-2">{item.newValues}</p>
                )}
              </div>
              <div className="text-right text-[10px] text-slate-400 shrink-0">
                <p>{new Date(item.createdAt).toLocaleString()}</p>
                <p className="font-mono">{item.ipAddress || '127.0.0.1'}</p>
              </div>
            </div>
          ))}
          {(activeLogSubTab === 'failed'
            ? failedEvents
            : activeLogSubTab === 'config'
            ? configHistory
            : adminLogs
          ).length === 0 && (
            <p className="py-6 text-center text-slate-400">No events recorded in this category.</p>
          )}
        </div>
      </div>

      {/* Disable 2FA Modal */}
      {showDisableModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h4 className="text-sm font-extrabold text-slate-900">Disable Two-Factor Authentication</h4>
            <p className="text-xs text-slate-600">
              Confirm your current account password to disable 2FA protection.
            </p>
            <input
              type="password"
              value={disablePassword}
              onChange={(e) => setDisablePassword(e.target.value)}
              placeholder="Current password"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDisableModal(false)}
                className="px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDisable2fa}
                disabled={twoFaBusy}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl"
              >
                Disable 2FA
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
