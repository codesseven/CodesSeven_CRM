import React, { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, Download, Eye, FileBadge2, Printer } from 'lucide-react';
import api from '../../services/api';
import { EmployeeGeneratedDocument } from '../../types';
import { downloadAuthenticatedPdf, printAuthenticatedPdf } from '../../utils/exportUtils';
import {
  EmployeeDocumentPreviewModal,
  PreviewRenderPayload,
} from './EmployeeDocumentPreviewModal';

export const MyIssuedDocumentsSection: React.FC = () => {
  const [docs, setDocs] = useState<EmployeeGeneratedDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewPayload, setPreviewPayload] = useState<PreviewRenderPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadMyDocs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/employee-documents/my');
      setDocs(res.data?.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load your issued HR documents');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMyDocs();
  }, [loadMyDocs]);

  const handleOpenPreview = async (docId: string) => {
    try {
      const res = await api.get<{ success: boolean; data: EmployeeGeneratedDocument }>(
        `/employee-documents/${docId}`
      );
      const doc = res.data.data;
      setPreviewPayload({
        documentId: doc.id,
        documentNumber: doc.documentNumber,
        templateKey: doc.templateKey,
        title: doc.title,
        pageFormat: doc.pageFormat,
        isIssued: doc.isIssued,
        status: doc.status,
        resolvedSubject: doc.resolvedSubject || doc.title,
        resolvedBody: doc.resolvedBody,
        resolvedTerms: doc.resolvedTerms || '',
        placeholders: doc.placeholders || {},
        qrDataUrl: doc.qrDataUrl,
        employee: {
          id: doc.employeeUser?.id || doc.employeeUserId,
          employeeId: doc.employeeUser?.employeeId,
          name: doc.employeeUser?.name || 'Employee',
          avatarUrl: doc.employeeUser?.avatarUrl,
        },
        brandSummary: doc.brandSummary || {
          name: 'CodesSeven Technologies',
          address: '',
          authorizedSignatory: 'Authorized Signatory',
          signatoryDesignation: 'Authorized Signatory',
          hasLogo: true,
          hasSignature: false,
          hasStamp: false,
        },
      });
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Unable to load preview');
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-center text-xs font-semibold text-slate-500">
        Loading your official HR documents...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
        {error}
      </div>
    );
  }

  if (docs.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <FileBadge2 size={28} className="mx-auto text-slate-300 mb-2" />
        <h3 className="text-sm font-extrabold text-slate-800">No Issued HR Documents Yet</h3>
        <p className="text-xs text-slate-500 mt-1">
          Once HR approves and issues your Offer Letter, ID Card, Salary Slips, or Certificates, they will appear here for download.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {docs.map((doc) => (
          <div
            key={doc.id}
            className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between shadow-xs"
          >
            <div>
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900">{doc.title}</h4>
                  <p className="text-[11px] font-mono text-slate-500">{doc.documentNumber}</p>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <BadgeCheck size={11} /> Issued
                </span>
              </div>
              <p className="text-xs text-slate-500 mb-3">
                Issued on {doc.issuedAt ? new Date(doc.issuedAt).toLocaleDateString('en-IN') : '—'}
                {doc.approvedBy ? ` • Signed by ${doc.approvedBy.name}` : ''}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleOpenPreview(doc.id)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
              >
                <Eye size={13} /> Preview
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadAuthenticatedPdf(
                    `/employee-documents/${doc.id}/pdf`,
                    `${doc.templateKey}-${doc.documentNumber}.pdf`,
                    'get'
                  )
                }
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-extrabold rounded-xl bg-slate-900 text-white hover:bg-slate-800"
              >
                <Download size={13} /> PDF
              </button>
              <button
                type="button"
                onClick={() => printAuthenticatedPdf(`/employee-documents/${doc.id}/pdf`, 'get')}
                className="p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
                title="Print"
              >
                <Printer size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {previewPayload && (
        <EmployeeDocumentPreviewModal
          preview={previewPayload}
          onClose={() => setPreviewPayload(null)}
        />
      )}
    </>
  );
};
