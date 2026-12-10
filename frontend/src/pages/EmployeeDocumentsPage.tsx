import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Archive,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileBadge2,
  FilePlus2,
  FileText,
  History,
  Printer,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  EmployeeDocumentPreviewData,
  EmployeeDocumentTemplate,
  EmployeeGeneratedDocument,
  HrDocExtraField,
  User,
} from '../types';
import { EmployeeAvatar } from '../components/employees/EmployeeModals';
import {
  EmployeeDocumentPreviewModal,
  PreviewRenderPayload,
} from '../components/employee-documents/EmployeeDocumentPreviewModal';
import { EmployeeQuickFormModal } from '../components/employee-documents/EmployeeQuickFormModal';
import { TemplateEditorModal } from '../components/employee-documents/TemplateEditorModal';
import {
  downloadAuthenticatedPdf,
  printAuthenticatedPdf,
} from '../utils/exportUtils';

const CATEGORY_TABS = [
  { key: 'ALL', label: 'All Templates' },
  { key: 'IDENTITY', label: 'Identity' },
  { key: 'ONBOARDING', label: 'Onboarding' },
  { key: 'INTERNSHIP', label: 'Internship' },
  { key: 'EXIT_EXPERIENCE', label: 'Exit & Experience' },
  { key: 'COMPENSATION', label: 'Compensation' },
  { key: 'COMPLIANCE', label: 'Compliance' },
];

const STATUS_BADGE: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  SUBMITTED: 'bg-amber-50 text-amber-700 border-amber-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
};

interface AuditEntry {
  id: string;
  action: string;
  entity: string;
  entityId?: string;
  createdAt: string;
  user?: { name: string; role: string; employeeId?: string } | null;
}

