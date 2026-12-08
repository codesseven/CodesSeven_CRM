import React, { useState } from 'react';
import api from '../../services/api';
import {
  Database,
  Download,
  RotateCcw,
  Trash2,
  ShieldCheck,
  ShieldAlert,
  Clock,
  CalendarClock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  History,
  Scissors,
} from 'lucide-react';

export interface BackupArchiveItem {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  backupType: string;
  verificationStatus: 'VERIFIED' | 'FAILED' | 'UNVERIFIED' | string;
  verificationError?: string | null;
  verifiedAt?: string | null;
  checksum?: string | null;
  recordCounts?: Record<string, number> | null;
}

export interface BackupOperationLogItem {
  id: string;
  action: string;
  filename?: string | null;
  status: string;
  details?: string | null;
  ipAddress?: string | null;
  createdAt: string;
}

interface BackupRecoveryTabProps {
  settings: Record<string, string>;
  errors: Record<string, string>;
  backups: BackupArchiveItem[];
  backupLogs: BackupOperationLogItem[];
  loadingBackups: boolean;
  canCreate?: boolean;
  canDelete?: boolean;
  canExport?: boolean;
  canManage?: boolean;
  onChange: (key: string, value: string) => void;
  onRefreshBackups: () => void;
  onToast: (msg: string, type: 'success' | 'error') => void;
}

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const BackupRecoveryTab: React.FC<BackupRecoveryTabProps> = ({
  settings,
  errors,
  backups,
  backupLogs,
  loadingBackups,
  canCreate = true,
  canDelete = true,
  canExport = true,
  canManage = true,
  onChange,
  onRefreshBackups,
  onToast,
}) => {
  const [creating, setCreating] = useState(false);
  const [verifyingFile, setVerifyingFile] = useState<string | null>(null);
  const [pruning, setPruning] = useState(false);

  // Restore confirmation modal state
  const [restoreTarget, setRestoreTarget] = useState<BackupArchiveItem | null>(null);
  const [restoreConfirmPhrase, setRestoreConfirmPhrase] = useState('');
  const [createPreRestoreBackup, setCreatePreRestoreBackup] = useState(true);
  const [restoring, setRestoring] = useState(false);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<BackupArchiveItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const verifiedCount = backups.filter((b) => b.verificationStatus === 'VERIFIED').length;
  const latestBackup = backups[0] || null;

  const handleCreateBackup = async () => {
    setCreating(true);
    try {
      const res = await api.post('/backups', { backupType: 'MANUAL' });
      onToast(res.data.message || 'Database backup created & verified', 'success');
      onRefreshBackups();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to create backup', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleVerifyBackup = async (filename: string) => {
    setVerifyingFile(filename);
    try {
      const res = await api.post(`/backups/${encodeURIComponent(filename)}/verify`);
      onToast(res.data.message || 'Backup integrity verified', 'success');
      onRefreshBackups();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Integrity verification failed', 'error');
      onRefreshBackups();
    } finally {
      setVerifyingFile(null);
    }
  };

  const handleDownloadBackup = async (filename: string) => {
    try {
      const res = await api.get(`/backups/${encodeURIComponent(filename)}/download`, {
        responseType: 'blob',
      });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
      onToast(`Downloading ${filename}`, 'success');
      onRefreshBackups();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to download backup', 'error');
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    if (restoreConfirmPhrase.trim().toUpperCase() !== 'RESTORE') {
      onToast('Please type RESTORE to confirm database restoration.', 'error');
      return;
    }

    setRestoring(true);
    try {
      const res = await api.post(`/backups/${encodeURIComponent(restoreTarget.filename)}/restore`, {
        confirmPhrase: restoreConfirmPhrase.trim(),
        createPreRestoreBackup,
      });
      onToast(res.data.message || 'Database restored successfully', 'success');
      setRestoreTarget(null);
      setRestoreConfirmPhrase('');
      onRefreshBackups();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Database restore failed', 'error');
    } finally {
      setRestoring(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/backups/${encodeURIComponent(deleteTarget.filename)}`);
      onToast(res.data.message || 'Backup deleted', 'success');
      setDeleteTarget(null);
      onRefreshBackups();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to delete backup', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handlePruneExpired = async () => {
    setPruning(true);
    try {
      const res = await api.post('/backups/prune');
      onToast(res.data.message || 'Retention pruning complete', 'success');
      onRefreshBackups();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to prune backups', 'error');
    } finally {
      setPruning(false);
    }
  };

  const renderVerificationBadge = (bkp: BackupArchiveItem) => {
    if (bkp.verificationStatus === 'VERIFIED') {
      return (
        <span
          title={bkp.checksum ? `SHA-256: ${bkp.checksum}` : 'Verified'}
          className="inline-flex items-center gap-1 text-[10px] bg-emerald-50 text-emerald-700 font-bold px-2.5 py-0.5 rounded-full border border-emerald-200"
        >
          <CheckCircle2 className="w-3 h-3" /> Verified
        </span>
      );
    }
    if (bkp.verificationStatus === 'FAILED') {
      return (
        <span
          title={bkp.verificationError || 'Integrity check failed'}
          className="inline-flex items-center gap-1 text-[10px] bg-rose-50 text-rose-700 font-bold px-2.5 py-0.5 rounded-full border border-rose-200"
        >
          <XCircle className="w-3 h-3" /> Failed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[10px] bg-amber-50 text-amber-700 font-bold px-2.5 py-0.5 rounded-full border border-amber-200">
        <AlertTriangle className="w-3 h-3" /> Unverified
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* KPI Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Archived Snapshots</p>
          <p className="text-xl font-extrabold text-slate-900 mt-1">{backups.length}</p>
          <p className="text-[11px] text-emerald-600 font-semibold mt-0.5">{verifiedCount} integrity verified</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Latest Snapshot</p>
          <p className="text-xs font-bold text-slate-900 mt-1 truncate">
            {latestBackup ? new Date(latestBackup.createdAt).toLocaleString() : 'None'}
          </p>
          <div className="mt-1">{latestBackup ? renderVerificationBadge(latestBackup) : <span className="text-[11px] text-slate-400">No backup yet</span>}</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Auto Schedule</p>
          <p className="text-xs font-bold text-slate-900 mt-1">
            {settings.BACKUP_DAILY_ENABLED !== 'false' ? `Daily @ ${settings.BACKUP_DAILY_TIME || '02:00'}` : 'Daily Off'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {settings.BACKUP_WEEKLY_ENABLED !== 'false'
              ? `Weekly: ${WEEKDAYS[Number(settings.BACKUP_WEEKLY_DAY || 0)]} @ ${settings.BACKUP_WEEKLY_TIME || '03:00'}`
              : 'Weekly Off'}
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Retention Policy</p>
          <p className="text-xl font-extrabold text-slate-900 mt-1">
            {settings.BACKUP_RETENTION_DAYS || '30'} <span className="text-xs font-semibold text-slate-500">days</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Max {settings.BACKUP_MAX_COUNT || '50'} snapshots</p>
        </div>
      </div>

      {/* Automated Schedule & Retention Configuration */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
              <CalendarClock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Automated Scheduling & Retention Policy</h3>
              <p className="text-[11px] text-slate-500">
                Configure automatic daily/weekly snapshots and storage retention pruning (click Save Changes after editing)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canManage && (
              <button
                type="button"
                onClick={handlePruneExpired}
                disabled={pruning}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition disabled:opacity-50"
              >
                {pruning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Scissors className="w-3.5 h-3.5" />}
                <span>Prune Expired</span>
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={handleCreateBackup}
                disabled={creating}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50"
              >
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
                <span>{creating ? 'Creating & Verifying...' : 'Create Manual Backup Now'}</span>
              </button>
            )}
          </div>
        </div>

        <fieldset disabled={!canManage} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 disabled:opacity-90">
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
            <label className="flex items-center justify-between text-xs font-bold text-slate-800 cursor-pointer">
              <span>Automatic Daily Backup</span>
              <input
                type="checkbox"
                checked={settings.BACKUP_DAILY_ENABLED !== 'false'}
                onChange={(e) => onChange('BACKUP_DAILY_ENABLED', e.target.checked ? 'true' : 'false')}
                className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
            </label>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Daily Run Time (24h)</label>
              <input
                type="time"
                value={settings.BACKUP_DAILY_TIME || '02:00'}
                onChange={(e) => onChange('BACKUP_DAILY_TIME', e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
              />
              {errors.BACKUP_DAILY_TIME && <p className="text-[11px] text-rose-600 mt-1">{errors.BACKUP_DAILY_TIME}</p>}
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
            <label className="flex items-center justify-between text-xs font-bold text-slate-800 cursor-pointer">
              <span>Weekly Backup Schedule</span>
              <input
                type="checkbox"
                checked={settings.BACKUP_WEEKLY_ENABLED !== 'false'}
                onChange={(e) => onChange('BACKUP_WEEKLY_ENABLED', e.target.checked ? 'true' : 'false')}
                className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={settings.BACKUP_WEEKLY_DAY || '0'}
                onChange={(e) => onChange('BACKUP_WEEKLY_DAY', e.target.value)}
                className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              >
                {WEEKDAYS.map((day, idx) => (
                  <option key={day} value={String(idx)}>
                    {day}
                  </option>
                ))}
              </select>
              <input
                type="time"
                value={settings.BACKUP_WEEKLY_TIME || '03:00'}
                onChange={(e) => onChange('BACKUP_WEEKLY_TIME', e.target.value)}
                className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
            <label className="block text-xs font-bold text-slate-800">Retention Period (Days)</label>
            <input
              type="number"
              min={1}
              max={3650}
              value={settings.BACKUP_RETENTION_DAYS || '30'}
              onChange={(e) => onChange('BACKUP_RETENTION_DAYS', e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
            />
            <p className="text-[10px] text-slate-500">Snapshots older than this are auto-pruned</p>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
            <label className="block text-xs font-bold text-slate-800">Max Retained Snapshots</label>
            <input
              type="number"
              min={1}
              max={500}
              value={settings.BACKUP_MAX_COUNT || '50'}
              onChange={(e) => onChange('BACKUP_MAX_COUNT', e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
            />
            <p className="text-[10px] text-slate-500">Upper limit on stored archive files</p>
          </div>
        </fieldset>
      </div>

      {/* Backup Archives List */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Database Snapshot & Recovery Archives</h3>
            <p className="text-[11px] text-slate-500">
              Complete relational snapshots with SHA-256 verification, download, transactional restore, and delete controls
            </p>
          </div>
          <span className="text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full font-bold">
            {backups.length} Archived
          </span>
        </div>

        {loadingBackups ? (
          <div className="py-8 text-center text-xs text-slate-400">Loading backup archives...</div>
        ) : backups.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No backups created yet. Click &ldquo;Create Manual Backup Now&rdquo; above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-3">Snapshot Filename</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Size</th>
                  <th className="py-2.5 px-3">Created</th>
                  <th className="py-2.5 px-3">Integrity</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {backups.map((bkp) => (
                  <tr key={bkp.filename} className="hover:bg-slate-50/70 transition">
                    <td className="py-3 pr-3">
                      <p className="font-mono font-bold text-slate-800">{bkp.filename}</p>
                      {bkp.checksum && (
                        <p className="text-[10px] font-mono text-slate-400">SHA-256: {bkp.checksum.slice(0, 16)}…</p>
                      )}
                      {bkp.verificationError && (
                        <p className="text-[10px] text-rose-600 mt-0.5">{bkp.verificationError}</p>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                        {bkp.backupType}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600">
                      {(bkp.sizeBytes / 1024).toFixed(1)} KB
                    </td>
                    <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                      {new Date(bkp.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-3">{renderVerificationBadge(bkp)}</td>
                    <td className="py-3 pl-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => handleVerifyBackup(bkp.filename)}
                            disabled={verifyingFile === bkp.filename}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold rounded-lg transition disabled:opacity-50"
                            title="Run SHA-256 & relational integrity check"
                          >
                            {verifyingFile === bkp.filename ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ShieldCheck className="w-3.5 h-3.5 text-brand-600" />
                            )}
                            <span>Verify</span>
                          </button>
                        )}
                        {canExport && (
                          <button
                            type="button"
                            onClick={() => handleDownloadBackup(bkp.filename)}
                            className="p-1.5 text-slate-600 hover:text-brand-700 hover:bg-brand-50 rounded-lg border border-slate-200 transition"
                            title="Download backup snapshot"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => {
                              setRestoreTarget(bkp);
                              setRestoreConfirmPhrase('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold rounded-lg transition"
                            title="Restore database from this snapshot"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restore</span>
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(bkp)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200 transition"
                            title="Delete backup"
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
        )}
      </div>

      {/* Backup Operation Logs */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
          <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <History className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Backup Operation Logs</h3>
            <p className="text-[11px] text-slate-500">Audit trail of backup creations, integrity checks, downloads, restores, and deletions</p>
          </div>
        </div>

        {backupLogs.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">No backup operations recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto text-xs">
            {backupLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <span
                    className={`mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold ${
                      log.status === 'SUCCESS'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {log.action}
                  </span>
                  <div>
                    <p className="font-semibold text-slate-800">{log.details || log.filename || 'Backup operation'}</p>
                    {log.filename && <p className="text-[10px] font-mono text-slate-400">{log.filename}</p>}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-slate-400 shrink-0">
                  <Clock className="w-3 h-3" />
                  <span>{new Date(log.createdAt).toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Restore Confirmation Modal */}
      {restoreTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">Confirm Database Restoration</h4>
                <p className="text-xs text-slate-600 mt-1">
                  This will replace current CRM business records with snapshot{' '}
                  <strong className="font-mono">{restoreTarget.filename}</strong> after verifying its SHA-256 checksum.
                </p>
              </div>
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={createPreRestoreBackup}
                onChange={(e) => setCreatePreRestoreBackup(e.target.checked)}
                className="rounded border-slate-300 text-brand-600"
              />
              <span>Create automatic pre-restore safety backup first (Recommended)</span>
            </label>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Type <span className="font-mono font-extrabold text-rose-600">RESTORE</span> to proceed
              </label>
              <input
                type="text"
                value={restoreConfirmPhrase}
                onChange={(e) => setRestoreConfirmPhrase(e.target.value)}
                placeholder="RESTORE"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                disabled={restoring}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                disabled={restoring || restoreConfirmPhrase.trim().toUpperCase() !== 'RESTORE'}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition disabled:opacity-50"
              >
                {restoring ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                <span>{restoring ? 'Restoring...' : 'Restore Database'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">Delete Backup Archive?</h4>
                <p className="text-xs text-slate-600 mt-1">
                  Are you sure you want to permanently delete{' '}
                  <strong className="font-mono">{deleteTarget.filename}</strong> ({(deleteTarget.sizeBytes / 1024).toFixed(1)} KB)?
                  This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition disabled:opacity-50"
              >
                {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>{deleting ? 'Deleting...' : 'Delete Permanently'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
