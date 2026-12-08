import React, { useState } from 'react';
import api from '../../services/api';
import {
  Mail,
  Send,
  Bell,
  FileCode2,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  Server,
} from 'lucide-react';

interface EmailNotificationsTabProps {
  settings: Record<string, string>;
  errors: Record<string, string>;
  secretFlags: Record<string, boolean>;
  canEdit?: boolean;
  canManage?: boolean;
  onChange: (key: string, value: string) => void;
  onToast: (msg: string, type: 'success' | 'error') => void;
}

const TEMPLATE_VARIABLES = [
  '{{contactPerson}}',
  '{{invoiceId}}',
  '{{totalAmount}}',
  '{{dueDate}}',
  '{{balanceAmount}}',
  '{{companyName}}',
];

export const EmailNotificationsTab: React.FC<EmailNotificationsTabProps> = ({
  settings,
  errors,
  secretFlags,
  canEdit = true,
  canManage = true,
  onChange,
  onToast,
}) => {
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [testRecipient, setTestRecipient] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [showTemplatePreview, setShowTemplatePreview] = useState(false);
  const [testStatus, setTestStatus] = useState<{ success: boolean; message: string } | null>(null);

  const handleSendTestEmail = async () => {
    if (!testRecipient.trim()) {
      onToast('Enter a recipient email address to send a test email.', 'error');
      return;
    }
    setSendingTest(true);
    setTestStatus(null);
    try {
      const res = await api.post('/settings/email/test', { to: testRecipient.trim() });
      setTestStatus({ success: true, message: res.data.message });
      onToast(res.data.message || 'Test email sent', 'success');
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to send test email';
      setTestStatus({ success: false, message: msg });
      onToast(msg, 'error');
    } finally {
      setSendingTest(false);
    }
  };

  const insertPlaceholder = (token: string) => {
    const current = settings.INVOICE_EMAIL_BODY_TEMPLATE || '';
    onChange('INVOICE_EMAIL_BODY_TEMPLATE', `${current}${current ? ' ' : ''}${token}`);
  };

  const renderPreviewHtml = () => {
    const body = settings.INVOICE_EMAIL_BODY_TEMPLATE || '';
    return body
      .replace(/\{\{\s*contactPerson\s*\}\}/g, 'Akshay Shinde')
      .replace(/\{\{\s*invoiceId\s*\}\}/g, 'CS-INV-2026-000042')
      .replace(/\{\{\s*totalAmount\s*\}\}/g, '59,000')
      .replace(/\{\{\s*dueDate\s*\}\}/g, '20/12/2026')
      .replace(/\{\{\s*balanceAmount\s*\}\}/g, '29,500')
      .replace(/\{\{\s*companyName\s*\}\}/g, settings.COMPANY_NAME || 'CodesSeven Technologies');
  };

  const inputClass = (key: string) =>
    `w-full px-3 py-2 text-xs bg-white border rounded-xl transition focus:outline-none focus:ring-2 ${
      errors[key]
        ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
        : 'border-slate-200 focus:ring-brand-500/20 focus:border-brand-500'
    }`;

  return (
    <div className="space-y-6">
      {/* SMTP Server Configuration */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
              <Server className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">SMTP Mail Server & Sender Configuration</h3>
              <p className="text-[11px] text-slate-500">
                Used for delivering Invoices, Quotations, Proposals, Payment Reminders, and Password Resets
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={settings.SMTP_SECURE === 'true'}
              onChange={(e) => onChange('SMTP_SECURE', e.target.checked ? 'true' : 'false')}
              className="rounded border-slate-300 text-brand-600 focus:ring-brand-500 disabled:opacity-50"
            />
            <span>Use SSL/TLS (Port 465)</span>
          </label>
        </div>

        <fieldset disabled={!canEdit} className="grid grid-cols-1 md:grid-cols-3 gap-4 disabled:opacity-90">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">SMTP Host</label>
            <input
              type="text"
              value={settings.SMTP_HOST || ''}
              onChange={(e) => onChange('SMTP_HOST', e.target.value)}
              placeholder="smtp.gmail.com"
              className={`${inputClass('SMTP_HOST')} font-mono`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">SMTP Port</label>
            <input
              type="number"
              min={1}
              max={65535}
              value={settings.SMTP_PORT || '587'}
              onChange={(e) => onChange('SMTP_PORT', e.target.value)}
              placeholder="587"
              className={`${inputClass('SMTP_PORT')} font-mono`}
            />
            {errors.SMTP_PORT && <p className="text-[11px] text-rose-600 mt-1">{errors.SMTP_PORT}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">SMTP Username</label>
            <input
              type="text"
              value={settings.SMTP_USER || ''}
              onChange={(e) => onChange('SMTP_USER', e.target.value)}
              placeholder="mailer@codesseven.com"
              className={`${inputClass('SMTP_USER')} font-mono`}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700">SMTP Password</label>
              {secretFlags.SMTP_PASS && (
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> Encrypted
                </span>
              )}
            </div>
            <div className="relative">
              <input
                type={showSmtpPass ? 'text' : 'password'}
                value={settings.SMTP_PASS || ''}
                onChange={(e) => onChange('SMTP_PASS', e.target.value)}
                placeholder={secretFlags.SMTP_PASS ? 'Saved (type to update)' : 'App Password'}
                className="w-full pl-3 pr-9 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 font-mono"
              />
              <button
                type="button"
                onClick={() => setShowSmtpPass(!showSmtpPass)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showSmtpPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email Provider Mode</label>
            <select
              value={settings.EMAIL_PROVIDER || 'smtp'}
              onChange={(e) => onChange('EMAIL_PROVIDER', e.target.value)}
              className={inputClass('EMAIL_PROVIDER')}
            >
              <option value="smtp">Custom SMTP (Nodemailer)</option>
              <option value="resend">Resend API (Fallback to SMTP)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Sender Email</label>
            <input
              type="email"
              value={settings.SMTP_SENDER_EMAIL || ''}
              onChange={(e) => onChange('SMTP_SENDER_EMAIL', e.target.value)}
              placeholder="info@codesseven.com"
              className={inputClass('SMTP_SENDER_EMAIL')}
            />
            {errors.SMTP_SENDER_EMAIL && <p className="text-[11px] text-rose-600 mt-1">{errors.SMTP_SENDER_EMAIL}</p>}
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Sender Display Name</label>
            <input
              type="text"
              value={settings.SMTP_SENDER_NAME || ''}
              onChange={(e) => onChange('SMTP_SENDER_NAME', e.target.value)}
              placeholder="CodesSeven Technologies"
              className={inputClass('SMTP_SENDER_NAME')}
            />
          </div>
        </fieldset>

        {/* Live Test Email */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-800 mb-1">Send Verification Test Email</label>
              <input
                type="email"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                placeholder="recipient@example.com (save SMTP settings first)"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>
            <button
              type="button"
              onClick={handleSendTestEmail}
              disabled={sendingTest || !canManage}
              title={!canManage ? 'Requires Manage Configuration permission' : undefined}
              className="sm:mt-5 inline-flex items-center justify-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50"
            >
              {sendingTest ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{sendingTest ? 'Sending...' : 'Test Email'}</span>
            </button>
          </div>
          {testStatus && (
            <div
              className={`p-3 rounded-lg border text-xs font-semibold ${
                testStatus.success
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {testStatus.message}
            </div>
          )}
        </div>
      </div>

      {/* Notification Preferences */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
          <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Bell className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Automated Notification Preferences</h3>
            <p className="text-[11px] text-slate-500">Control system-triggered operational and security alerts</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            { key: 'NOTIFY_ON_INVOICE_CREATED', label: 'Invoice Issuance Alerts', desc: 'Notify finance team & client contact when an invoice is issued' },
            { key: 'NOTIFY_ON_PAYMENT_RECEIVED', label: 'Payment Confirmation Alerts', desc: 'Send receipt confirmation when payments are verified' },
            { key: 'NOTIFY_ON_LEAD_ASSIGNED', label: 'Lead Assignment Alerts', desc: 'Notify sales executives when new leads are assigned' },
            { key: 'NOTIFY_ON_BACKUP_COMPLETE', label: 'Automated Backup Status', desc: 'Log and notify Super Admins on scheduled backup completion' },
            { key: 'NOTIFY_ON_LOGIN_ALERT', label: 'Security & Failed Login Alerts', desc: 'Alert Super Admins on repeated failed login attempts' },
          ].map((pref) => (
            <label
              key={pref.key}
              className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 hover:border-brand-300 bg-slate-50/50 cursor-pointer transition"
            >
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={settings[pref.key] !== 'false'}
                onChange={(e) => onChange(pref.key, e.target.checked ? 'true' : 'false')}
                className="mt-0.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500 disabled:opacity-50"
              />
              <div>
                <p className="text-xs font-bold text-slate-800">{pref.label}</p>
                <p className="text-[11px] text-slate-500">{pref.desc}</p>
              </div>
            </label>
          ))}
        </div>
      </div>

      {/* Invoice Email Template Editor */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <FileCode2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Invoice Email Template</h3>
              <p className="text-[11px] text-slate-500">
                Customize the email subject and HTML body sent when dispatching Tax Invoices
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowTemplatePreview(!showTemplatePreview)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>{showTemplatePreview ? 'Edit Template' : 'Live Preview'}</span>
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Email Subject Template</label>
          <input
            type="text"
            disabled={!canEdit}
            value={settings.INVOICE_EMAIL_SUBJECT_TEMPLATE || ''}
            onChange={(e) => onChange('INVOICE_EMAIL_SUBJECT_TEMPLATE', e.target.value)}
            className={`${inputClass('INVOICE_EMAIL_SUBJECT_TEMPLATE')} disabled:bg-slate-50`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-500 mr-1">Insert Variable:</span>
          {TEMPLATE_VARIABLES.map((v) => (
            <button
              key={v}
              type="button"
              disabled={!canEdit}
              onClick={() => insertPlaceholder(v)}
              className="px-2 py-0.5 text-[11px] font-mono bg-brand-50 text-brand-700 hover:bg-brand-100 rounded-md border border-brand-200 transition disabled:opacity-50"
            >
              {v}
            </button>
          ))}
        </div>

        {showTemplatePreview ? (
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-navy-900 p-4 text-center">
              <p className="text-sm font-bold text-white">{settings.COMPANY_NAME || 'CodesSeven Technologies'}</p>
              <p className="text-[11px] text-accent-cyan">{settings.COMPANY_TAGLINE || ''}</p>
            </div>
            <div
              className="p-5 bg-white text-xs text-slate-800 leading-relaxed"
              dangerouslySetInnerHTML={{ __html: renderPreviewHtml() }}
            />
          </div>
        ) : (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email Body HTML Template</label>
            <textarea
              rows={8}
              disabled={!canEdit}
              value={settings.INVOICE_EMAIL_BODY_TEMPLATE || ''}
              onChange={(e) => onChange('INVOICE_EMAIL_BODY_TEMPLATE', e.target.value)}
              className={`${inputClass('INVOICE_EMAIL_BODY_TEMPLATE')} font-mono disabled:bg-slate-50`}
            />
          </div>
        )}
      </div>
    </div>
  );
};