export const EmployeeDocumentsPage: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const [searchParams] = useSearchParams();
  const initialEmpParam = searchParams.get('employeeId') || '';

  const canCreate = hasPermission('EMPLOYEE_DOCUMENTS', 'create');
  const canEdit = hasPermission('EMPLOYEE_DOCUMENTS', 'edit');
  const canExport = hasPermission('EMPLOYEE_DOCUMENTS', 'export');
  const canManage = hasPermission('EMPLOYEE_DOCUMENTS', 'manage');
  const canManageEmployees =
    user?.role === 'SUPER_ADMIN' || hasPermission('EMPLOYEES', 'create') || hasPermission('EMPLOYEES', 'edit');

  const [activeTab, setActiveTab] = useState<'GENERATOR' | 'HISTORY' | 'TEMPLATES' | 'AUDIT'>(
    'GENERATOR'
  );
  const [employees, setEmployees] = useState<User[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(initialEmpParam);
  const [templates, setTemplates] = useState<EmployeeDocumentTemplate[]>([]);
  const [placeholders, setPlaceholders] = useState<Array<{ key: string; label: string }>>([]);
  const [historyDocs, setHistoryDocs] = useState<EmployeeGeneratedDocument[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [brandSummary, setBrandSummary] = useState<any>(null);

  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState('ALL');
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bulkGenerating, setBulkGenerating] = useState(false);
  const [lastBulkResult, setLastBulkResult] = useState<{
    employeeName: string;
    documents: EmployeeGeneratedDocument[];
    skippedTemplates: Array<{ templateKey: string; name: string }>;
  } | null>(null);

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modals
  const [previewPayload, setPreviewPayload] = useState<PreviewRenderPayload | null>(null);
  const [pendingPreviewAction, setPendingPreviewAction] = useState<{
    templateKey: string;
    extraData: Record<string, string>;
  } | null>(null);
  const [quickFormOpen, setQuickFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<User | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<EmployeeDocumentTemplate | null>(null);
  const [extraFieldsModal, setExtraFieldsModal] = useState<{
    template: EmployeeDocumentTemplate;
    action: 'PREVIEW' | 'GENERATE' | 'PDF' | 'PRINT';
    fields: HrDocExtraField[];
  } | null>(null);
  const [extraValues, setExtraValues] = useState<Record<string, string>>({});

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === selectedEmployeeId) || employees[0] || null,
    [employees, selectedEmployeeId]
  );

  const fetchEmployeesAndBrand = useCallback(async () => {
    try {
      const [empRes, brandRes] = await Promise.all([
        api.get('/users/employees', { params: { limit: 250 } }),
        api.get('/employee-documents/branding'),
      ]);
      const list: User[] = empRes.data?.data?.employees || empRes.data?.data || [];
      setEmployees(list);
      setBrandSummary(brandRes.data?.data || null);
      if (brandRes.data?.placeholders) {
        setPlaceholders(brandRes.data.placeholders);
      }

      if (list.length > 0 && !selectedEmployeeId) {
        const match = initialEmpParam
          ? list.find((e) => e.id === initialEmpParam || e.employeeId === initialEmpParam)
          : list[0];
        if (match) setSelectedEmployeeId(match.id);
      }
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to load employees or company branding',
      });
    }
  }, [initialEmpParam, selectedEmployeeId]);

  const fetchTemplates = useCallback(async () => {
    try {
      const res = await api.get('/employee-documents/templates', {
        params: {
          employeeId: selectedEmployee?.id || undefined,
          category: categoryFilter !== 'ALL' ? categoryFilter : undefined,
          search: searchQuery.trim() || undefined,
        },
      });
      setTemplates(res.data?.data || []);
      if (res.data?.placeholders) setPlaceholders(res.data.placeholders);
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to load document templates',
      });
    }
  }, [selectedEmployee?.id, categoryFilter, searchQuery]);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await api.get('/employee-documents/history', {
        params: {
          status: historyStatusFilter !== 'ALL' ? historyStatusFilter : undefined,
          search: searchQuery.trim() || undefined,
        },
      });
      setHistoryDocs(res.data?.data || []);
    } catch {
      // Ignore if filtered role has partial access
    }
  }, [historyStatusFilter, searchQuery]);

  const fetchAuditLogs = useCallback(async () => {
    try {
      const res = await api.get('/employee-documents/audit-logs');
      setAuditLogs(res.data?.data || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchEmployeesAndBrand(), fetchHistory()]).finally(() => setLoading(false));
  }, [fetchEmployeesAndBrand, fetchHistory]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  useEffect(() => {
    if (activeTab === 'AUDIT') {
      fetchAuditLogs();
    }
  }, [activeTab, fetchAuditLogs]);

  const latestDocByTemplate = useMemo(() => {
    const map = new Map<string, EmployeeGeneratedDocument>();
    if (!selectedEmployee) return map;
    for (const d of historyDocs) {
      if (d.employeeUserId === selectedEmployee.id && !d.cancelledAt && !map.has(d.templateKey)) {
        map.set(d.templateKey, d);
      }
    }
    return map;
  }, [historyDocs, selectedEmployee]);

  const handleOpenPreviewFromTemplate = async (
    tpl: EmployeeDocumentTemplate,
    extraData: Record<string, string> = {}
  ) => {
    if (!selectedEmployee) return;
    setBusyKey(`preview-${tpl.templateKey}`);
    try {
      const res = await api.post<{ success: boolean; data: EmployeeDocumentPreviewData }>(
        '/employee-documents/preview',
        {
          employeeId: selectedEmployee.id,
          templateKey: tpl.templateKey,
          extraData,
        }
      );
      const d = res.data.data;
      setPendingPreviewAction({ templateKey: tpl.templateKey, extraData });
      setPreviewPayload({
        documentNumber: 'DRAFT-PREVIEW',
        templateKey: tpl.templateKey,
        title: tpl.name,
        pageFormat: d.pageFormat,
        isIssued: false,
        resolvedSubject: d.resolvedSubject,
        resolvedBody: d.resolvedBody,
        resolvedTerms: d.resolvedTerms,
        placeholders: d.placeholders,
        qrDataUrl: d.qrDataUrl,
        employee: d.employee,
        brandSummary: d.brandSummary,
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to render preview',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDirectDownloadPdf = async (
    tpl: EmployeeDocumentTemplate,
    extraData: Record<string, string> = {}
  ) => {
    if (!selectedEmployee) {
      setBanner({ type: 'error', text: 'Select an employee first.' });
      return;
    }
    setBusyKey(`pdf-${tpl.templateKey}`);
    try {
      const existingLatest = latestDocByTemplate.get(tpl.templateKey);
      const empUpdatedAt = selectedEmployee.updatedAt
        ? new Date(selectedEmployee.updatedAt).getTime()
        : 0;
      const docCreatedAt = existingLatest
        ? new Date(existingLatest.createdAt).getTime()
        : 0;

      const empCode = selectedEmployee.employeeId || selectedEmployee.name.replace(/\s+/g, '_');
      const fallbackName = `${empCode}-${tpl.name.replace(/\s+/g, '_')}.pdf`;

      if (existingLatest && docCreatedAt >= empUpdatedAt) {
        const downloadedName = await downloadAuthenticatedPdf(
          `/employee-documents/${existingLatest.id}/pdf`,
          fallbackName,
          'get'
        );
        setBanner({
          type: 'success',
          text: `Downloaded ${downloadedName}`,
        });
      } else {
        const downloadedName = await downloadAuthenticatedPdf(
          '/employee-documents/direct-pdf',
          fallbackName,
          'post',
          {
            employeeId: selectedEmployee.id,
            templateKey: tpl.templateKey,
            extraData,
          }
        );
        await fetchHistory();
        setBanner({
          type: 'success',
          text: `Generated & downloaded ${downloadedName}`,
        });
      }
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.message || `Failed to download ${tpl.name} PDF`,
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDirectPrintPdf = async (
    tpl: EmployeeDocumentTemplate,
    extraData: Record<string, string> = {}
  ) => {
    if (!selectedEmployee) {
      setBanner({ type: 'error', text: 'Select an employee first.' });
      return;
    }
    setBusyKey(`print-${tpl.templateKey}`);
    try {
      const existingLatest = latestDocByTemplate.get(tpl.templateKey);
      const empUpdatedAt = selectedEmployee.updatedAt
        ? new Date(selectedEmployee.updatedAt).getTime()
        : 0;
      const docCreatedAt = existingLatest
        ? new Date(existingLatest.createdAt).getTime()
        : 0;

      if (existingLatest && docCreatedAt >= empUpdatedAt) {
        await printAuthenticatedPdf(`/employee-documents/${existingLatest.id}/pdf`, 'get');
      } else {
        const res = await api.post('/employee-documents/generate', {
          employeeId: selectedEmployee.id,
          templateKey: tpl.templateKey,
          extraData,
        });
        const created: EmployeeGeneratedDocument = res.data.data;
        await fetchHistory();
        await printAuthenticatedPdf(`/employee-documents/${created.id}/pdf`, 'get');
      }
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.message || err?.message || `Failed to print ${tpl.name}`,
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleGenerateSingle = async (
    tpl: EmployeeDocumentTemplate,
    extraData: Record<string, string> = {},
    postAction?: 'PDF' | 'PRINT'
  ) => {
    if (!selectedEmployee) return;
    setBusyKey(`gen-${tpl.templateKey}`);
    try {
      const res = await api.post('/employee-documents/generate', {
        employeeId: selectedEmployee.id,
        templateKey: tpl.templateKey,
        extraData,
      });
      const created: EmployeeGeneratedDocument = res.data.data;
      setBanner({
        type: 'success',
        text: res.data.message || `${tpl.name} generated in PostgreSQL history.`,
      });
      await fetchHistory();

      if (postAction === 'PDF') {
        const empCode = selectedEmployee.employeeId || selectedEmployee.name.replace(/\s+/g, '_');
        await downloadAuthenticatedPdf(
          `/employee-documents/${created.id}/pdf`,
          `${empCode}-${created.templateKey}-${created.documentNumber}.pdf`,
          'get'
        );
      } else if (postAction === 'PRINT') {
        await printAuthenticatedPdf(`/employee-documents/${created.id}/pdf`, 'get');
      }
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.message || `Failed to generate ${tpl.name}`,
      });
    } finally {
      setBusyKey(null);
    }
  };

  const triggerTemplateAction = (
    tpl: EmployeeDocumentTemplate,
    action: 'PREVIEW' | 'GENERATE' | 'PDF' | 'PRINT' | 'CUSTOM'
  ) => {
    if (!selectedEmployee) {
      setBanner({ type: 'error', text: 'Select an employee first.' });
      return;
    }

    if (action === 'CUSTOM') {
      const defaults: Record<string, string> = {};
      (tpl.extraFields || []).forEach((f) => {
        defaults[f.key] = f.defaultValue || '';
      });
      setExtraValues(defaults);
      setExtraFieldsModal({ template: tpl, action: 'PDF', fields: tpl.extraFields || [] });
      return;
    }

    // Direct 1-click actions: ZERO blocking confirmation dialogs
    if (action === 'PDF') {
      void handleDirectDownloadPdf(tpl);
      return;
    }
    if (action === 'PRINT') {
      void handleDirectPrintPdf(tpl);
      return;
    }
    if (action === 'GENERATE') {
      void handleGenerateSingle(tpl);
      return;
    }
    if (action === 'PREVIEW') {
      const existingLatest = latestDocByTemplate.get(tpl.templateKey);
      if (existingLatest) {
        void handleViewGeneratedDoc(existingLatest.id);
      } else {
        void handleOpenPreviewFromTemplate(tpl);
      }
    }
  };

  const handleBulkGenerateAndDownloadZip = async () => {
    if (!selectedEmployee) return;
    setBulkGenerating(true);
    setBanner(null);
    try {
      const response = await api.post(
        '/employee-documents/bulk-download-zip',
        { employeeId: selectedEmployee.id },
        { responseType: 'blob' }
      );

      const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
      if (contentType.includes('application/json')) {
        const text = await (response.data as Blob).text();
        const parsed = JSON.parse(text);
        throw new Error(parsed.message || 'Bulk ZIP download failed');
      }

      let zipFilename = `${selectedEmployee.employeeId || selectedEmployee.name.replace(/\s+/g, '_')}-All-HR-Documents.zip`;
      const disposition = response.headers?.['content-disposition'];
      if (disposition && disposition.indexOf('filename=') !== -1) {
        const match = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(disposition);
        if (match?.[1]) {
          zipFilename = match[1].replace(/['"]/g, '');
        }
      }

      const blob = new Blob([response.data], { type: 'application/zip' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = zipFilename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 5000);

      await fetchHistory();
      setBanner({
        type: 'success',
        text: `All eligible documents generated & downloaded (${zipFilename}). History saved in PostgreSQL.`,
      });
    } catch (err: any) {
      let msg = err?.message || 'Bulk generation & ZIP download failed';
      if (err?.response?.data instanceof Blob) {
        try {
          const parsed = JSON.parse(await err.response.data.text());
          if (parsed?.message) msg = parsed.message;
        } catch {
          // ignore
        }
      }
      setBanner({ type: 'error', text: msg });
    } finally {
      setBulkGenerating(false);
    }
  };

  const handleBulkGenerateEligible = async () => {
    await handleBulkGenerateAndDownloadZip();
  };

  const handleDownloadZip = async (docIds: string[]) => {
    if (docIds.length === 0) return;
    try {
      const res = await api.post(
        '/employee-documents/bulk/zip',
        { documentIds: docIds },
        { responseType: 'blob' }
      );
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/zip' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedEmployee?.employeeId || 'Employee'}-HR-Documents.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to download ZIP archive',
      });
    }
  };

  const handleViewGeneratedDoc = async (docId: string) => {
    try {
      const res = await api.get<{ success: boolean; data: EmployeeGeneratedDocument }>(
        `/employee-documents/${docId}`
      );
      const doc = res.data.data;
      setPendingPreviewAction(null);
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
          name: doc.employeeUser?.name || selectedEmployee?.name || 'Employee',
          avatarUrl: doc.employeeUser?.avatarUrl,
        },
        brandSummary: doc.brandSummary || {
          name: brandSummary?.name || 'CodesSeven Technologies',
          address: brandSummary?.address || '',
          authorizedSignatory: brandSummary?.authorizedPersonName || 'Authorized Signatory',
          signatoryDesignation: 'Authorized Signatory',
          hasLogo: true,
          hasSignature: Boolean(brandSummary?.hasSignature),
          hasStamp: Boolean(brandSummary?.hasStamp),
        },
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to load document preview',
      });
    }
  };

  const handleWorkflowAction = async (
    docId: string,
    action: 'submit' | 'approve' | 'reject' | 'cancel'
  ) => {
    try {
      const body =
        action === 'reject' || action === 'cancel'
          ? { reason: `${action === 'reject' ? 'Rejected' : 'Cancelled'} by ${user?.name}` }
          : {};
      const res = await api.post(`/employee-documents/${docId}/${action}`, body);
      setBanner({ type: 'success', text: res.data.message || 'Status updated' });
      await fetchHistory();
      if (previewPayload?.documentId === docId) {
        if (action === 'approve') {
          await handleViewGeneratedDoc(docId);
        } else if (action === 'cancel') {
          setPreviewPayload(null);
        }
      }
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.message || `Failed to ${action} document`,
      });
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-slate-500 font-semibold">
        Loading Smart Employee Document Generator...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 text-[11px] font-extrabold mb-1.5">
            <Sparkles size={13} /> Smart Auto-Template HR Center
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Employee Documents & HR Center
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Enter employee details once to auto-fill ID cards, offer letters, internship letters, salary slips & exit documents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canManageEmployees && (
            <button
              type="button"
              onClick={() => {
                setEditingEmployee(null);
                setQuickFormOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold rounded-xl bg-white border border-slate-200 text-slate-800 hover:bg-slate-50 shadow-xs"
            >
              <UserPlus size={15} className="text-brand-600" />
              Quick Register Employee
            </button>
          )}

          {(canCreate || canExport) && selectedEmployee && (
            <button
              type="button"
              disabled={bulkGenerating}
              onClick={handleBulkGenerateEligible}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold rounded-xl bg-brand-600 text-white hover:bg-brand-700 shadow-sm disabled:opacity-60"
            >
              <Archive size={15} />
              {bulkGenerating ? 'Generating & Packaging ZIP...' : 'Download All Documents (ZIP)'}
            </button>
          )}
        </div>
      </div>

      {/* Alert Banner */}
      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{banner.text}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100">
            <X size={15} />
          </button>
        </div>
      )}

      {/* Bulk Generation Result Banner */}
      {lastBulkResult && (
        <div className="p-4 rounded-2xl bg-slate-900 text-white flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-extrabold">
              Generated {lastBulkResult.documents.length} Eligible Documents for {lastBulkResult.employeeName}
            </p>
            <p className="text-xs text-slate-300">
              {lastBulkResult.skippedTemplates.length > 0
                ? `Automatically skipped ${lastBulkResult.skippedTemplates.length} inapplicable template(s) (e.g. ${lastBulkResult.skippedTemplates
                    .slice(0, 3)
                    .map((s) => s.name)
                    .join(', ')})`
                : 'All active templates applied.'}
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleDownloadZip(lastBulkResult.documents.map((d) => d.id))}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-extrabold rounded-xl bg-cyan-500 text-slate-950 hover:bg-cyan-400"
            >
              <Download size={15} /> Download ZIP Package ({lastBulkResult.documents.length} PDFs)
            </button>
            <button
              type="button"
              onClick={() => setLastBulkResult(null)}
              className="p-2 text-slate-400 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        {[
          { key: 'GENERATOR', label: 'One-Click Document Generator', icon: FilePlus2 },
          {
            key: 'HISTORY',
            label: `Document History & Approvals (${historyDocs.length})`,
            icon: History,
          },
          ...(canManage
            ? [{ key: 'TEMPLATES', label: `Template Editor (${templates.length})`, icon: Settings2 }]
            : []),
          { key: 'AUDIT', label: 'HR Audit Trail', icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as any)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-extrabold rounded-xl transition ${
                active
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon size={14} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Selected Employee Context Bar (shown on Generator tab) */}
      {activeTab === 'GENERATOR' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-4">
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                Step 1 — Select Employee from Directory
              </label>
              <select
                value={selectedEmployee?.id || ''}
                onChange={(e) => {
                  setSelectedEmployeeId(e.target.value);
                  setLastBulkResult(null);
                }}
                className="w-full px-3.5 py-2.5 text-xs font-bold border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:border-brand-500"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.employeeId || emp.role}) —{' '}
                    {emp.employeeProfile?.employmentType || 'FULL_TIME'}
                  </option>
                ))}
              </select>
            </div>

            {selectedEmployee && (
              <div className="lg:col-span-8 flex flex-wrap items-center justify-between gap-4 bg-slate-50 rounded-xl p-3.5 border border-slate-200/80">
                <div className="flex items-center gap-3.5 min-w-0">
                  <EmployeeAvatar
                    userId={selectedEmployee.id}
                    name={selectedEmployee.name}
                    avatarUrl={selectedEmployee.avatarUrl}
                    sizeClass="w-11 h-11"
                    textClass="text-sm"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-black text-slate-900 truncate">
                        {selectedEmployee.name}
                      </h2>
                      <span className="px-2 py-0.5 text-[10px] font-mono font-extrabold rounded bg-slate-900 text-white">
                        {selectedEmployee.employeeId || 'NO-ID'}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-cyan-100 text-cyan-800">
                        {selectedEmployee.employeeProfile?.employmentType || 'FULL_TIME'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 truncate">
                      {selectedEmployee.employeeProfile?.designation || selectedEmployee.designation || 'Staff'}{' '}
                      • {selectedEmployee.employeeProfile?.department || selectedEmployee.department || 'General'}
                      {selectedEmployee.employeeProfile?.monthlySalary
                        ? ` • ₹${Number(selectedEmployee.employeeProfile.monthlySalary).toLocaleString('en-IN')}/mo`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canManageEmployees && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingEmployee(selectedEmployee);
                        setQuickFormOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                    >
                      <Edit3 size={13} /> Edit Profile Info
                    </button>
                  )}
                  <Link
                    to={`/employees/${selectedEmployee.employeeId || selectedEmployee.id}`}
                    className="px-3 py-1.5 text-xs font-bold rounded-lg bg-white border border-slate-200 text-brand-700 hover:bg-brand-50"
                  >
                    Open Full Profile
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Search + Category Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_TABS.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setCategoryFilter(cat.key)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
                    categoryFilter === cat.key
                      ? 'bg-brand-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Offer, ID Card, Experience..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: ONE-CLICK GENERATOR GRID */}
      {activeTab === 'GENERATOR' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {templates.map((tpl) => {
            const latestDoc = latestDocByTemplate.get(tpl.templateKey);
            const eligible = tpl.eligible !== false;
            const isCr80 = tpl.pageFormat === 'CR80';

            return (
              <div
                key={tpl.id}
                className={`bg-white rounded-2xl border p-5 flex flex-col justify-between transition ${
                  eligible
                    ? 'border-slate-200 shadow-xs hover:border-brand-300'
                    : 'border-slate-200/70 bg-slate-50/70 opacity-85'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isCr80
                            ? 'bg-cyan-50 text-cyan-700'
                            : 'bg-brand-50 text-brand-700'
                        }`}
                      >
                        {isCr80 ? <CreditCard size={18} /> : <FileText size={18} />}
                      </div>
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900 leading-snug">
                          {tpl.name}
                        </h3>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {tpl.category.replace('_', ' ')} • {tpl.pageFormat}
                        </span>
                      </div>
                    </div>

                    {eligible ? (
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Eligible
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-200 text-slate-600">
                        {(tpl.applicableTypes || []).join(', ')}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed mb-3">
                    {tpl.description || 'Auto-populated official HR template.'}
                  </p>

                  {latestDoc && (
                    <div className="mb-3 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-[11px]">
                      <span className="font-mono font-bold text-slate-700">
                        {latestDoc.documentNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          STATUS_BADGE[latestDoc.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {latestDoc.isIssued ? 'ISSUED' : latestDoc.status}
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                  {canCreate && (
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => triggerTemplateAction(tpl, 'GENERATE')}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-extrabold rounded-xl bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50"
                    >
                      <FileBadge2 size={13} />
                      {busyKey === `gen-${tpl.templateKey}` ? 'Generating...' : 'Generate PDF'}
                    </button>
                  )}

                  {(canCreate || canExport) && (
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => triggerTemplateAction(tpl, 'PDF')}
                      title="Direct PDF Download"
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-extrabold rounded-xl bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Download size={13} />
                      {busyKey === `pdf-${tpl.templateKey}` ? 'Downloading...' : 'Download PDF'}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => triggerTemplateAction(tpl, 'PREVIEW')}
                    title="Preview PDF"
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-bold rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                  >
                    <Eye size={13} /> Preview
                  </button>

                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => triggerTemplateAction(tpl, 'PRINT')}
                    title="Print Document"
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-bold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Printer size={13} /> Print
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: DOCUMENT HISTORY & APPROVAL QUEUE */}
      {activeTab === 'HISTORY' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {['ALL', 'DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setHistoryStatusFilter(st)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg ${
                    historyStatusFilter === st
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {selectedDocIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleDownloadZip(selectedDocIds)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold rounded-xl bg-brand-600 text-white hover:bg-brand-700"
                >
                  <Download size={14} /> Download ZIP ({selectedDocIds.length})
                </button>
              )}
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search doc ref / employee..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                  <th className="py-3 px-4 w-8">
                    <input
                      type="checkbox"
                      checked={
                        historyDocs.length > 0 &&
                        selectedDocIds.length === historyDocs.filter((d) => !d.cancelledAt).length
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedDocIds(historyDocs.filter((d) => !d.cancelledAt).map((d) => d.id));
                        } else {
                          setSelectedDocIds([]);
                        }
                      }}
                    />
                  </th>
                  <th className="py-3 px-4">Ref No.</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Document</th>
                  <th className="py-3 px-4">State</th>
                  <th className="py-3 px-4">Generated / Issued</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {historyDocs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400 font-semibold">
                      No employee documents found matching current filters.
                    </td>
                  </tr>
                ) : (
                  historyDocs.map((doc) => {
                    const isCancelled = Boolean(doc.cancelledAt);
                    return (
                      <tr key={doc.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          {!isCancelled && (
                            <input
                              type="checkbox"
                              checked={selectedDocIds.includes(doc.id)}
                              onChange={(e) =>
                                setSelectedDocIds((prev) =>
                                  e.target.checked
                                    ? [...prev, doc.id]
                                    : prev.filter((x) => x !== doc.id)
                                )
                              }
                            />
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-slate-800">
                          {doc.documentNumber}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">
                            {doc.employeeUser?.name || 'Employee'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {doc.employeeUser?.employeeId || ''}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-800">{doc.title}</div>
                          <div className="text-[10px] text-slate-400">
                            {doc.pageFormat} • {doc.category}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {isCancelled ? (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-200 text-slate-700">
                              CANCELLED
                            </span>
                          ) : doc.isIssued ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <BadgeCheck size={12} /> ISSUED
                            </span>
                          ) : (
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                                STATUS_BADGE[doc.status] || 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {doc.status}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          <div>{new Date(doc.createdAt).toLocaleDateString('en-IN')}</div>
                          {doc.approvedBy && (
                            <div className="text-[10px] text-emerald-700 font-semibold">
                              Signed: {doc.approvedBy.name}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleViewGeneratedDoc(doc.id)}
                              title="Preview"
                              className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                            >
                              <Eye size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                downloadAuthenticatedPdf(
                                  `/employee-documents/${doc.id}/pdf`,
                                  `${doc.employeeUser?.employeeId || 'EMP'}-${doc.templateKey}-${doc.documentNumber}.pdf`,
                                  'get'
                                ).catch((err) =>
                                  setBanner({ type: 'error', text: err?.message || 'PDF download failed' })
                                )
                              }
                              title="Download PDF"
                              className="p-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800"
                            >
                              <Download size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                printAuthenticatedPdf(`/employee-documents/${doc.id}/pdf`, 'get').catch(
                                  (err) =>
                                    setBanner({ type: 'error', text: err?.message || 'Print failed' })
                                )
                              }
                              title="Print"
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                            >
                              <Printer size={14} />
                            </button>

                            {!isCancelled && !doc.isIssued && (canCreate || canEdit) && doc.status === 'DRAFT' && (
                              <button
                                type="button"
                                onClick={() => handleWorkflowAction(doc.id, 'submit')}
                                title="Submit for Approval"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-bold hover:bg-amber-100"
                              >
                                <Send size={12} /> Submit
                              </button>
                            )}

                            {!isCancelled && !doc.isIssued && canManage && (
                              <button
                                type="button"
                                onClick={() => handleWorkflowAction(doc.id, 'approve')}
                                title="Approve & Issue Official PDF"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700"
                              >
                                <CheckCircle2 size={12} /> Approve & Issue
                              </button>
                            )}

                            {!isCancelled && canManage && (
                              <button
                                type="button"
                                onClick={() => handleWorkflowAction(doc.id, 'cancel')}
                                title="Cancel Document"
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                              >
                                <XCircle size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: TEMPLATE EDITOR (Super Admin / Authorized HR) */}
      {activeTab === 'TEMPLATES' && canManage && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Building2 size={20} className="text-brand-600" />
              <div>
                <p className="text-xs font-extrabold text-slate-900">
                  Company Branding Source: {brandSummary?.name || 'CodesSeven Technologies'}
                </p>
                <p className="text-[11px] text-slate-500">
                  Logo, Authorized Signature, and Company Stamp are automatically fetched from System Configuration & Backup Center.
                </p>
              </div>
            </div>
            <Link
              to="/settings?tab=branding"
              className="px-3.5 py-2 text-xs font-bold rounded-xl bg-slate-900 text-white hover:bg-slate-800"
            >
              Manage Logo, Signature & Stamp
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                  <th className="py-3 px-4">Template Name</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Format</th>
                  <th className="py-3 px-4">Applicable To</th>
                  <th className="py-3 px-4">Approval</th>
                  <th className="py-3 px-4 text-right">Customize</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {templates.map((tpl) => (
                  <tr key={tpl.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-extrabold text-slate-900">{tpl.name}</div>
                      <div className="text-[10px] font-mono text-slate-400">{tpl.templateKey}</div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-600">{tpl.category}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-mono font-bold text-[10px]">
                        {tpl.pageFormat}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {(tpl.applicableTypes || ['ALL']).join(', ')}
                    </td>
                    <td className="py-3 px-4">
                      {tpl.requiresApproval ? (
                        <span className="text-amber-700 font-bold">Required</span>
                      ) : (
                        <span className="text-slate-500">Optional</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setEditingTemplate(tpl)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100"
                      >
                        <Edit3 size={13} /> Edit & Sample Preview
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: HR DOCUMENT AUDIT LOG */}
      {activeTab === 'AUDIT' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Entity / Ref</th>
                <th className="py-3 px-4">Performed By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-slate-400">
                    No HR document audit events logged yet.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock size={12} /> {new Date(log.createdAt).toLocaleString('en-IN')}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-800">{log.action}</td>
                    <td className="py-3 px-4 font-mono text-brand-700">
                      {log.entityId || log.entity}
                    </td>
                    <td className="py-3 px-4">
                      {log.user ? `${log.user.name} (${log.user.role})` : 'System'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* MISSING EXTRA FIELDS MODAL (ONLY ASKS WHAT IS NOT ALREADY IN PROFILE) */}
      {extraFieldsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Document Details: {extraFieldsModal.template.name}
                </h3>
                <p className="text-xs text-slate-500">
                  All existing employee info is already mapped. Fill only these document-specific fields:
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExtraFieldsModal(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3">
              {extraFieldsModal.fields.map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {field.label}
                  </label>
                  {field.type === 'textarea' ? (
                    <textarea
                      rows={3}
                      value={extraValues[field.key] || ''}
                      onChange={(e) =>
                        setExtraValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      placeholder={field.placeholder || ''}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                    />
                  ) : (
                    <input
                      type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                      value={extraValues[field.key] || ''}
                      onChange={(e) =>
                        setExtraValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      placeholder={field.placeholder || ''}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const modal = extraFieldsModal;
                  setExtraFieldsModal(null);
                  handleOpenPreviewFromTemplate(modal.template, extraValues);
                }}
                className="px-3.5 py-2 text-xs font-bold rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
              >
                Preview First
              </button>
              <button
                type="button"
                onClick={() => {
                  const modal = extraFieldsModal;
                  setExtraFieldsModal(null);
                  handleGenerateSingle(
                    modal.template,
                    extraValues,
                    modal.action === 'PDF'
                      ? 'PDF'
                      : modal.action === 'PRINT'
                        ? 'PRINT'
                        : undefined
                  );
                }}
                className="px-4 py-2 text-xs font-extrabold rounded-xl bg-brand-600 text-white hover:bg-brand-700"
              >
                Continue & Generate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PREVIEW MODAL */}
      {previewPayload && (
        <EmployeeDocumentPreviewModal
          preview={previewPayload}
          onClose={() => setPreviewPayload(null)}
          canApprove={canManage}
          onApprove={(docId) => handleWorkflowAction(docId, 'approve')}
          generating={busyKey !== null}
          onDownloadDirectPdf={
            pendingPreviewAction
              ? async () => {
                  const tpl = templates.find((t) => t.templateKey === pendingPreviewAction.templateKey);
                  if (tpl) {
                    await handleDirectDownloadPdf(tpl, pendingPreviewAction.extraData);
                  }
                }
              : undefined
          }
          onGenerateDraft={
            pendingPreviewAction
              ? async () => {
                  const tpl = templates.find((t) => t.templateKey === pendingPreviewAction.templateKey);
                  if (tpl) {
                    await handleGenerateSingle(tpl, pendingPreviewAction.extraData);
                  }
                }
              : undefined
          }
        />
      )}

      {/* QUICK REGISTRATION / EDIT FORM MODAL */}
      {quickFormOpen && (
        <EmployeeQuickFormModal
          employee={editingEmployee}
          managers={employees}
          brandSummary={brandSummary}
          onClose={() => {
            setQuickFormOpen(false);
            setEditingEmployee(null);
          }}
          onSuccess={async (savedEmp, message) => {
            setBanner({ type: 'success', text: message });
            await fetchEmployeesAndBrand();
            setSelectedEmployeeId(savedEmp.id);
          }}
          onError={(msg) => setBanner({ type: 'error', text: msg })}
        />
      )}

      {/* TEMPLATE EDITOR MODAL */}
      {editingTemplate && (
        <TemplateEditorModal
          template={editingTemplate}
          placeholders={placeholders}
          selectedEmployeeId={selectedEmployee?.id}
          onClose={() => setEditingTemplate(null)}
          onSaved={async (_updated, msg) => {
            setBanner({ type: 'success', text: msg });
            await fetchTemplates();
          }}
          onError={(msg) => setBanner({ type: 'error', text: msg })}
        />
      )}
    </div>
  );
};
