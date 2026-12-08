import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Toast } from '../components/leads/LeadModals';
import { BrandingTab } from '../components/settings/BrandingTab';
import { GstBankingTab } from '../components/settings/GstBankingTab';
import { WhatsAppTab } from '../components/settings/WhatsAppTab';
import { EmailNotificationsTab } from '../components/settings/EmailNotificationsTab';
import {
  BackupArchiveItem,
  BackupOperationLogItem,
  BackupRecoveryTab,
} from '../components/settings/BackupRecoveryTab';
import { SecurityMonitoringTab } from '../components/settings/SecurityMonitoringTab';
import { validateSettingsForm } from '../utils/settingsValidation';
import { ModuleKey } from '../types';
import {
  Building2,
  Receipt,
  MessageSquare,
  Mail,
  Database,
  ShieldCheck,
  Save,
  RotateCcw,
  AlertTriangle,
  Lock,
  Loader2,
  Settings,
} from 'lucide-react';

type SettingsTabId = 'branding' | 'gst' | 'whatsapp' | 'email' | 'backups' | 'security';

interface TabConfig {
  id: SettingsTabId;
  moduleKey: ModuleKey;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TABS: TabConfig[] = [
  { id: 'branding', moduleKey: 'SETTINGS_BRANDING', label: 'Identity & Branding', description: 'Logo, signature, stamp & profile', icon: Building2 },
  { id: 'gst', moduleKey: 'SETTINGS_GST_BANKING', label: 'GST & Banking', description: 'GSTIN, PAN, tax splits & bank', icon: Receipt },
  { id: 'whatsapp', moduleKey: 'SETTINGS_WHATSAPP', label: 'WhatsApp Cloud API', description: 'Meta credentials & webhook', icon: MessageSquare },
  { id: 'email', moduleKey: 'SETTINGS_EMAIL', label: 'Email & Templates', description: 'SMTP, alerts & invoice emails', icon: Mail },
  { id: 'backups', moduleKey: 'SETTINGS_BACKUPS', label: 'Backup & Recovery', description: 'Snapshots, verify & restore', icon: Database },
  { id: 'security', moduleKey: 'SETTINGS_SECURITY', label: 'Security & Monitoring', description: 'Sessions, 2FA & system health', icon: ShieldCheck },
];

function getModuleForSettingKey(key: string): ModuleKey {
  if (key.startsWith('COMPANY_GSTIN') || key.startsWith('COMPANY_PAN') || key.startsWith('DEFAULT_GST') || key.startsWith('CGST_') || key.startsWith('SGST_') || key.startsWith('IGST_') || key.startsWith('TAX_') || key.startsWith('BANK_') || key === 'UPI_ID') {
    return 'SETTINGS_GST_BANKING';
  }
  if (key.startsWith('WHATSAPP_')) return 'SETTINGS_WHATSAPP';
  if (key.startsWith('SMTP_') || key.startsWith('EMAIL_') || key.startsWith('NOTIFY_') || key.startsWith('INVOICE_EMAIL_')) return 'SETTINGS_EMAIL';
  if (key.startsWith('BACKUP_')) return 'SETTINGS_BACKUPS';
  if (key.startsWith('SECURITY_')) return 'SETTINGS_SECURITY';
  return 'SETTINGS_BRANDING';
}

export const SettingsPage: React.FC = () => {
  const { user, isSuperAdmin, hasPermission } = useAuth();

  const visibleTabs = useMemo(
    () => TABS.filter((t) => hasPermission(t.moduleKey, 'view')),
    [hasPermission]
  );

  const [activeTab, setActiveTab] = useState<SettingsTabId>('branding');
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [initialSettings, setInitialSettings] = useState<Record<string, string>>({});
  const [secretFlags, setSecretFlags] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [backups, setBackups] = useState<BackupArchiveItem[]>([]);
  const [backupLogs, setBackupLogs] = useState<BackupOperationLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState<'logo' | 'signature' | 'stamp' | null>(null);
  const [assetVersions, setAssetVersions] = useState<Record<'logo' | 'signature' | 'stamp', number>>({
    logo: Date.now(),
    signature: Date.now(),
    stamp: Date.now(),
  });
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error') => {
    setToast({ message, type });
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await api.get('/settings');
      const data = res.data.data || {};
      setSettings(data);
      setInitialSettings(data);
      setSecretFlags(res.data.secretFlags || {});
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Failed to load system settings', 'error');
    }
  }, [showToast]);

  const fetchBackups = useCallback(async () => {
    if (!hasPermission('SETTINGS_BACKUPS', 'view')) return;
    setLoadingBackups(true);
    try {
      const res = await api.get('/backups');
      setBackups(res.data.data || []);
      setBackupLogs(res.data.logs || []);
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Failed to load backups', 'error');
    } finally {
      setLoadingBackups(false);
    }
  }, [hasPermission, showToast]);

  useEffect(() => {
    const loadAll = async () => {
      setLoading(true);
      await fetchSettings();
      if (hasPermission('SETTINGS_BACKUPS', 'view')) {
        await fetchBackups();
      }
      setLoading(false);
    };
    loadAll();
  }, [fetchSettings, fetchBackups, hasPermission]);

  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some((t) => t.id === activeTab)) {
      setActiveTab(visibleTabs[0].id);
    }
  }, [visibleTabs, activeTab]);

  const dirtyKeys = useMemo(() => {
    const keys = new Set([...Object.keys(settings), ...Object.keys(initialSettings)]);
    const changed: string[] = [];
    for (const k of keys) {
      if ((settings[k] ?? '') !== (initialSettings[k] ?? '')) {
        changed.push(k);
      }
    }
    return changed;
  }, [settings, initialSettings]);

  const hasUnsavedChanges = dirtyKeys.length > 0;

  // Browser navigation / tab close warning when unsaved changes exist
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const handleChange = (key: string, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleBatchChange = (patch: Record<string, string>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    setErrors((prev) => {
      const next = { ...prev };
      Object.keys(patch).forEach((k) => delete next[k]);
      return next;
    });
  };

  const handleDiscardChanges = () => {
    setSettings(initialSettings);
    setErrors({});
    showToast('Unsaved changes discarded', 'success');
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const validationErrors = validateSettingsForm(settings);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      const firstError = Object.values(validationErrors)[0];
      showToast(firstError, 'error');
      return;
    }

    // Only submit keys permitted for the user's role
    const payload: Record<string, string> = {};
    for (const key of dirtyKeys) {
      const modKey = getModuleForSettingKey(key);
      const canSaveKey =
        modKey === 'SETTINGS_BACKUPS'
          ? hasPermission(modKey, 'manage') || hasPermission(modKey, 'edit')
          : hasPermission(modKey, 'edit');
      if (canSaveKey) {
        payload[key] = settings[key] ?? '';
      }
    }

    if (Object.keys(payload).length === 0) {
      showToast('No permitted configuration changes to save.', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await api.put('/settings', payload);
      const updated = res.data.data || settings;
      setSettings(updated);
      setInitialSettings(updated);
      if (res.data.secretFlags) setSecretFlags(res.data.secretFlags);
      setErrors({});
      showToast('System settings saved successfully!', 'success');
    } catch (err: any) {
      const serverErrors = err?.response?.data?.errors;
      if (serverErrors && typeof serverErrors === 'object') {
        setErrors(serverErrors);
      }
      showToast(err?.response?.data?.message || 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadAsset = async (assetType: 'logo' | 'signature' | 'stamp', file: File) => {
    setUploadingAsset(assetType);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post(`/settings/brand-assets/${assetType}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const keyMap = {
        logo: 'COMPANY_LOGO_PATH',
        signature: 'COMPANY_SIGNATURE_PATH',
        stamp: 'COMPANY_STAMP_PATH',
      } as const;
      const key = keyMap[assetType];
      const fname = res.data.data.filename;

      setSettings((prev) => ({ ...prev, [key]: fname }));
      setInitialSettings((prev) => ({ ...prev, [key]: fname }));
      setAssetVersions((prev) => ({ ...prev, [assetType]: Date.now() }));
      showToast(res.data.message || `${assetType} uploaded successfully`, 'success');
    } catch (err: any) {
      showToast(err?.response?.data?.message || `Failed to upload ${assetType}`, 'error');
    } finally {
      setUploadingAsset(null);
    }
  };

  const handleDeleteAsset = async (assetType: 'logo' | 'signature' | 'stamp') => {
    try {
      await api.delete(`/settings/brand-assets/${assetType}`);
      const keyMap = {
        logo: 'COMPANY_LOGO_PATH',
        signature: 'COMPANY_SIGNATURE_PATH',
        stamp: 'COMPANY_STAMP_PATH',
      } as const;
      const key = keyMap[assetType];

      setSettings((prev) => ({ ...prev, [key]: '' }));
      setInitialSettings((prev) => ({ ...prev, [key]: '' }));
      setAssetVersions((prev) => ({ ...prev, [assetType]: Date.now() }));
      showToast(`${assetType} removed`, 'success');
    } catch (err: any) {
      showToast(err?.response?.data?.message || `Failed to remove ${assetType}`, 'error');
    }
  };

  if (loading) {
    return (
      <div className="p-12 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-brand-600 mx-auto mb-2" />
        <p className="text-xs text-slate-500 font-medium">Loading enterprise system configuration...</p>
      </div>
    );
  }

  const currentTabConfig = visibleTabs.find((t) => t.id === activeTab) || visibleTabs[0];
  const currentModKey = currentTabConfig?.moduleKey;
  const canViewCurrent = currentModKey ? hasPermission(currentModKey, 'view') : false;
  const canEditCurrent = currentModKey
    ? currentModKey === 'SETTINGS_BACKUPS'
      ? hasPermission(currentModKey, 'manage') || hasPermission(currentModKey, 'edit')
      : hasPermission(currentModKey, 'edit')
    : false;
  const canCreateCurrent = currentModKey ? hasPermission(currentModKey, 'create') : false;
  const canDeleteCurrent = currentModKey ? hasPermission(currentModKey, 'delete') : false;
  const canExportCurrent = currentModKey ? hasPermission(currentModKey, 'export') : false;
  const canManageCurrent = currentModKey ? hasPermission(currentModKey, 'manage') : false;

  return (
    <div className="space-y-6 pb-10">
      {/* Top Enterprise Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-navy-900 text-accent-cyan flex items-center justify-center shrink-0 shadow-sm">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                System Configuration &amp; Backup Center
              </h1>
              <span
                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                  isSuperAdmin
                    ? 'bg-brand-50 text-brand-700 border-brand-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {isSuperAdmin ? 'Super Admin Full Access' : `${user?.role?.replace(/_/g, ' ')} Policy Applied`}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Enterprise branding, GST &amp; banking rules, encrypted cloud integrations, automated backups, and security monitoring
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasUnsavedChanges && (
            <button
              type="button"
              onClick={handleDiscardChanges}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Discard ({dirtyKeys.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleSave()}
            disabled={saving || !hasUnsavedChanges || !canEditCurrent}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-md shadow-brand-500/20 transition disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Saving Changes...' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      {/* Unsaved Changes Warning Banner */}
      {hasUnsavedChanges && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              You have <strong>{dirtyKeys.length} unsaved configuration change(s)</strong>. Save changes before leaving this page.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDiscardChanges}
              className="px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100 rounded-lg"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={() => handleSave()}
              className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold rounded-lg"
            >
              Save Now
            </button>
          </div>
        </div>
      )}

      {/* Responsive Tab Navigation + Content Grid */}
      {visibleTabs.length === 0 ? (
        <div className="bg-white p-10 rounded-2xl border border-slate-200 shadow-sm text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-extrabold text-slate-900">Access Restricted</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Your role does not currently have View Access to any System Configuration &amp; Backup Center sections. Contact your Super Admin to update Role Access Policies.
          </p>
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar Section Switcher (filtered dynamically by RBAC View permission) */}
        <aside className="lg:col-span-3 bg-white p-2.5 rounded-2xl border border-slate-200 shadow-sm flex lg:flex-col gap-1 overflow-x-auto">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const tabEditable =
              tab.moduleKey === 'SETTINGS_BACKUPS'
                ? hasPermission(tab.moduleKey, 'manage') || hasPermission(tab.moduleKey, 'edit')
                : hasPermission(tab.moduleKey, 'edit');

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-left transition shrink-0 lg:w-full ${
                  isActive
                    ? 'bg-brand-600 text-white shadow-md shadow-brand-500/20'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{tab.label}</p>
                    <p className={`text-[10px] truncate hidden lg:block ${isActive ? 'text-brand-100' : 'text-slate-400'}`}>
                      {tab.description}
                    </p>
                  </div>
                </div>
                {!tabEditable && (
                  <span
                    title="Read-only View Access"
                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                      isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    View
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Active Panel Content */}
        <div className="lg:col-span-9 min-w-0 space-y-4">
          {canViewCurrent && !canEditCurrent && (
            <div className="bg-slate-100 border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-700 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>
                <strong>Read-Only View Access:</strong> Your role can inspect <strong>{currentTabConfig?.label}</strong>, while editing and saving are disabled by Role Access Policy.
              </span>
            </div>
          )}

          {activeTab === 'branding' && (
            <BrandingTab
              settings={settings}
              errors={errors}
              assetVersions={assetVersions}
              uploadingAsset={uploadingAsset}
              canEdit={canEditCurrent}
              canDelete={canDeleteCurrent}
              onChange={handleChange}
              onUploadAsset={handleUploadAsset}
              onDeleteAsset={handleDeleteAsset}
            />
          )}
          {activeTab === 'gst' && (
            <GstBankingTab
              settings={settings}
              errors={errors}
              canEdit={canEditCurrent}
              onChange={handleChange}
              onBatchChange={handleBatchChange}
            />
          )}
          {activeTab === 'whatsapp' && (
            <WhatsAppTab
              settings={settings}
              secretFlags={secretFlags}
              canEdit={canEditCurrent}
              canManage={canManageCurrent}
              onChange={handleChange}
              onToast={showToast}
              onReloadSettings={fetchSettings}
            />
          )}
          {activeTab === 'email' && (
            <EmailNotificationsTab
              settings={settings}
              errors={errors}
              secretFlags={secretFlags}
              canEdit={canEditCurrent}
              canManage={canManageCurrent}
              onChange={handleChange}
              onToast={showToast}
            />
          )}
          {activeTab === 'backups' && (
            <BackupRecoveryTab
              settings={settings}
              errors={errors}
              backups={backups}
              backupLogs={backupLogs}
              loadingBackups={loadingBackups}
              canCreate={canCreateCurrent}
              canDelete={canDeleteCurrent}
              canExport={canExportCurrent}
              canManage={canManageCurrent}
              onChange={handleChange}
              onRefreshBackups={fetchBackups}
              onToast={showToast}
            />
          )}
          {activeTab === 'security' && (
            <SecurityMonitoringTab
              settings={settings}
              canEdit={canEditCurrent}
              canManage={canManageCurrent}
              onChange={handleChange}
              onToast={showToast}
            />
          )}
        </div>
      </div>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
};
