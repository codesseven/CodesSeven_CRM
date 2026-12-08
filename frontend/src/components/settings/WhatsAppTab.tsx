import React, { useState } from 'react';
import api from '../../services/api';
import {
  MessageSquare,
  KeyRound,
  Link2,
  Copy,
  Check,
  Eye,
  EyeOff,
  RefreshCw,
  Wifi,
  WifiOff,
  AlertTriangle,
  Loader2,
  ShieldCheck,
} from 'lucide-react';

interface WhatsAppTabProps {
  settings: Record<string, string>;
  secretFlags: Record<string, boolean>;
  canEdit?: boolean;
  canManage?: boolean;
  onChange: (key: string, value: string) => void;
  onToast: (msg: string, type: 'success' | 'error') => void;
  onReloadSettings: () => void;
}

export const WhatsAppTab: React.FC<WhatsAppTabProps> = ({
  settings,
  secretFlags,
  canEdit = true,
  canManage = true,
  onChange,
  onToast,
  onReloadSettings,
}) => {
  const [showAccessToken, setShowAccessToken] = useState(false);
  const [showVerifyToken, setShowVerifyToken] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    status: string;
    message: string;
    details?: any;
  } | null>(null);

  const isEnabled = settings.WHATSAPP_ENABLED === 'true';
  const lastStatus = testResult?.status || settings.WHATSAPP_LAST_TEST_STATUS || (isEnabled ? 'NOT_CONFIGURED' : 'DISABLED');

  const basePortalUrl = (settings.CRM_PORTAL_URL || window.location.origin).replace(/\/+$/, '');
  const webhookUrl = `${basePortalUrl}/api/integrations/whatsapp/webhook`;

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      onToast('Could not copy webhook URL to clipboard', 'error');
    }
  };

  const generateVerifyToken = () => {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const token = 'cs_wa_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    onChange('WHATSAPP_VERIFY_TOKEN', token);
    setShowVerifyToken(true);
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.post('/settings/whatsapp/test');
      setTestResult(res.data);
      onToast(res.data.message || 'WhatsApp Cloud API verified', 'success');
      onReloadSettings();
    } catch (err: any) {
      const payload = err?.response?.data;
      setTestResult({
        success: false,
        status: payload?.status || 'ERROR',
        message: payload?.message || 'Connection test failed',
      });
      onToast(payload?.message || 'WhatsApp connection test failed', 'error');
    } finally {
      setTesting(false);
    }
  };

  const renderStatusBadge = () => {
    if (!isEnabled) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
          <WifiOff className="w-3.5 h-3.5" /> Disabled
        </span>
      );
    }
    if (lastStatus === 'CONNECTED') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <Wifi className="w-3.5 h-3.5" /> Connected
        </span>
      );
    }
    if (lastStatus === 'ERROR') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
          <AlertTriangle className="w-3.5 h-3.5" /> Connection Error
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
        <AlertTriangle className="w-3.5 h-3.5" /> Not Verified
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">WhatsApp Business Cloud API (Meta Graph)</h3>
              <p className="text-[11px] text-slate-500">
                Credentials are encrypted at rest with AES-256-GCM and never exposed in plain text
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {renderStatusBadge()}
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={isEnabled}
                onChange={(e) => onChange('WHATSAPP_ENABLED', e.target.checked ? 'true' : 'false')}
                className="rounded border-slate-300 text-brand-600 focus:ring-brand-500 disabled:opacity-50"
              />
              <span>Enable API</span>
            </label>
          </div>
        </div>

        <fieldset disabled={!canEdit} className="grid grid-cols-1 md:grid-cols-2 gap-4 disabled:opacity-90">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp Phone Number ID</label>
            <input
              type="text"
              value={settings.WHATSAPP_PHONE_ID || ''}
              onChange={(e) => onChange('WHATSAPP_PHONE_ID', e.target.value)}
              placeholder="e.g., 104829384719283"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp Business Account ID (WABA)</label>
            <input
              type="text"
              value={settings.WHATSAPP_WABA_ID || ''}
              onChange={(e) => onChange('WHATSAPP_WABA_ID', e.target.value)}
              placeholder="e.g., 109283746510293"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-mono"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                <span>Permanent Access Token</span>
              </label>
              {secretFlags.WHATSAPP_ACCESS_TOKEN && (
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> Encrypted at Rest
                </span>
              )}
            </div>
            <div className="relative">
              <input
                type={showAccessToken ? 'text' : 'password'}
                value={settings.WHATSAPP_ACCESS_TOKEN || ''}
                onChange={(e) => onChange('WHATSAPP_ACCESS_TOKEN', e.target.value)}
                placeholder={secretFlags.WHATSAPP_ACCESS_TOKEN ? 'Saved (enter new token to replace)' : 'EAAG...'}
                className="w-full pl-3 pr-9 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-mono"
              />
              <button
                type="button"
                onClick={() => setShowAccessToken(!showAccessToken)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                title={showAccessToken ? 'Hide token' : 'Show typed token'}
              >
                {showAccessToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700">Webhook Verify Token</label>
              <button
                type="button"
                onClick={generateVerifyToken}
                className="text-[10px] font-bold text-brand-600 hover:text-brand-800"
              >
                Generate Secure Token
              </button>
            </div>
            <div className="relative">
              <input
                type={showVerifyToken ? 'text' : 'password'}
                value={settings.WHATSAPP_VERIFY_TOKEN || ''}
                onChange={(e) => onChange('WHATSAPP_VERIFY_TOKEN', e.target.value)}
                placeholder="Webhook verification secret"
                className="w-full pl-3 pr-9 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-mono"
              />
              <button
                type="button"
                onClick={() => setShowVerifyToken(!showVerifyToken)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showVerifyToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-slate-400" />
              <span>Webhook Callback URL (Configure in Meta Developer Portal)</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={webhookUrl}
                className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-600 select-all"
              />
              <button
                type="button"
                onClick={handleCopyWebhook}
                disabled={false}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
              >
                {copiedWebhook ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedWebhook ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </fieldset>

        {/* Test Connection Bar */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            <p className="font-bold text-slate-800">Meta Graph API Live Connection Check</p>
            <p className="text-[11px] text-slate-500">
              Save any credential changes before testing. Verifies Phone Number ID & Access Token directly with Meta Graph API.
            </p>
            {settings.WHATSAPP_LAST_TEST_AT && (
              <p className="text-[10px] text-slate-400 mt-1">
                Last checked: {new Date(settings.WHATSAPP_LAST_TEST_AT).toLocaleString()}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing || !canManage}
            title={!canManage ? 'Requires Manage Configuration permission' : undefined}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50 shrink-0"
          >
            {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            <span>{testing ? 'Verifying...' : 'Test Connection'}</span>
          </button>
        </div>

        {testResult && (
          <div
            className={`p-3.5 rounded-xl border text-xs ${
              testResult.success
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <p className="font-bold">{testResult.message}</p>
            {testResult.details && (
              <div className="mt-1.5 flex flex-wrap gap-4 text-[11px]">
                {testResult.details.verifiedName && <span>Verified Name: <strong>{testResult.details.verifiedName}</strong></span>}
                {testResult.details.displayPhoneNumber && <span>Phone: <strong>{testResult.details.displayPhoneNumber}</strong></span>}
                {testResult.details.qualityRating && <span>Quality: <strong>{testResult.details.qualityRating}</strong></span>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
