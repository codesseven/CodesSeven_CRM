import React, { useState } from 'react';
import { Eye, RotateCcw, Save, Settings2, Sparkles, X } from 'lucide-react';
import api from '../../services/api';
import { EmployeeDocumentPreviewData, EmployeeDocumentTemplate } from '../../types';
import {
  EmployeeDocumentPreviewModal,
  PreviewRenderPayload,
} from './EmployeeDocumentPreviewModal';

interface Props {
  template: EmployeeDocumentTemplate;
  placeholders: Array<{ key: string; label: string }>;
  selectedEmployeeId?: string;
  onClose: () => void;
  onSaved: (updated: EmployeeDocumentTemplate, message: string) => void;
  onError: (msg: string) => void;
}

const EMPLOYMENT_TYPE_OPTIONS = [
  { value: 'ALL', label: 'All Types' },
  { value: 'FULL_TIME', label: 'Full-Time' },
  { value: 'PART_TIME', label: 'Part-Time' },
  { value: 'INTERN', label: 'Intern' },
  { value: 'CONTRACT', label: 'Contract' },
];

export const TemplateEditorModal: React.FC<Props> = ({
  template,
  placeholders,
  selectedEmployeeId,
  onClose,
  onSaved,
  onError,
}) => {
  const customBrand = (template.customBranding || {}) as Record<string, string>;

  const [name, setName] = useState(template.name);
  const [category, setCategory] = useState(template.category);
  const [description, setDescription] = useState(template.description || '');
  const [subjectLine, setSubjectLine] = useState(template.subjectLine || '');
  const [bodyTemplate, setBodyTemplate] = useState(template.bodyTemplate);
  const [termsTemplate, setTermsTemplate] = useState(template.termsTemplate || '');
  const [pageFormat, setPageFormat] = useState<'A4' | 'CR80'>(template.pageFormat || 'A4');
  const [requiresApproval, setRequiresApproval] = useState(template.requiresApproval);
  const [isActive, setIsActive] = useState(template.isActive);
  const [applicableTypes, setApplicableTypes] = useState<string[]>(
    Array.isArray(template.applicableTypes) && template.applicableTypes.length > 0
      ? template.applicableTypes
      : ['ALL']
  );

  const [companyNameOverride, setCompanyNameOverride] = useState(customBrand.companyName || '');
  const [companyAddressOverride, setCompanyAddressOverride] = useState(
    customBrand.companyAddress || ''
  );
  const [signatoryOverride, setSignatoryOverride] = useState(
    customBrand.authorizedSignatory || ''
  );
  const [signatoryDesigOverride, setSignatoryDesigOverride] = useState(
    customBrand.signatoryDesignation || ''
  );

  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [samplePreview, setSamplePreview] = useState<PreviewRenderPayload | null>(null);

  const toggleApplicableType = (val: string) => {
    if (val === 'ALL') {
      setApplicableTypes(['ALL']);
      return;
    }
    const withoutAll = applicableTypes.filter((t) => t !== 'ALL');
    if (withoutAll.includes(val)) {
      const next = withoutAll.filter((t) => t !== val);
      setApplicableTypes(next.length > 0 ? next : ['ALL']);
    } else {
      setApplicableTypes([...withoutAll, val]);
    }
  };

  const insertPlaceholder = (token: string) => {
    setBodyTemplate((prev) => `${prev}${prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '}${token}`);
  };

  const buildCustomBrandingPayload = () => {
    const obj: Record<string, string> = {};
    if (companyNameOverride.trim()) obj.companyName = companyNameOverride.trim();
    if (companyAddressOverride.trim()) obj.companyAddress = companyAddressOverride.trim();
    if (signatoryOverride.trim()) obj.authorizedSignatory = signatoryOverride.trim();
    if (signatoryDesigOverride.trim()) obj.signatoryDesignation = signatoryDesigOverride.trim();
    return Object.keys(obj).length > 0 ? obj : null;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put(`/employee-documents/templates/${template.templateKey}`, {
        name,
        category,
        description,
        subjectLine,
        bodyTemplate,
        termsTemplate,
        pageFormat,
        requiresApproval,
        applicableTypes,
        customBranding: buildCustomBrandingPayload(),
        isActive,
      });
      onSaved(res.data.data, `Template "${name}" saved and ready for future employees.`);
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to save document template');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const res = await api.post(`/employee-documents/templates/${template.templateKey}/reset`);
      onSaved(res.data.data, `Template "${template.name}" restored to factory default.`);
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to reset template');
    } finally {
      setResetting(false);
    }
  };

  const handleSamplePreview = async () => {
    setPreviewLoading(true);
    try {
      const res = await api.post<{ success: boolean; data: EmployeeDocumentPreviewData }>(
        `/employee-documents/templates/${template.templateKey}/sample-preview`,
        {
          employeeId: selectedEmployeeId || undefined,
          customSubject: subjectLine,
          customBody: bodyTemplate,
          customTerms: termsTemplate,
          customBranding: buildCustomBrandingPayload(),
        }
      );
      const d = res.data.data;
      setSamplePreview({
        documentNumber: 'SAMPLE-PREVIEW',
        templateKey: template.templateKey,
        title: name || d.template.name,
        pageFormat,
        isIssued: true,
        resolvedSubject: d.resolvedSubject,
        resolvedBody: d.resolvedBody,
        resolvedTerms: d.resolvedTerms,
        placeholders: d.placeholders,
        qrDataUrl: d.qrDataUrl,
        employee: d.employee,
        brandSummary: d.brandSummary,
      });
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to render sample preview');
    } finally {
      setPreviewLoading(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                <Settings2 size={18} />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Edit Reusable Template: {template.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Key: <span className="font-mono">{template.templateKey}</span> • Dynamic placeholders auto-map on every generation
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={previewLoading}
                onClick={handleSamplePreview}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100"
              >
                <Eye size={14} />
                {previewLoading ? 'Rendering...' : 'Sample Preview'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-200/60"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <form onSubmit={handleSave} className="p-6 space-y-5 overflow-y-auto">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Template Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                >
                  <option value="IDENTITY">Identity</option>
                  <option value="ONBOARDING">Onboarding</option>
                  <option value="INTERNSHIP">Internship</option>
                  <option value="EXIT_EXPERIENCE">Exit & Experience</option>
                  <option value="COMPENSATION">Compensation</option>
                  <option value="COMPLIANCE">Compliance</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Page Format</label>
                <select
                  value={pageFormat}
                  onChange={(e) => setPageFormat(e.target.value as 'A4' | 'CR80')}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                >
                  <option value="A4">A4 Official Letter</option>
                  <option value="CR80">CR80 ID Card (85.60 × 53.98 mm)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Subject Line</label>
                <input
                  type="text"
                  value={subjectLine}
                  onChange={(e) => setSubjectLine(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            {/* Dynamic Placeholder Chips */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 mb-2">
                <Sparkles size={13} className="text-brand-600" /> Click to Insert Dynamic Placeholder
              </div>
              <div className="flex flex-wrap gap-1.5">
                {placeholders.map((ph) => (
                  <button
                    key={ph.key}
                    type="button"
                    onClick={() => insertPlaceholder(ph.key)}
                    title={ph.label}
                    className="px-2 py-1 text-[10px] font-mono font-bold rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-brand-400 hover:text-brand-700"
                  >
                    {ph.key}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Document Body Content Template
              </label>
              <textarea
                rows={9}
                value={bodyTemplate}
                onChange={(e) => setBodyTemplate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs font-mono leading-relaxed border border-slate-200 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Terms & Conditions (Optional)
              </label>
              <textarea
                rows={4}
                value={termsTemplate}
                onChange={(e) => setTermsTemplate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs font-mono leading-relaxed border border-slate-200 rounded-xl"
              />
            </div>

            {/* Applicability & Workflow Flags */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Eligible Employment Types (Bulk Generator Filter)
                </label>
                <div className="flex flex-wrap gap-2">
                  {EMPLOYMENT_TYPE_OPTIONS.map((opt) => {
                    const checked = applicableTypes.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => toggleApplicableType(opt.value)}
                        className={`px-2.5 py-1 text-xs font-bold rounded-lg border ${
                          checked
                            ? 'bg-brand-600 text-white border-brand-600'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col justify-center gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded border-slate-300 text-brand-600"
                  />
                  Template Active (Visible in HR Document Generator)
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requiresApproval}
                    onChange={(e) => setRequiresApproval(e.target.checked)}
                    className="rounded border-slate-300 text-brand-600"
                  />
                  Requires Authorized Approval Before Official Issuance
                </label>
              </div>
            </div>

            {/* Branding / Signatory Overrides */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <p className="text-xs font-extrabold text-slate-800">
                Optional Template Branding & Signatory Overrides (Leave blank to use CRM System Settings)
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={companyNameOverride}
                  onChange={(e) => setCompanyNameOverride(e.target.value)}
                  placeholder="Override Company Name"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                />
                <input
                  type="text"
                  value={companyAddressOverride}
                  onChange={(e) => setCompanyAddressOverride(e.target.value)}
                  placeholder="Override Company Address"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                />
                <input
                  type="text"
                  value={signatoryOverride}
                  onChange={(e) => setSignatoryOverride(e.target.value)}
                  placeholder="Override Authorized Signatory Name"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                />
                <input
                  type="text"
                  value={signatoryDesigOverride}
                  onChange={(e) => setSignatoryDesigOverride(e.target.value)}
                  placeholder="Override Signatory Designation"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={resetting}
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 disabled:opacity-50"
              >
                <RotateCcw size={14} />
                {resetting ? 'Resetting...' : 'Reset to System Default'}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-brand-600 hover:bg-brand-700 rounded-xl disabled:opacity-50"
                >
                  <Save size={14} />
                  {saving ? 'Saving...' : 'Save Template'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {samplePreview && (
        <EmployeeDocumentPreviewModal
          preview={samplePreview}
          onClose={() => setSamplePreview(null)}
        />
      )}
    </>
  );
};
