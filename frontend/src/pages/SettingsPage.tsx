import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Settings, ShieldCheck, Database, Save, Download, RefreshCw, Key, Building } from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [backups, setBackups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);

  const fetchSettingsAndBackups = async () => {
    setLoading(true);
    try {
      const [setRes, bkpRes] = await Promise.all([
        api.get('/settings'),
        api.get('/backups'),
      ]);
      setSettings(setRes.data.data);
      setBackups(bkpRes.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettingsAndBackups();
  }, []);

  const handleChange = (key: string, val: string) => {
    setSettings((prev) => ({ ...prev, [key]: val }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/settings', settings);
      alert('System settings saved successfully!');
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBackup = async () => {
    setIsBackingUp(true);
    try {
      const res = await api.post('/backups');
      alert(`Database backup created: ${res.data.data.filename}`);
      fetchSettingsAndBackups();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Backup creation failed');
    } finally {
      setIsBackingUp(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-xs text-slate-400">Loading system settings...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>System Configuration & Operational Settings</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">Company branding, tax rules, messaging credentials, and backup strategy</p>
        </div>

        <button
          onClick={handleCreateBackup}
          disabled={isBackingUp}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50"
        >
          <Database className="w-4 h-4" />
          <span>{isBackingUp ? 'Backing Up...' : 'Trigger Database Backup Now'}</span>
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Brand & Corporate Profile */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Building className="w-4 h-4 text-brand-600" />
            <h3 className="text-sm font-bold text-slate-900">Corporate Identity & Brand Assets</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name</label>
              <input
                type="text"
                value={settings['COMPANY_NAME'] || ''}
                onChange={(e) => handleChange('COMPANY_NAME', e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Company Tagline</label>
              <input
                type="text"
                value={settings['COMPANY_TAGLINE'] || ''}
                onChange={(e) => handleChange('COMPANY_TAGLINE', e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Official Website</label>
              <input
                type="text"
                value={settings['COMPANY_WEBSITE'] || ''}
                onChange={(e) => handleChange('COMPANY_WEBSITE', e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">CRM Application URL</label>
              <input
                type="text"
                value={settings['CRM_PORTAL_URL'] || ''}
                onChange={(e) => handleChange('CRM_PORTAL_URL', e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Email</label>
              <input
                type="email"
                value={settings['COMPANY_EMAIL'] || ''}
                onChange={(e) => handleChange('COMPANY_EMAIL', e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Phone</label>
              <input
                type="text"
                value={settings['COMPANY_PHONE'] || ''}
                onChange={(e) => handleChange('COMPANY_PHONE', e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
              />
            </div>
          </div>
        </div>

        {/* GST & Financial Banking Details */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">GST Registration & Bank Settlement Information</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Company GSTIN</label>
              <input
                type="text"
                value={settings['COMPANY_GSTIN'] || ''}
                onChange={(e) => handleChange('COMPANY_GSTIN', e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Company PAN</label>
              <input
                type="text"
                value={settings['COMPANY_PAN'] || ''}
                onChange={(e) => handleChange('COMPANY_PAN', e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Default GST Rate (%)</label>
              <input
                type="number"
                value={settings['DEFAULT_GST_RATE'] || '18'}
                onChange={(e) => handleChange('DEFAULT_GST_RATE', e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Settlement Bank Name</label>
              <input
                type="text"
                value={settings['BANK_NAME'] || ''}
                onChange={(e) => handleChange('BANK_NAME', e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Account Number</label>
              <input
                type="text"
                value={settings['BANK_ACCOUNT_NUMBER'] || ''}
                onChange={(e) => handleChange('BANK_ACCOUNT_NUMBER', e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bank IFSC Code</label>
              <input
                type="text"
                value={settings['BANK_IFSC'] || ''}
                onChange={(e) => handleChange('BANK_IFSC', e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono font-bold"
              />
            </div>
          </div>
        </div>

        {/* WhatsApp Business Cloud API */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Key className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">Official WhatsApp Business Cloud API Credentials</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp Phone Number ID</label>
              <input
                type="text"
                value={settings['WHATSAPP_PHONE_ID'] || ''}
                onChange={(e) => handleChange('WHATSAPP_PHONE_ID', e.target.value)}
                placeholder="From Meta Developer App"
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp Business Account ID (WABA)</label>
              <input
                type="text"
                value={settings['WHATSAPP_WABA_ID'] || ''}
                onChange={(e) => handleChange('WHATSAPP_WABA_ID', e.target.value)}
                placeholder="WABA ID"
                className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-md transition disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving System Changes...' : 'Save Configuration Changes'}</span>
          </button>
        </div>
      </form>

      {/* Backup Archives Section */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Database Snapshot & Recovery Archives</h3>
            <p className="text-[11px] text-slate-500">Automated relational backups of leads, clients, invoices and audit trails</p>
          </div>
          <span className="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full font-bold">
            {backups.length} Archived
          </span>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {backups.length === 0 ? (
            <p className="text-slate-400 py-3">No backups generated yet. Click "Trigger Database Backup Now" above.</p>
          ) : (
            backups.map((bkp, i) => (
              <div key={i} className="py-2.5 flex items-center justify-between">
                <div>
                  <p className="font-mono font-bold text-slate-800">{bkp.filename}</p>
                  <p className="text-[10px] text-slate-400">{new Date(bkp.createdAt).toLocaleString()}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[10px] text-slate-500 font-mono">
                    {(bkp.sizeBytes / 1024).toFixed(1)} KB
                  </span>
                  <span className="text-[10px] bg-emerald-50 text-emerald-700 font-bold px-2 py-0.5 rounded border border-emerald-200">
                    Verified
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
