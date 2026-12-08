import React, { useRef } from 'react';
import {
  Building2,
  Globe,
  Mail,
  MapPin,
  Phone,
  Upload,
  Trash2,
  FileSignature,
  Stamp,
  UserCheck,
  Image as ImageIcon,
  Loader2,
} from 'lucide-react';

interface BrandingTabProps {
  settings: Record<string, string>;
  errors: Record<string, string>;
  assetVersions: Record<'logo' | 'signature' | 'stamp', number>;
  uploadingAsset: 'logo' | 'signature' | 'stamp' | null;
  canEdit?: boolean;
  canDelete?: boolean;
  onChange: (key: string, value: string) => void;
  onUploadAsset: (assetType: 'logo' | 'signature' | 'stamp', file: File) => void;
  onDeleteAsset: (assetType: 'logo' | 'signature' | 'stamp') => void;
}

export const BrandingTab: React.FC<BrandingTabProps> = ({
  settings,
  errors,
  assetVersions,
  uploadingAsset,
  canEdit = true,
  canDelete = true,
  onChange,
  onUploadAsset,
  onDeleteAsset,
}) => {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const sigInputRef = useRef<HTMLInputElement>(null);
  const stampInputRef = useRef<HTMLInputElement>(null);

  const token = localStorage.getItem('cs_access_token') || '';
  const hasCustomLogo = Boolean(settings.COMPANY_LOGO_PATH);
  const hasCustomSig = Boolean(settings.COMPANY_SIGNATURE_PATH);
  const hasCustomStamp = Boolean(settings.COMPANY_STAMP_PATH);

  const logoUrl = `/api/settings/brand-assets/logo?v=${assetVersions.logo}`;
  const sigUrl = `/api/settings/brand-assets/signature?token=${encodeURIComponent(token)}&v=${assetVersions.signature}`;
  const stampUrl = `/api/settings/brand-assets/stamp?token=${encodeURIComponent(token)}&v=${assetVersions.stamp}`;

  const handleFileSelect = (
    assetType: 'logo' | 'signature' | 'stamp',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadAsset(assetType, file);
      e.target.value = '';
    }
  };

  const inputClass = (key: string) =>
    `w-full px-3 py-2 text-xs bg-white border rounded-xl transition focus:outline-none focus:ring-2 ${
      errors[key]
        ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
        : 'border-slate-200 focus:ring-brand-500/20 focus:border-brand-500'
    }`;

  return (
    <div className="space-y-6">
      {/* Corporate Details Card */}
      <fieldset disabled={!canEdit} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5 disabled:opacity-90">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Corporate Identity & Contact Profile</h3>
              <p className="text-[11px] text-slate-500">
                Appears across Invoices, Quotations, Proposals, Payment Receipts, and Email Templates
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Company Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={settings.COMPANY_NAME || ''}
              onChange={(e) => onChange('COMPANY_NAME', e.target.value)}
              placeholder="CodesSeven Technologies"
              className={`${inputClass('COMPANY_NAME')} font-semibold`}
            />
            {errors.COMPANY_NAME && <p className="text-[11px] text-rose-600 mt-1">{errors.COMPANY_NAME}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Company Tagline</label>
            <input
              type="text"
              value={settings.COMPANY_TAGLINE || ''}
              onChange={(e) => onChange('COMPANY_TAGLINE', e.target.value)}
              placeholder="We Engineer Scalable Software, Cloud & AI Systems."
              className={inputClass('COMPANY_TAGLINE')}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-slate-400" />
              <span>Official Website</span>
            </label>
            <input
              type="url"
              value={settings.COMPANY_WEBSITE || ''}
              onChange={(e) => onChange('COMPANY_WEBSITE', e.target.value)}
              placeholder="https://codesseven.com"
              className={`${inputClass('COMPANY_WEBSITE')} font-mono`}
            />
            {errors.COMPANY_WEBSITE && <p className="text-[11px] text-rose-600 mt-1">{errors.COMPANY_WEBSITE}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-slate-400" />
              <span>CRM Application URL</span>
            </label>
            <input
              type="url"
              value={settings.CRM_PORTAL_URL || ''}
              onChange={(e) => onChange('CRM_PORTAL_URL', e.target.value)}
              placeholder="https://crm.codesseven.com"
              className={`${inputClass('CRM_PORTAL_URL')} font-mono`}
            />
            {errors.CRM_PORTAL_URL && <p className="text-[11px] text-rose-600 mt-1">{errors.CRM_PORTAL_URL}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-slate-400" />
              <span>Contact Email</span>
            </label>
            <input
              type="email"
              value={settings.COMPANY_EMAIL || ''}
              onChange={(e) => onChange('COMPANY_EMAIL', e.target.value)}
              placeholder="info@codesseven.com"
              className={inputClass('COMPANY_EMAIL')}
            />
            {errors.COMPANY_EMAIL && <p className="text-[11px] text-rose-600 mt-1">{errors.COMPANY_EMAIL}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-slate-400" />
              <span>Contact Phone</span>
            </label>
            <input
              type="text"
              value={settings.COMPANY_PHONE || ''}
              onChange={(e) => onChange('COMPANY_PHONE', e.target.value)}
              placeholder="+91 98765 43210"
              className={`${inputClass('COMPANY_PHONE')} font-mono`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-slate-400" />
              <span>Authorized Person Name</span>
            </label>
            <input
              type="text"
              value={settings.AUTHORIZED_PERSON_NAME || ''}
              onChange={(e) => onChange('AUTHORIZED_PERSON_NAME', e.target.value)}
              placeholder="e.g., Managing Director / Finance Officer"
              className={inputClass('AUTHORIZED_PERSON_NAME')}
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              <span>Registered Company Address</span>
            </label>
            <textarea
              rows={2}
              value={settings.COMPANY_ADDRESS || ''}
              onChange={(e) => onChange('COMPANY_ADDRESS', e.target.value)}
              placeholder="Full registered office address with city, state, and PIN code"
              className={inputClass('COMPANY_ADDRESS')}
            />
          </div>
        </div>
      </fieldset>

      {/* Brand Visual Assets Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Official Branding Assets (PDFs, Quotations & Invoices)</h3>
              <p className="text-[11px] text-slate-500">
                Upload high-resolution PNG, JPG, or WEBP assets (max 5 MB). Embedded automatically in generated PDFs.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Company Logo */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-brand-600" />
                <span className="text-xs font-bold text-slate-800">Company Logo</span>
              </div>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                  hasCustomLogo ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {hasCustomLogo ? 'Custom' : 'Default'}
              </span>
            </div>

            <div className="h-28 bg-white rounded-lg border border-dashed border-slate-300 flex items-center justify-center p-2 overflow-hidden">
              <img src={logoUrl} alt="Company Logo Preview" className="max-h-24 max-w-full object-contain" />
            </div>

            <input
              ref={logoInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
              onChange={(e) => handleFileSelect('logo', e)}
              className="hidden"
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                disabled={!canEdit || uploadingAsset === 'logo'}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg transition disabled:opacity-50"
              >
                {uploadingAsset === 'logo' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>{hasCustomLogo ? 'Replace Logo' : 'Upload Logo'}</span>
              </button>
              {hasCustomLogo && canDelete && (
                <button
                  type="button"
                  onClick={() => onDeleteAsset('logo')}
                  className="p-2 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg transition"
                  title="Reset to default logo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Digital Signature */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSignature className="w-4 h-4 text-brand-600" />
                <span className="text-xs font-bold text-slate-800">Digital Signature</span>
              </div>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                  hasCustomSig ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {hasCustomSig ? 'Uploaded' : 'Not Set'}
              </span>
            </div>

            <div className="h-28 bg-white rounded-lg border border-dashed border-slate-300 flex items-center justify-center p-2 overflow-hidden">
              {hasCustomSig ? (
                <img src={sigUrl} alt="Digital Signature Preview" className="max-h-24 max-w-full object-contain" />
              ) : (
                <div className="text-center text-[11px] text-slate-400">
                  <FileSignature className="w-6 h-6 mx-auto mb-1 opacity-50" />
                  <span>Transparent PNG recommended</span>
                </div>
              )}
            </div>

            <input
              ref={sigInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
              onChange={(e) => handleFileSelect('signature', e)}
              className="hidden"
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => sigInputRef.current?.click()}
                disabled={!canEdit || uploadingAsset === 'signature'}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg transition disabled:opacity-50"
              >
                {uploadingAsset === 'signature' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>{hasCustomSig ? 'Replace Signature' : 'Upload Signature'}</span>
              </button>
              {hasCustomSig && canDelete && (
                <button
                  type="button"
                  onClick={() => onDeleteAsset('signature')}
                  className="p-2 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg transition"
                  title="Remove signature"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Company Stamp */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Stamp className="w-4 h-4 text-brand-600" />
                <span className="text-xs font-bold text-slate-800">Company Stamp / Seal</span>
              </div>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                  hasCustomStamp ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {hasCustomStamp ? 'Uploaded' : 'Not Set'}
              </span>
            </div>

            <div className="h-28 bg-white rounded-lg border border-dashed border-slate-300 flex items-center justify-center p-2 overflow-hidden">
              {hasCustomStamp ? (
                <img src={stampUrl} alt="Company Stamp Preview" className="max-h-24 max-w-full object-contain" />
              ) : (
                <div className="text-center text-[11px] text-slate-400">
                  <Stamp className="w-6 h-6 mx-auto mb-1 opacity-50" />
                  <span>Circular PNG seal recommended</span>
                </div>
              )}
            </div>

            <input
              ref={stampInputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
              onChange={(e) => handleFileSelect('stamp', e)}
              className="hidden"
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stampInputRef.current?.click()}
                disabled={!canEdit || uploadingAsset === 'stamp'}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg transition disabled:opacity-50"
              >
                {uploadingAsset === 'stamp' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>{hasCustomStamp ? 'Replace Stamp' : 'Upload Stamp'}</span>
              </button>
              {hasCustomStamp && canDelete && (
                <button
                  type="button"
                  onClick={() => onDeleteAsset('stamp')}
                  className="p-2 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg transition"
                  title="Remove stamp"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Live Document Letterhead & Signatory Preview */}
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <div className="bg-navy-900 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="bg-white rounded-lg p-1.5 h-10 w-24 flex items-center justify-center">
                <img src={logoUrl} alt="Preview Logo" className="max-h-8 max-w-full object-contain" />
              </div>
              <div>
                <p className="text-xs font-extrabold text-white">{settings.COMPANY_NAME || 'CodesSeven Technologies'}</p>
                <p className="text-[10px] text-accent-cyan">{settings.COMPANY_TAGLINE || 'Tagline preview'}</p>
              </div>
            </div>
            <div className="text-right text-[10px] text-slate-300 space-y-0.5">
              <p>{settings.COMPANY_EMAIL || 'info@codesseven.com'} • {settings.COMPANY_PHONE || ''}</p>
              <p>{settings.COMPANY_WEBSITE || ''}</p>
              <p className="truncate max-w-xs">{settings.COMPANY_ADDRESS || ''}</p>
            </div>
          </div>
          <div className="bg-white px-5 py-3 flex items-center justify-between border-t border-slate-200">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">PDF Signatory Block Preview</p>
              <p className="text-xs font-bold text-slate-800 mt-0.5">For {settings.COMPANY_NAME || 'CodesSeven Technologies'}</p>
              <p className="text-[11px] text-slate-500">{settings.AUTHORIZED_PERSON_NAME || 'Authorized Signatory'}</p>
            </div>
            <div className="flex items-center gap-3">
              {hasCustomSig && (
                <img src={sigUrl} alt="Sig" className="h-10 w-auto object-contain border border-slate-100 rounded p-0.5" />
              )}
              {hasCustomStamp && (
                <img src={stampUrl} alt="Stamp" className="h-11 w-auto object-contain border border-slate-100 rounded p-0.5" />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
