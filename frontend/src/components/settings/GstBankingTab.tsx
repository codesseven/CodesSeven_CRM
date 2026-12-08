import React from 'react';
import { Landmark, Receipt, CheckCircle2, AlertCircle, Calculator } from 'lucide-react';
import { GST_STATE_CODES, GSTIN_REGEX, IFSC_REGEX, PAN_REGEX, BANK_ACCOUNT_REGEX } from '../../utils/settingsValidation';

interface GstBankingTabProps {
  settings: Record<string, string>;
  errors: Record<string, string>;
  canEdit?: boolean;
  onChange: (key: string, value: string) => void;
  onBatchChange: (patch: Record<string, string>) => void;
}

export const GstBankingTab: React.FC<GstBankingTabProps> = ({
  settings,
  errors,
  canEdit = true,
  onChange,
  onBatchChange,
}) => {
  const gstin = (settings.COMPANY_GSTIN || '').toUpperCase();
  const pan = (settings.COMPANY_PAN || '').toUpperCase();
  const ifsc = (settings.BANK_IFSC || '').toUpperCase();
  const accNum = (settings.BANK_ACCOUNT_NUMBER || '').replace(/\s+/g, '');
  const detectedState = gstin.length >= 2 ? GST_STATE_CODES[gstin.slice(0, 2)] : undefined;
  const autoSplit = settings.TAX_AUTO_SPLIT !== 'false';

  const handleDefaultGstChange = (raw: string) => {
    const num = Number(raw);
    if (autoSplit && Number.isFinite(num) && num >= 0 && num <= 28) {
      const half = (num / 2).toFixed(2).replace(/\.00$/, '');
      onBatchChange({
        DEFAULT_GST_RATE: raw,
        CGST_RATE: half,
        SGST_RATE: half,
        IGST_RATE: raw,
      });
    } else {
      onChange('DEFAULT_GST_RATE', raw);
    }
  };

  const inputClass = (key: string) =>
    `w-full px-3 py-2 text-xs bg-white border rounded-xl transition focus:outline-none focus:ring-2 ${
      errors[key]
        ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
        : 'border-slate-200 focus:ring-brand-500/20 focus:border-brand-500'
    }`;

  return (
    <fieldset disabled={!canEdit} className="space-y-6 disabled:opacity-90">
      {/* GST & Tax Configuration */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">GST Registration & Tax Rule Engine</h3>
              <p className="text-[11px] text-slate-500">
                Validated Indian GSTIN/PAN credentials and CGST / SGST / IGST rate defaults
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={autoSplit}
              onChange={(e) => {
                const checked = e.target.checked;
                const def = Number(settings.DEFAULT_GST_RATE || '18');
                if (checked && Number.isFinite(def)) {
                  const half = (def / 2).toFixed(2).replace(/\.00$/, '');
                  onBatchChange({
                    TAX_AUTO_SPLIT: 'true',
                    CGST_RATE: half,
                    SGST_RATE: half,
                    IGST_RATE: String(def),
                  });
                } else {
                  onChange('TAX_AUTO_SPLIT', 'false');
                }
              }}
              className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <span>Auto-split CGST / SGST from Default GST</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700">Company GSTIN</label>
              {gstin && (
                GSTIN_REGEX.test(gstin) && detectedState && !errors.COMPANY_GSTIN ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" /> {detectedState} ({gstin.slice(0, 2)})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600">
                    <AlertCircle className="w-3 h-3" /> Invalid format
                  </span>
                )
              )}
            </div>
            <input
              type="text"
              maxLength={15}
              value={settings.COMPANY_GSTIN || ''}
              onChange={(e) => onChange('COMPANY_GSTIN', e.target.value.toUpperCase())}
              placeholder="27AAAAA0000A1Z5"
              className={`${inputClass('COMPANY_GSTIN')} font-mono font-bold uppercase`}
            />
            {errors.COMPANY_GSTIN && <p className="text-[11px] text-rose-600 mt-1">{errors.COMPANY_GSTIN}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700">Company PAN</label>
              {pan && (
                PAN_REGEX.test(pan) ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" /> Valid PAN
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600">
                    <AlertCircle className="w-3 h-3" /> Invalid PAN
                  </span>
                )
              )}
            </div>
            <input
              type="text"
              maxLength={10}
              value={settings.COMPANY_PAN || ''}
              onChange={(e) => onChange('COMPANY_PAN', e.target.value.toUpperCase())}
              placeholder="AAAAA0000A"
              className={`${inputClass('COMPANY_PAN')} font-mono font-bold uppercase`}
            />
            {errors.COMPANY_PAN && <p className="text-[11px] text-rose-600 mt-1">{errors.COMPANY_PAN}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Default GST (%)</label>
            <input
              type="number"
              min={0}
              max={28}
              step="0.5"
              value={settings.DEFAULT_GST_RATE ?? '18'}
              onChange={(e) => handleDefaultGstChange(e.target.value)}
              className={`${inputClass('DEFAULT_GST_RATE')} font-bold`}
            />
            {errors.DEFAULT_GST_RATE && <p className="text-[11px] text-rose-600 mt-1">{errors.DEFAULT_GST_RATE}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">CGST (%) — Intra-State</label>
            <input
              type="number"
              min={0}
              max={28}
              step="0.25"
              disabled={autoSplit}
              value={settings.CGST_RATE ?? '9'}
              onChange={(e) => onChange('CGST_RATE', e.target.value)}
              className={`${inputClass('CGST_RATE')} disabled:bg-slate-50 disabled:text-slate-500`}
            />
            {errors.CGST_RATE && <p className="text-[11px] text-rose-600 mt-1">{errors.CGST_RATE}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">SGST (%) — Intra-State</label>
            <input
              type="number"
              min={0}
              max={28}
              step="0.25"
              disabled={autoSplit}
              value={settings.SGST_RATE ?? '9'}
              onChange={(e) => onChange('SGST_RATE', e.target.value)}
              className={`${inputClass('SGST_RATE')} disabled:bg-slate-50 disabled:text-slate-500`}
            />
            {errors.SGST_RATE && <p className="text-[11px] text-rose-600 mt-1">{errors.SGST_RATE}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">IGST (%) — Inter-State</label>
            <input
              type="number"
              min={0}
              max={28}
              step="0.5"
              disabled={autoSplit}
              value={settings.IGST_RATE ?? '18'}
              onChange={(e) => onChange('IGST_RATE', e.target.value)}
              className={`${inputClass('IGST_RATE')} disabled:bg-slate-50 disabled:text-slate-500`}
            />
            {errors.IGST_RATE && <p className="text-[11px] text-rose-600 mt-1">{errors.IGST_RATE}</p>}
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-brand-600" />
            <span>
              <strong>Sample ₹10,000 Invoice:</strong> Intra-State = CGST ₹{((10000 * Number(settings.CGST_RATE || 9)) / 100).toLocaleString('en-IN')} + SGST ₹{((10000 * Number(settings.SGST_RATE || 9)) / 100).toLocaleString('en-IN')} | Inter-State = IGST ₹{((10000 * Number(settings.IGST_RATE || 18)) / 100).toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>

      {/* Settlement Bank Details */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Landmark className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Settlement Bank & Payment Details</h3>
            <p className="text-[11px] text-slate-500">
              Printed on official Tax Invoices and Commercial Quotations for NEFT / RTGS / UPI settlements
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Name</label>
            <input
              type="text"
              value={settings.BANK_NAME || ''}
              onChange={(e) => onChange('BANK_NAME', e.target.value)}
              placeholder="HDFC Bank"
              className={inputClass('BANK_NAME')}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Account Holder Name</label>
            <input
              type="text"
              value={settings.BANK_ACCOUNT_NAME || ''}
              onChange={(e) => onChange('BANK_ACCOUNT_NAME', e.target.value)}
              placeholder="CodesSeven Technologies"
              className={inputClass('BANK_ACCOUNT_NAME')}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700">Account Number</label>
              {accNum && (
                BANK_ACCOUNT_REGEX.test(accNum) ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                )
              )}
            </div>
            <input
              type="text"
              value={settings.BANK_ACCOUNT_NUMBER || ''}
              onChange={(e) => onChange('BANK_ACCOUNT_NUMBER', e.target.value.replace(/[^\d]/g, ''))}
              placeholder="50200012345678"
              className={`${inputClass('BANK_ACCOUNT_NUMBER')} font-mono`}
            />
            {errors.BANK_ACCOUNT_NUMBER && <p className="text-[11px] text-rose-600 mt-1">{errors.BANK_ACCOUNT_NUMBER}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700">IFSC Code</label>
              {ifsc && (
                IFSC_REGEX.test(ifsc) ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                )
              )}
            </div>
            <input
              type="text"
              maxLength={11}
              value={settings.BANK_IFSC || ''}
              onChange={(e) => onChange('BANK_IFSC', e.target.value.toUpperCase())}
              placeholder="HDFC0001234"
              className={`${inputClass('BANK_IFSC')} font-mono font-bold uppercase`}
            />
            {errors.BANK_IFSC && <p className="text-[11px] text-rose-600 mt-1">{errors.BANK_IFSC}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Branch Name</label>
            <input
              type="text"
              value={settings.BANK_BRANCH || ''}
              onChange={(e) => onChange('BANK_BRANCH', e.target.value)}
              placeholder="Pune Central Branch"
              className={inputClass('BANK_BRANCH')}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">UPI Virtual ID</label>
            <input
              type="text"
              value={settings.UPI_ID || ''}
              onChange={(e) => onChange('UPI_ID', e.target.value)}
              placeholder="codesseven@upi"
              className={`${inputClass('UPI_ID')} font-mono`}
            />
          </div>
        </div>
      </div>
    </fieldset>
  );
};
