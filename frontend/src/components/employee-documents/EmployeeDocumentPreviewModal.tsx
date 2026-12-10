import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  FileBadge2,
  FileText,
  Printer,
  ShieldAlert,
  Stamp,
  X,
} from 'lucide-react';
import api from '../../services/api';
import { EmployeeAvatar } from '../employees/EmployeeModals';
import { downloadAuthenticatedPdf, printAuthenticatedPdf } from '../../utils/exportUtils';

export interface PreviewRenderPayload {
  documentId?: string;
  documentNumber: string;
  templateKey: string;
  title: string;
  pageFormat: 'A4' | 'CR80';
  isIssued: boolean;
  status?: string;
  resolvedSubject: string;
  resolvedBody: string;
  resolvedTerms?: string;
  placeholders: Record<string, string>;
  qrDataUrl?: string | null;
  employee: {
    id: string;
    employeeId?: string | null;
    name: string;
    avatarUrl?: string | null;
    designation?: string;
    department?: string;
  };
  brandSummary: {
    name: string;
    tagline?: string;
    address: string;
    phone?: string;
    email?: string;
    website?: string;
    authorizedSignatory: string;
    signatoryDesignation: string;
    hasLogo: boolean;
    hasSignature: boolean;
    hasStamp: boolean;
  };
}

interface Props {
  preview: PreviewRenderPayload;
  onClose: () => void;
  canApprove?: boolean;
  onApprove?: (documentId: string) => Promise<void>;
  onGenerateDraft?: () => Promise<void>;
  onDownloadDirectPdf?: () => Promise<void>;
  generating?: boolean;
}

const formatParagraphs = (text: string) => {
  return String(text || '')
    .split('\n')
    .map((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed) {
        return <div key={idx} className="h-2.5" />;
      }
      if (trimmed.startsWith('•') || trimmed.startsWith('- ')) {
        return (
          <p key={idx} className="text-[13px] leading-relaxed text-slate-700 pl-4 -indent-3">
            {trimmed}
          </p>
        );
      }
      if (trimmed.endsWith(':') && trimmed.length < 60 && !trimmed.includes('http')) {
        return (
          <h4 key={idx} className="text-xs font-bold uppercase tracking-wider text-slate-900 mt-3 mb-1">
            {trimmed}
          </h4>
        );
      }
      return (
        <p key={idx} className="text-[13px] leading-relaxed text-slate-800">
          {trimmed}
        </p>
      );
    });
};

export const EmployeeDocumentPreviewModal: React.FC<Props> = ({
  preview,
  onClose,
  canApprove = false,
  onApprove,
  onGenerateDraft,
  onDownloadDirectPdf,
  generating = false,
}) => {
  const [logoSrc, setLogoSrc] = useState<string | null>(null);
  const [signatureSrc, setSignatureSrc] = useState<string | null>(null);
  const [stampSrc, setStampSrc] = useState<string | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'LAYOUT' | 'PDF'>(
    preview.documentId ? 'PDF' : 'LAYOUT'
  );
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'download' | 'print' | 'approve' | null>(null);
  const printAreaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const urls: string[] = [];

    const loadAsset = async (
      endpoint: string,
      setter: React.Dispatch<React.SetStateAction<string | null>>
    ) => {
      try {
        const res = await api.get(endpoint, { responseType: 'blob' });
        if (!active) return;
        const url = URL.createObjectURL(res.data);
        urls.push(url);
        setter(url);
      } catch {
        // Asset not uploaded
      }
    };

    loadAsset('/employee-documents/brand-asset/logo', setLogoSrc);
    if (preview.isIssued && preview.brandSummary.hasSignature) {
      loadAsset('/employee-documents/brand-asset/signature', setSignatureSrc);
    }
    if (preview.isIssued && preview.brandSummary.hasStamp) {
      loadAsset('/employee-documents/brand-asset/stamp', setStampSrc);
    }

    return () => {
      active = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [preview.isIssued, preview.brandSummary.hasSignature, preview.brandSummary.hasStamp]);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setPdfError(null);

    if (!preview.documentId) {
      setPdfBlobUrl(null);
      return;
    }

    api
      .get(`/employee-documents/${preview.documentId}/pdf?inline=1`, {
        responseType: 'blob',
        headers: { Accept: 'application/pdf' },
      })
      .then((res) => {
        if (!active) return;
        const blob = new Blob([res.data], { type: 'application/pdf' });
        objectUrl = URL.createObjectURL(blob);
        setPdfBlobUrl(objectUrl);
      })
      .catch((err) => {
        if (!active) return;
        setPdfError(err?.response?.data?.message || 'Unable to load embedded PDF viewer');
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [preview.documentId, preview.isIssued]);

  const handleDownloadPdf = async () => {
    setBusyAction('download');
    setPdfError(null);
    try {
      if (preview.documentId) {
        const empCode = preview.employee.employeeId || preview.employee.name.replace(/\s+/g, '_');
        await downloadAuthenticatedPdf(
          `/employee-documents/${preview.documentId}/pdf`,
          `${empCode}-${preview.templateKey}-${preview.documentNumber}.pdf`,
          'get'
        );
      } else if (onDownloadDirectPdf) {
        await onDownloadDirectPdf();
      }
    } catch (err: any) {
      setPdfError(err?.message || 'Failed to download PDF');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrint = async () => {
    if (preview.documentId) {
      setBusyAction('print');
      try {
        await printAuthenticatedPdf(`/employee-documents/${preview.documentId}/pdf`, 'get');
      } catch (err: any) {
        setPdfError(err?.message || 'Failed to print PDF');
      } finally {
        setBusyAction(null);
      }
      return;
    }

    // Direct hidden-iframe print for unsaved template/sample previews
    if (printAreaRef.current) {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);
      const docWin = iframe.contentWindow;
      if (docWin) {
        docWin.document.open();
        docWin.document.write(
          `<html><head><title>${preview.title}</title><style>body{font-family:Inter,Arial,sans-serif;padding:24px;color:#0f172a;} @page{size:${preview.pageFormat === 'CR80' ? '85.6mm 53.98mm' : 'A4'};margin:${preview.pageFormat === 'CR80' ? '0' : '15mm'};}</style></head><body>${printAreaRef.current.innerHTML}</body></html>`
        );
        docWin.document.close();
        setTimeout(() => {
          docWin.focus();
          docWin.print();
          setTimeout(() => iframe.remove(), 5000);
        }, 250);
      }
    }
  };

  const handleApproveClick = async () => {
    if (!preview.documentId || !onApprove) return;
    setBusyAction('approve');
    try {
      await onApprove(preview.documentId);
    } finally {
      setBusyAction(null);
    }
  };

  const p = preview.placeholders;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
      <div className="bg-slate-100 rounded-2xl max-w-5xl w-full shadow-2xl border border-slate-200 max-h-[94vh] flex flex-col overflow-hidden">
        {/* Top Action Bar */}
        <div className="px-6 py-4 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">
              <FileBadge2 size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">{preview.title}</h3>
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-100 text-slate-600">
                  {preview.pageFormat === 'CR80' ? 'CR80 (85.60 × 53.98 mm)' : 'A4 Official Layout'}
                </span>
                {preview.isIssued ? (
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    OFFICIAL ISSUED
                  </span>
                ) : (
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                    DRAFT PREVIEW
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {preview.employee.name} ({p.employee_id}) • Ref: {preview.documentNumber}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {preview.documentId && (
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setViewMode('PDF')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition ${
                    viewMode === 'PDF'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileText size={12} /> PDF Preview
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('LAYOUT')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition ${
                    viewMode === 'LAYOUT'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Eye size={12} /> Visual Layout
                </button>
              </div>
            )}

            {!preview.documentId && onGenerateDraft && (
              <button
                type="button"
                disabled={generating}
                onClick={onGenerateDraft}
                className="px-3.5 py-2 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {generating ? 'Generating PDF...' : 'Generate PDF'}
              </button>
            )}

            {preview.documentId && !preview.isIssued && canApprove && onApprove && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleApproveClick}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 size={14} />
                {busyAction === 'approve' ? 'Issuing...' : 'Approve & Issue Official PDF'}
              </button>
            )}

            {(preview.documentId || onDownloadDirectPdf) && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Download size={14} />
                {busyAction === 'download' ? 'Downloading...' : 'Download PDF'}
              </button>
            )}

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Printer size={14} />
              {busyAction === 'print' ? 'Preparing...' : 'Print Document'}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Approval Notice for Unissued Letters */}
        {!preview.isIssued && (
          <div className="px-6 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center gap-2 text-xs text-amber-800 font-medium">
            <ShieldAlert size={15} className="shrink-0 text-amber-600" />
            Draft Mode: Digital signature and official company seal remain withheld until approved & issued by authorized HR/Super Admin.
          </div>
        )}

        {/* Document Visual Surface */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center">
          {pdfError && (
            <div className="w-full max-w-4xl mb-4 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
              {pdfError}
            </div>
          )}

          {viewMode === 'PDF' && preview.documentId && pdfBlobUrl ? (
            <iframe
              title={`${preview.title} PDF Preview`}
              src={pdfBlobUrl}
              className="w-full max-w-4xl h-[76vh] rounded-xl border border-slate-300 bg-white shadow-lg"
            />
          ) : (
            <div ref={printAreaRef} className="w-full flex flex-col items-center">
            {preview.pageFormat === 'CR80' ? (
              <div className="space-y-6 flex flex-col items-center">
                <div className="text-center">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Front Side & Back Side — Printable CR80 Standard (85.60 × 53.98 mm)
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* FRONT ID CARD */}
                  <div
                    className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden flex flex-col justify-between relative"
                    style={{ width: '360px', height: '227px' }}
                  >
                    <div className="bg-slate-900 px-4 py-2.5 border-b-[3px] border-cyan-500 flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-white p-1 flex items-center justify-center shrink-0">
                        {logoSrc ? (
                          <img src={logoSrc} alt="Logo" className="w-full h-full object-contain" />
                        ) : (
                          <span className="text-[10px] font-black text-slate-900">CS</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-white truncate">
                          {p.company_name}
                        </p>
                        <p className="text-[9px] text-cyan-300 font-semibold uppercase tracking-wider">
                          Official Employee Identity Card
                        </p>
                      </div>
                    </div>

                    <div className="px-4 py-3 flex items-center gap-3.5 flex-1">
                      <div className="shrink-0">
                        <EmployeeAvatar
                          userId={preview.employee.id}
                          name={preview.employee.name}
                          avatarUrl={preview.employee.avatarUrl}
                          sizeClass="w-16 h-16"
                          textClass="text-lg"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-sm font-black text-slate-900 truncate">
                          {p.employee_name}
                        </p>
                        <p className="text-[11px] font-bold text-cyan-700 truncate">
                          {p.designation}
                        </p>
                        <p className="text-[10px] text-slate-500 truncate">
                          Dept: {p.department}
                        </p>
                        <div className="pt-1 flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[10px] font-extrabold font-mono">
                            {p.employee_id}
                          </span>
                          {p.blood_group && p.blood_group !== '—' && (
                            <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-extrabold">
                              {p.blood_group}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-50 px-4 py-2 border-t border-slate-100 flex items-center justify-between text-[9px] text-slate-600 font-semibold">
                      <span>Joined: {p.joining_date}</span>
                      <span>Type: {p.employment_type}</span>
                    </div>
                  </div>

                  {/* BACK ID CARD */}
                  <div
                    className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden flex flex-col justify-between"
                    style={{ width: '360px', height: '227px' }}
                  >
                    <div className="bg-slate-900 px-4 py-2 flex items-center justify-between">
                      <span className="text-[10px] font-bold text-white uppercase tracking-wider">
                        Verification & Emergency Info
                      </span>
                      <span className="text-[9px] font-mono text-cyan-300">
                        {preview.documentNumber}
                      </span>
                    </div>

                    <div className="px-4 py-3 flex items-center gap-3 flex-1">
                      <div className="flex-1 space-y-1.5 text-[10px] text-slate-700">
                        <div>
                          <span className="font-bold text-slate-900">Work Location:</span>{' '}
                          {p.work_location}
                        </div>
                        <div>
                          <span className="font-bold text-slate-900">Mobile:</span>{' '}
                          {p.employee_phone}
                        </div>
                        <div>
                          <span className="font-bold text-slate-900">Company Support:</span>{' '}
                          {p.company_phone}
                        </div>
                        <div>
                          <span className="font-bold text-slate-900">Office Address:</span>{' '}
                          <span className="line-clamp-2">{p.company_address}</span>
                        </div>
                      </div>

                      {preview.qrDataUrl && (
                        <div className="shrink-0 p-1.5 rounded-lg border border-slate-200 bg-white">
                          <img src={preview.qrDataUrl} alt="Employee QR" className="w-20 h-20" />
                        </div>
                      )}
                    </div>

                    <div className="bg-slate-50 px-4 py-2 border-t border-slate-100 flex items-center justify-between text-[9px] text-slate-500">
                      <span className="truncate">{p.company_website || p.company_email}</span>
                      <span className="font-bold text-slate-800 shrink-0">
                        {p.authorized_signatory}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* A4 OFFICIAL LETTER SURFACE */
              <div
                className="bg-white shadow-xl border border-slate-200 rounded-xl w-full max-w-[794px] min-h-[1040px] flex flex-col justify-between relative overflow-hidden"
              >
                {!preview.isIssued && (
                  <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.06] rotate-[-30deg]">
                    <span className="text-7xl font-black tracking-widest text-slate-900">
                      DRAFT PREVIEW
                    </span>
                  </div>
                )}

                <div>
                  {/* Letterhead Header */}
                  <div className="px-10 pt-8 pb-5 border-b-2 border-cyan-600 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      {logoSrc && (
                        <img
                          src={logoSrc}
                          alt="Company Logo"
                          className="w-12 h-12 object-contain rounded-lg border border-slate-100 p-1 bg-white"
                        />
                      )}
                      <div>
                        <h2 className="text-xl font-black text-slate-900 tracking-tight">
                          {p.company_name}
                        </h2>
                        {preview.brandSummary.tagline && (
                          <p className="text-xs font-semibold text-cyan-700">
                            {preview.brandSummary.tagline}
                          </p>
                        )}
                        <p className="text-[11px] text-slate-500 mt-1 max-w-md">
                          {p.company_address}
                        </p>
                      </div>
                    </div>

                    <div className="text-right text-[11px] text-slate-600 space-y-0.5 shrink-0">
                      <p>{p.company_phone}</p>
                      <p>{p.company_email}</p>
                      {p.company_website && <p>{p.company_website}</p>}
                    </div>
                  </div>

                  {/* Metadata Strip */}
                  <div className="px-10 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Ref No: {preview.documentNumber}</span>
                    <span>Date: {p.issue_date}</span>
                  </div>

                  {/* Title & Subject */}
                  <div className="px-10 pt-7 pb-3">
                    <h1 className="text-lg font-extrabold text-center uppercase tracking-wider text-slate-900">
                      {preview.title}
                    </h1>
                    {preview.resolvedSubject && (
                      <div className="mt-4 px-4 py-2.5 rounded-lg bg-slate-50 border-l-4 border-brand-600 text-xs font-bold text-slate-800">
                        Subject: {preview.resolvedSubject}
                      </div>
                    )}
                  </div>

                  {/* Resolved Body */}
                  <div className="px-10 py-3 space-y-2">{formatParagraphs(preview.resolvedBody)}</div>

                  {/* Terms */}
                  {preview.resolvedTerms && (
                    <div className="px-10 py-4 mt-2">
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800">
                          Terms & Conditions
                        </p>
                        {formatParagraphs(preview.resolvedTerms)}
                      </div>
                    </div>
                  )}
                </div>

                {/* Authorized Signature & Company Stamp Footer */}
                <div className="px-10 pb-8 pt-6">
                  <div className="flex items-end justify-between border-t border-slate-200 pt-5">
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-slate-700">
                        For {p.company_name}
                      </p>
                      <div className="h-14 flex items-end gap-4">
                        {preview.isIssued ? (
                          <>
                            {signatureSrc && (
                              <img
                                src={signatureSrc}
                                alt="Authorized Signature"
                                className="h-12 object-contain"
                              />
                            )}
                            {stampSrc && (
                              <img
                                src={stampSrc}
                                alt="Company Stamp"
                                className="h-14 object-contain opacity-90"
                              />
                            )}
                            {!signatureSrc && !stampSrc && (
                              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                                <Stamp size={14} /> Digitally Verified & Issued
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="px-3 py-1.5 rounded border border-dashed border-amber-300 bg-amber-50 text-[11px] font-semibold text-amber-700">
                            Pending Authorized Approval
                          </div>
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-extrabold text-slate-900">
                          {p.authorized_signatory}
                        </p>
                        <p className="text-[11px] text-slate-500">{p.signatory_designation}</p>
                      </div>
                    </div>

                    <div className="text-right space-y-2">
                      <div className="h-14 w-44 border-b border-slate-300" />
                      <p className="text-[11px] font-bold text-slate-700">
                        Employee Acknowledgment ({p.employee_name})
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
