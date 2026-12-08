import React, { useCallback, useEffect, useState } from 'react';
import {
  X,
  FolderKanban,
  Flag,
  Users,
  CheckSquare,
  FileText,
  IndianRupee,
  Activity,
  Calendar,
  Download,
  FileSpreadsheet,
  Plus,
  Edit3,
  Trash2,
  Eye,
  Upload,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Building2,
  Phone,
  Mail,
  ShieldCheck,
  Clock,
  Send,
} from 'lucide-react';
import api from '../../services/api';
import { Project, ProjectMilestone, ProjectStatus, Role, Task } from '../../types';
import { ProjectGanttCalendar } from './ProjectGanttCalendar';
import { CreateEditTaskModal, ViewTaskModal } from '../tasks/TaskModals';
import { downloadAuthenticatedPdf } from '../../utils/exportUtils';

interface StaffOption {
  id: string;
  name: string;
  employeeId?: string;
  email?: string;
  role: Role;
}

interface ProjectWorkspaceModalProps {
  projectId: string;
  currentUserId?: string;
  userRole?: Role;
  staffList: StaffOption[];
  projectsList: Array<{ id: string; projectId: string; title: string; status: string }>;
  onClose: () => void;
  onProjectUpdated: () => void;
  onEditProjectDetails: (project: Project) => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

type WorkspaceTab =
  | 'OVERVIEW'
  | 'MILESTONES'
  | 'GANTT'
  | 'TEAM'
  | 'TASKS'
  | 'DOCUMENTS'
  | 'BUDGET'
  | 'ACTIVITY';

const PROJECT_ROLES = [
  'Developer',
  'UI/UX Designer',
  'QA Tester',
  'Tech Lead',
  'DevOps Engineer',
  'Business Analyst',
  'Team Member',
];

const DOC_CATEGORIES = ['SPEC', 'DESIGN', 'CONTRACT', 'PROPOSAL', 'ASSET', 'OTHER'];
const EXPENSE_CATEGORIES = ['DEVELOPMENT', 'DESIGN', 'INFRASTRUCTURE', 'TESTING', 'MARKETING', 'OTHER'];

const STATUS_BADGE: Record<string, string> = {
  PLANNING: 'bg-slate-100 text-slate-700 border-slate-200',
  IN_PROGRESS: 'bg-blue-50 text-blue-700 border-blue-200',
  TESTING: 'bg-amber-50 text-amber-700 border-amber-200',
  IN_REVIEW: 'bg-purple-50 text-purple-700 border-purple-200',
  ON_HOLD: 'bg-orange-50 text-orange-700 border-orange-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
};

const getInitials = (name?: string) => {
  if (!name) return 'U';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
};

const fmtCurrency = (amt: number) => `₹${Number(amt || 0).toLocaleString('en-IN')}`;
const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Not set';

export const ProjectWorkspaceModal: React.FC<ProjectWorkspaceModalProps> = ({
  projectId,
  currentUserId,
  userRole,
  staffList,
  projectsList,
  onClose,
  onProjectUpdated,
  onEditProjectDetails,
  onToast,
}) => {
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('OVERVIEW');

  // Report & Status Busy states
  const [exporting, setExporting] = useState<'PDF' | 'EXCEL' | null>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  // Milestone form modal
  const [showMilestoneForm, setShowMilestoneForm] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<ProjectMilestone | null>(null);
  const [msForm, setMsForm] = useState({
    title: '',
    description: '',
    startDate: '',
    dueDate: '',
    status: 'PENDING',
    progressPercent: 0,
    remarks: '',
    dependsOnMilestoneId: '',
    assigneeIds: [] as string[],
  });

  // Team management state
  const [editingTeam, setEditingTeam] = useState(false);
  const [teamManagerId, setTeamManagerId] = useState('');
  const [teamMembersDraft, setTeamMembersDraft] = useState<
    Array<{ userId: string; role: string; responsibility: string }>
  >([]);
  const [newMemberUserId, setNewMemberUserId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState('Developer');
  const [newMemberResp, setNewMemberResp] = useState('');
  const [savingTeam, setSavingTeam] = useState(false);

  // Tasks integration modals
  const [showCreateTaskModal, setShowCreateTaskModal] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [viewingTaskId, setViewingTaskId] = useState<string | null>(null);

  // Documents upload / preview / delete
  const [docFiles, setDocFiles] = useState<File[]>([]);
  const [docCategory, setDocCategory] = useState('SPEC');
  const [docTitle, setDocTitle] = useState('');
  const [docClientVisible, setDocClientVisible] = useState(false);
  const [uploadingDocs, setUploadingDocs] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{ title: string; mimeType: string; url: string } | null>(null);

  // Budget expense form
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    title: '',
    category: 'DEVELOPMENT',
    amount: '',
    expenseDate: new Date().toISOString().split('T')[0],
    notes: '',
  });
  const [savingExpense, setSavingExpense] = useState(false);

  // Activity note form
  const [activityForm, setActivityForm] = useState({
    type: 'PROGRESS_UPDATED',
    summary: '',
    details: '',
  });
  const [savingActivity, setSavingActivity] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/projects/${projectId}`);
      const data: Project = res.data.data;
      setProject(data);
      setTeamManagerId(data.managerId || data.manager?.id || '');
      setTeamMembersDraft(
        (data.members || []).map((m) => ({
          userId: m.userId,
          role: m.role || 'Developer',
          responsibility: m.responsibility || '',
        }))
      );
    } catch (err: any) {
      onToast('error', err.response?.data?.message || 'Failed to load project workspace');
    } finally {
      setLoading(false);
    }
  }, [projectId, onToast]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    return () => {
      if (previewDoc?.url) window.URL.revokeObjectURL(previewDoc.url);
    };
  }, [previewDoc]);

  const canManage = Boolean(
    project?.permissions?.canManageProject ||
      userRole === 'SUPER_ADMIN' ||
      userRole === 'ADMIN' ||
      project?.managerId === currentUserId
  );
  const canChangeManager = Boolean(
    project?.permissions?.canChangeManager || userRole === 'SUPER_ADMIN' || userRole === 'ADMIN'
  );

  const handleStatusChange = async (newStatus: ProjectStatus) => {
    if (!project || statusUpdating) return;
    setStatusUpdating(true);
    try {
      await api.put(`/projects/${project.id}`, { status: newStatus });
      onToast('success', `Project status updated to ${newStatus.replace(/_/g, ' ')}`);
      await loadWorkspace();
      onProjectUpdated();
    } catch (err: any) {
      onToast('error', err.response?.data?.message || 'Failed to update project status');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleExportPDF = async () => {
    if (!project) return;
    setExporting('PDF');
    try {
      await downloadAuthenticatedPdf(
        `/projects/${project.id}/report/pdf`,
        `${project.projectId}-Delivery-Report.pdf`,
        'get'
      );
      onToast('success', 'Project Delivery PDF report downloaded');
    } catch (err: any) {
      onToast('error', err.message || 'Failed to download PDF report');
    } finally {
      setExporting(null);
    }
  };

  const handleExportExcel = async () => {
    if (!project) return;
    setExporting('EXCEL');
    try {
      const response = await api.get(`/projects/${project.id}/report/excel`, {
        responseType: 'blob',
      });
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${project.projectId}-Delivery-Report.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      onToast('success', 'Project Delivery Excel report downloaded');
    } catch (err: any) {
      onToast('error', err.response?.data?.message || 'Failed to export Excel report');
    } finally {
      setExporting(null);
    }
  };

  // Milestone Handlers
  const openMilestoneForm = (m?: ProjectMilestone) => {
    if (m) {
      setEditingMilestone(m);
      setMsForm({
        title: m.title,
        description: m.description || '',
        startDate: m.startDate ? m.startDate.split('T')[0] : '',
        dueDate: m.dueDate ? m.dueDate.split('T')[0] : '',
        status: m.status || 'PENDING',
        progressPercent: Number(m.progressPercent || 0),
        remarks: m.remarks || '',
        dependsOnMilestoneId: m.dependsOnMilestoneId || '',
        assigneeIds: (m.assignees || []).map((a) => a.userId),
      });
    } else {
      setEditingMilestone(null);
      setMsForm({
        title: '',
        description: '',
        startDate: new Date().toISOString().split('T')[0],
        dueDate: '',
        status: 'PENDING',
        progressPercent: 0,
        remarks: '',
        dependsOnMilestoneId: '',
        assigneeIds: [],
      });
    }
    setShowMilestoneForm(true);
  };

  const handleSaveMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !msForm.title.trim()) return;
    try {
      const payload = {
        ...msForm,
        title: msForm.title.trim(),
        startDate: msForm.startDate || null,
        dueDate: msForm.dueDate || null,
        dependsOnMilestoneId: msForm.dependsOnMilestoneId || null,
        progressPercent: Number(msForm.progressPercent || 0),
      };
      if (editingMilestone) {
        await api.put(`/projects/milestones/${editingMilestone.id}`, payload);
        onToast('success', 'Milestone updated successfully');
      } else {
        await api.post(`/projects/${project.id}/milestones`, payload);
        onToast('success', 'Milestone created successfully');
      }
      setShowMilestoneForm(false);
      await loadWorkspace();
      onProjectUpdated();
    } catch (err: any) {
      onToast('error', err.response?.data?.message || 'Failed to save milestone');
    }
  };

  const handleDeleteMilestone = async (milestoneId: string, title: string) => {
    if (!window.confirm(`Delete milestone "${title}"?`)) return;
    try {
      await api.delete(`/projects/milestones/${milestoneId}`);
      onToast('success', 'Milestone deleted');
      await loadWorkspace();
      onProjectUpdated();
    } catch (err: any) {
      onToast('error', err.response?.data?.message || 'Failed to delete milestone');
    }
  };

  // Team Handlers
  const handleAddDraftMember = () => {
    if (!newMemberUserId) return;
    if (teamMembersDraft.some((m) => m.userId === newMemberUserId)) {
      onToast('error', 'Employee is already added to this project team');
      return;
    }
    setTeamMembersDraft((prev) => [
      ...prev,
      { userId: newMemberUserId, role: newMemberRole, responsibility: newMemberResp.trim() },
    ]);
    setNewMemberUserId('');
    setNewMemberResp('');
  };

  const handleSaveTeam = async () => {
    if (!project) return;
    setSavingTeam(true);
    try {
      await api.patch(`/projects/${project.id}/team`, {
        managerId: canChangeManager ? teamManagerId : undefined,
        members: teamMembersDraft,
      });
      onToast('success', 'Project team and roles updated');
      setEditingTeam(false);
      await loadWorkspace();
      onProjectUpdated();
    } catch (err: any) {
      onToast('error', err.response?.data?.message || 'Failed to update team');
    } finally {
      setSavingTeam(false);
    }
  };

  // Document Handlers
  const handleUploadDocuments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || docFiles.length === 0) return;
    setUploadingDocs(true);
    try {
      const fd = new FormData();
      docFiles.forEach((f) => fd.append('files', f));
      fd.append('category', docCategory);
      if (docTitle.trim()) fd.append('title', docTitle.trim());
      fd.append('isClientVisible', String(docClientVisible));

      await api.post(`/projects/${project.id}/documents`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      onToast('success', `${docFiles.length} document(s) uploaded`);
      setDocFiles([]);
      setDocTitle('');
      await loadWorkspace();
      onProjectUpdated();
    } catch (err: any) {
      onToast('error', err.response?.data?.message || 'Failed to upload document');
    } finally {
      setUploadingDocs(false);
    }
  };

  const handleDocumentAccess = async (docId: string, fileName: string, mimeType: string, preview: boolean) => {
    if (!project) return;
    try {
      const response = await api.get(`/projects/${project.id}/documents/${docId}?preview=${preview}`, {
        responseType: 'blob',
      });
      const blob = new Blob([response.data], { type: mimeType || 'application/octet-stream' });
      const blobUrl = window.URL.createObjectURL(blob);
      if (preview) {
        if (previewDoc?.url) window.URL.revokeObjectURL(previewDoc.url);
        setPreviewDoc({ title: fileName, mimeType, url: blobUrl });
      } else {
        const link = document.createElement('a');
        link.href = blobUrl;
        link.setAttribute('download', fileName);
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1500);
      }
    } catch (err: any) {
      onToast('error', err.response?.data?.message || 'Unable to access protected document');
    }
  };

  const handleDeleteDocument = async (docId: string, fileName: string) => {
    if (!project) return;
    if (!window.confirm(`Permanently delete project document "${fileName}"?`)) return;
    try {
      await api.delete(`/projects/${project.id}/documents/${docId}`);
      onToast('success', 'Project document removed');
      await loadWorkspace();
      onProjectUpdated();
    } catch (err: any) {
      onToast('error', err.response?.data?.message || 'Failed to delete document');
    }
  };

  // Expense Handlers
  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSavingExpense(true);
    try {
      await api.post(`/projects/${project.id}/expenses`, expenseForm);
      onToast('success', 'Project expense recorded');
      setShowExpenseForm(false);
      setExpenseForm({
        title: '',
        category: 'DEVELOPMENT',
        amount: '',
        expenseDate: new Date().toISOString().split('T')[0],
        notes: '',
      });
      await loadWorkspace();
      onProjectUpdated();
    } catch (err: any) {
      onToast('error', err.response?.data?.message || 'Failed to add expense');
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDeleteExpense = async (expenseId: string, title: string) => {
    if (!window.confirm(`Remove expense record "${title}"?`)) return;
    try {
      await api.delete(`/projects/expenses/${expenseId}`);
      onToast('success', 'Expense deleted');
      await loadWorkspace();
      onProjectUpdated();
    } catch (err: any) {
      onToast('error', err.response?.data?.message || 'Failed to delete expense');
    }
  };

  // Activity Log Handler
  const handleAddActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !activityForm.summary.trim()) return;
    setSavingActivity(true);
    try {
      await api.post(`/projects/${project.id}/activities`, activityForm);
      onToast('success', 'Activity logged to timeline');
      setActivityForm({ type: 'PROGRESS_UPDATED', summary: '', details: '' });
      await loadWorkspace();
    } catch (err: any) {
      onToast('error', err.response?.data?.message || 'Failed to add activity');
    } finally {
      setSavingActivity(false);
    }
  };

  if (loading || !project) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 p-10 text-center max-w-md w-full">
          <div className="w-8 h-8 border-2 border-brand-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-600">Loading Project Workspace...</p>
        </div>
      </div>
    );
  }

  const metrics = project.metrics;
  const budgetSummary = project.budgetSummary;

  const tabs: Array<{ key: WorkspaceTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { key: 'OVERVIEW', label: 'Overview', icon: <FolderKanban className="w-3.5 h-3.5" /> },
    { key: 'MILESTONES', label: 'Milestones', icon: <Flag className="w-3.5 h-3.5" />, badge: project.milestones?.length || 0 },
    { key: 'GANTT', label: 'Gantt & Calendar', icon: <Calendar className="w-3.5 h-3.5" /> },
    { key: 'TEAM', label: 'Team & Workload', icon: <Users className="w-3.5 h-3.5" />, badge: project.employeePerformance?.length || 0 },
    { key: 'TASKS', label: 'Tasks', icon: <CheckSquare className="w-3.5 h-3.5" />, badge: project.tasks?.length || 0 },
    { key: 'DOCUMENTS', label: 'Documents', icon: <FileText className="w-3.5 h-3.5" />, badge: project.documents?.length || 0 },
    { key: 'BUDGET', label: 'Budget & Finance', icon: <IndianRupee className="w-3.5 h-3.5" /> },
    { key: 'ACTIVITY', label: 'Activity & Reports', icon: <Activity className="w-3.5 h-3.5" />, badge: project.activities?.length || 0 },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Workspace Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-brand-600/30 text-brand-300 border border-brand-500/40">
                {project.projectId}
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                  STATUS_BADGE[project.status] || STATUS_BADGE.PLANNING
                }`}
              >
                {project.status === 'TESTING' ? 'IN REVIEW' : project.status.replace(/_/g, ' ')}
              </span>
              {project.isOverdue && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">
                  <AlertTriangle className="w-3 h-3" /> DELAYED / OVERDUE
                </span>
              )}
              <span className="text-xs text-slate-300 flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-slate-400" /> {project.client?.companyName}
              </span>
            </div>
            <h2 className="text-lg font-extrabold truncate">{project.title}</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <select
                value={project.status}
                disabled={statusUpdating}
                onChange={(e) => handleStatusChange(e.target.value as ProjectStatus)}
                className="px-2.5 py-1.5 text-xs font-bold rounded-lg bg-slate-800 text-white border border-slate-700 focus:outline-none"
                title="Quick Status Transition"
              >
                <option value="PLANNING">Planning</option>
                <option value="IN_PROGRESS">Active (In Progress)</option>
                <option value="IN_REVIEW">In Review</option>
                <option value="TESTING">Testing / QA</option>
                <option value="ON_HOLD">On Hold</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            )}
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={exporting !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100 border border-slate-700"
            >
              <Download className="w-3.5 h-3.5 text-rose-400" />
              {exporting === 'PDF' ? 'Exporting...' : 'PDF Report'}
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exporting !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100 border border-slate-700"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              {exporting === 'EXCEL' ? 'Exporting...' : 'Excel Report'}
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => onEditProjectDetails(project)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-xs font-bold text-white"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tab Bar */}
        <div className="px-5 bg-slate-50 border-b border-slate-200 flex items-center gap-1 overflow-x-auto shrink-0">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 transition ${
                activeTab === tab.key
                  ? 'border-brand-600 text-brand-700 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-200/80 text-slate-700">
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-white">
          {/* 1. OVERVIEW */}
          {activeTab === 'OVERVIEW' && (
            <div className="space-y-5">
              {/* Top Metric Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Overall Progress</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">
                    {metrics?.overallProgress ?? project.progressPercent}%
                  </p>
                  <div className="w-full h-2 rounded-full bg-slate-200 mt-2 overflow-hidden">
                    <div
                      className="h-full bg-brand-600 rounded-full"
                      style={{ width: `${metrics?.overallProgress ?? project.progressPercent}%` }}
                    />
                  </div>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Milestones</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">
                    {metrics?.milestonesCompleted || 0}/{metrics?.milestonesTotal || 0}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {metrics?.milestonesOverdue ? (
                      <span className="text-rose-600 font-bold">{metrics.milestonesOverdue} overdue</span>
                    ) : (
                      'On schedule'
                    )}
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Deliverable Tasks</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">
                    {metrics?.tasksCompleted || 0}/{metrics?.tasksTotal || 0}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {metrics?.tasksPending || 0} pending •{' '}
                    <span className={metrics?.tasksOverdue ? 'text-rose-600 font-bold' : ''}>
                      {metrics?.tasksOverdue || 0} overdue
                    </span>
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Budget Utilization</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">
                    {budgetSummary?.budgetUtilizationPercent || 0}%
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {fmtCurrency(budgetSummary?.actualExpenses || 0)} / {fmtCurrency(budgetSummary?.estimatedBudget || 0)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Project Details & Technical Links */}
                <div className="lg:col-span-2 border border-slate-200 rounded-xl p-4 space-y-4">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                      Scope & Description
                    </h4>
                    <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {project.description || 'No project description recorded.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-slate-400 block">Start Date</span>
                      <span className="font-bold text-slate-800">{fmtDate(project.startDate)}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Target Deadline</span>
                      <span className={`font-bold ${project.isOverdue ? 'text-rose-600' : 'text-slate-800'}`}>
                        {fmtDate(project.targetEndDate)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Actual Completion</span>
                      <span className="font-bold text-emerald-700">{fmtDate(project.actualEndDate)}</span>
                    </div>
                  </div>

                  {(project.stagingUrl || project.liveUrl || project.repositoryUrl) && (
                    <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
                      {project.repositoryUrl && (
                        <a
                          href={project.repositoryUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Repository
                        </a>
                      )}
                      {project.stagingUrl && (
                        <a
                          href={project.stagingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Staging Environment
                        </a>
                      )}
                      {project.liveUrl && (
                        <a
                          href={project.liveUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Live Production URL
                        </a>
                      )}
                    </div>
                  )}

                  {project.internalNotes && (
                    <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-900">
                      <span className="font-bold block mb-0.5">Internal Delivery Notes:</span>
                      {project.internalNotes}
                    </div>
                  )}
                </div>

                {/* Client & Manager Sidebar Card */}
                <div className="space-y-4">
                  <div className="border border-slate-200 rounded-xl p-4 space-y-2.5 bg-slate-50/50">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Client Information
                    </h4>
                    <p className="text-sm font-extrabold text-slate-900">{project.client?.companyName}</p>
                    <div className="space-y-1.5 text-xs text-slate-600">
                      <p className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-slate-400" /> {project.client?.contactPerson || '-'}
                      </p>
                      {project.client?.email && (
                        <p className="flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-slate-400" /> {project.client.email}
                        </p>
                      )}
                      {project.client?.phone && (
                        <p className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-slate-400" /> {project.client.phone}
                        </p>
                      )}
                      {project.client?.gstin && (
                        <p className="font-mono text-[11px] bg-white px-2 py-1 rounded border border-slate-200">
                          GSTIN: {project.client.gstin}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-4 space-y-2 bg-slate-50/50">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Project Manager
                    </h4>
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-full bg-brand-600 text-white font-bold text-xs flex items-center justify-center">
                        {getInitials(project.manager?.name)}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{project.manager?.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {project.manager?.employeeId || ''} • {project.manager?.email || ''}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. PROJECT MILESTONES */}
          {activeTab === 'MILESTONES' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Project Milestones & Phases</h3>
                  <p className="text-xs text-slate-500">
                    Track phase deliverables, assignee ownership, completion %, and milestone dependencies.
                  </p>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => openMilestoneForm()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Milestone
                  </button>
                )}
              </div>

              {(project.milestones || []).length === 0 ? (
                <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl text-slate-500 text-sm">
                  No milestones created yet. Add phases like Requirement Analysis, UI/UX Design, Development, QA.
                </div>
              ) : (
                <div className="space-y-3">
                  {(project.milestones || []).map((m, idx) => {
                    const pct = m.status === 'COMPLETED' ? 100 : Number(m.progressPercent || 0);
                    return (
                      <div
                        key={m.id}
                        className={`p-4 rounded-xl border ${
                          m.isOverdue ? 'border-rose-200 bg-rose-50/30' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                Phase {idx + 1}
                              </span>
                              <h4 className="text-sm font-extrabold text-slate-900">{m.title}</h4>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  m.status === 'COMPLETED'
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : m.status === 'IN_PROGRESS'
                                    ? 'bg-blue-100 text-blue-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {m.status.replace(/_/g, ' ')}
                              </span>
                              {m.isOverdue && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                                  Overdue
                                </span>
                              )}
                            </div>
                            {m.description && <p className="text-xs text-slate-600">{m.description}</p>}
                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 pt-1">
                              <span>Start: {fmtDate(m.startDate)}</span>
                              <span>Due: {fmtDate(m.dueDate)}</span>
                              {m.assignees && m.assignees.length > 0 && (
                                <span>
                                  Assigned: {m.assignees.map((a) => a.user.name).join(', ')}
                                </span>
                              )}
                            </div>
                            {m.remarks && (
                              <p className="text-[11px] text-slate-600 italic mt-1">Remarks: {m.remarks}</p>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="text-xs font-extrabold text-brand-700">{pct}%</span>
                            <button
                              type="button"
                              onClick={() => openMilestoneForm(m)}
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600"
                              title="Update Milestone Progress / Details"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => handleDeleteMilestone(m.id, m.title)}
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 text-rose-600"
                                title="Delete Milestone"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="w-full h-2 rounded-full bg-slate-100 mt-3 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              m.status === 'COMPLETED'
                                ? 'bg-emerald-500'
                                : m.isOverdue
                                ? 'bg-rose-500'
                                : 'bg-brand-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Milestone Add/Edit Sub-Modal */}
              {showMilestoneForm && (
                <div className="fixed inset-0 z-60 bg-slate-900/50 flex items-center justify-center p-4">
                  <form
                    onSubmit={handleSaveMilestone}
                    className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <h4 className="text-sm font-extrabold text-slate-900">
                        {editingMilestone ? 'Update Milestone' : 'Create Project Milestone'}
                      </h4>
                      <button type="button" onClick={() => setShowMilestoneForm(false)}>
                        <X className="w-4 h-4 text-slate-500" />
                      </button>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Milestone Name *</label>
                      <input
                        type="text"
                        required
                        disabled={!canManage && Boolean(editingMilestone)}
                        value={msForm.title}
                        onChange={(e) => setMsForm({ ...msForm, title: e.target.value })}
                        placeholder="e.g. UI/UX Design & Wireframes"
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                      <textarea
                        rows={2}
                        disabled={!canManage && Boolean(editingMilestone)}
                        value={msForm.description}
                        onChange={(e) => setMsForm({ ...msForm, description: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Start Date</label>
                        <input
                          type="date"
                          disabled={!canManage && Boolean(editingMilestone)}
                          value={msForm.startDate}
                          onChange={(e) => setMsForm({ ...msForm, startDate: e.target.value })}
                          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Due Date</label>
                        <input
                          type="date"
                          disabled={!canManage && Boolean(editingMilestone)}
                          value={msForm.dueDate}
                          onChange={(e) => setMsForm({ ...msForm, dueDate: e.target.value })}
                          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Completion Status</label>
                        <select
                          value={msForm.status}
                          onChange={(e) =>
                            setMsForm({
                              ...msForm,
                              status: e.target.value,
                              progressPercent: e.target.value === 'COMPLETED' ? 100 : msForm.progressPercent,
                            })
                          }
                          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                        >
                          <option value="PENDING">Pending</option>
                          <option value="IN_PROGRESS">In Progress</option>
                          <option value="COMPLETED">Completed</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Completion % ({msForm.progressPercent}%)
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={msForm.progressPercent}
                          onChange={(e) => setMsForm({ ...msForm, progressPercent: Number(e.target.value) })}
                          className="w-full mt-2"
                        />
                      </div>
                    </div>
                    {canManage && (project.milestones || []).length > 0 && (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Depends On Milestone</label>
                        <select
                          value={msForm.dependsOnMilestoneId}
                          onChange={(e) => setMsForm({ ...msForm, dependsOnMilestoneId: e.target.value })}
                          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                        >
                          <option value="">None (Independent)</option>
                          {(project.milestones || [])
                            .filter((pm) => pm.id !== editingMilestone?.id)
                            .map((pm) => (
                              <option key={pm.id} value={pm.id}>
                                {pm.title}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}
                    {canManage && (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Assigned Employees</label>
                        <div className="max-h-28 overflow-y-auto border border-slate-200 rounded-xl p-2 grid grid-cols-2 gap-1.5">
                          {staffList.map((u) => {
                            const checked = msForm.assigneeIds.includes(u.id);
                            return (
                              <label key={u.id} className="flex items-center gap-1.5 text-xs cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setMsForm((prev) => ({
                                      ...prev,
                                      assigneeIds: checked
                                        ? prev.assigneeIds.filter((id) => id !== u.id)
                                        : [...prev.assigneeIds, u.id],
                                    }))
                                  }
                                />
                                <span className="truncate">{u.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Remarks</label>
                      <input
                        type="text"
                        value={msForm.remarks}
                        onChange={(e) => setMsForm({ ...msForm, remarks: e.target.value })}
                        placeholder="Phase progress remarks or blockers"
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                      />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowMilestoneForm(false)}
                        className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 text-slate-600"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-bold rounded-xl bg-brand-600 text-white hover:bg-brand-700"
                      >
                        Save Milestone
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* 3. GANTT CHART & PROJECT CALENDAR */}
          {activeTab === 'GANTT' && <ProjectGanttCalendar project={project} />}

          {/* 4. TEAM MANAGEMENT & WORKLOAD */}
          {activeTab === 'TEAM' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Team Members, Roles & Workload</h3>
                  <p className="text-xs text-slate-500">
                    Manage Project Manager, role assignments, individual responsibilities, and active workload metrics.
                  </p>
                </div>
                {canManage && !editingTeam && (
                  <button
                    type="button"
                    onClick={() => setEditingTeam(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Manage Project Team
                  </button>
                )}
              </div>

              {editingTeam && (
                <div className="p-4 rounded-xl border border-brand-200 bg-brand-50/40 space-y-4">
                  {canChangeManager && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Project Manager</label>
                      <select
                        value={teamManagerId}
                        onChange={(e) => setTeamManagerId(e.target.value)}
                        className="w-full sm:w-80 px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                      >
                        {staffList.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.employeeId || u.role})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Add Employee</label>
                      <select
                        value={newMemberUserId}
                        onChange={(e) => setNewMemberUserId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                      >
                        <option value="">Select Employee...</option>
                        {staffList.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} {u.employeeId ? `(${u.employeeId})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Role</label>
                      <select
                        value={newMemberRole}
                        onChange={(e) => setNewMemberRole(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                      >
                        {PROJECT_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Responsibility</label>
                      <input
                        type="text"
                        value={newMemberResp}
                        onChange={(e) => setNewMemberResp(e.target.value)}
                        placeholder="e.g. REST APIs & Auth"
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddDraftMember}
                      className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                    >
                      + Add to Team
                    </button>
                  </div>

                  {teamMembersDraft.length > 0 && (
                    <div className="space-y-1.5">
                      {teamMembersDraft.map((m, idx) => {
                        const staff = staffList.find((s) => s.id === m.userId);
                        return (
                          <div
                            key={m.userId}
                            className="flex flex-wrap items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-slate-200 text-xs"
                          >
                            <span className="font-bold text-slate-800">
                              {staff?.name || m.userId} {staff?.employeeId ? `(${staff.employeeId})` : ''}
                            </span>
                            <div className="flex items-center gap-2">
                              <select
                                value={m.role}
                                onChange={(e) =>
                                  setTeamMembersDraft((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, role: e.target.value } : item))
                                  )
                                }
                                className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-xs"
                              >
                                {PROJECT_ROLES.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={m.responsibility}
                                placeholder="Responsibility"
                                onChange={(e) =>
                                  setTeamMembersDraft((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, responsibility: e.target.value } : item
                                    )
                                  )
                                }
                                className="px-2 py-1 border border-slate-200 rounded-lg text-xs"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setTeamMembersDraft((prev) => prev.filter((item) => item.userId !== m.userId))
                                }
                                className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingTeam(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 bg-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingTeam}
                      onClick={handleSaveTeam}
                      className="px-4 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-bold hover:bg-brand-700"
                    >
                      {savingTeam ? 'Saving...' : 'Save Team Changes'}
                    </button>
                  </div>
                </div>
              )}

              {/* Employee Workload Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(project.employeePerformance || []).map((emp) => (
                  <div
                    key={emp.userId}
                    className="p-4 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-full bg-brand-50 text-brand-700 font-extrabold text-xs flex items-center justify-center border border-brand-200 shrink-0">
                        {getInitials(emp.name)}
                      </div>
                      <div>
                        <p className="text-sm font-extrabold text-slate-900">
                          {emp.name}{' '}
                          {emp.employeeId && (
                            <span className="text-[11px] font-mono text-slate-400">({emp.employeeId})</span>
                          )}
                        </p>
                        <p className="text-xs font-bold text-brand-700">{emp.projectRole}</p>
                        {emp.responsibility && (
                          <p className="text-[11px] text-slate-500 mt-0.5">{emp.responsibility}</p>
                        )}
                        <div className="flex flex-wrap gap-2 mt-2 text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                            {emp.assignedTasks} tasks ({emp.completedTasks} done)
                          </span>
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold">
                            {emp.activeProjectsCount} active project(s)
                          </span>
                          {emp.overdueTasks > 0 && (
                            <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold">
                              {emp.overdueTasks} overdue
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-sm font-extrabold text-slate-900">{emp.completionRate}%</span>
                      <span className="block text-[10px] text-slate-400">Completion</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. TASKS & ACTIVITIES */}
          {activeTab === 'TASKS' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Project Tasks & Deliverables</h3>
                  <p className="text-xs text-slate-500">
                    Connected live to the CRM Tasks & Activities engine with strict multi-assignee RBAC.
                  </p>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTask(null);
                      setShowCreateTaskModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Create Project Task
                  </button>
                )}
              </div>

              {(project.tasks || []).length === 0 ? (
                <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl text-sm text-slate-500">
                  No tasks linked to this project yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(project.tasks || []).map((t) => {
                    const assignees =
                      t.assignments && t.assignments.length > 0
                        ? t.assignments.map((a) => a.user?.name).filter(Boolean)
                        : t.assignedTo?.name
                        ? [t.assignedTo.name]
                        : [];
                    return (
                      <div
                        key={t.id}
                        onClick={() => setViewingTaskId(t.id)}
                        className={`p-3.5 rounded-xl border cursor-pointer hover:border-brand-400 transition flex flex-wrap items-center justify-between gap-3 ${
                          t.isOverdue ? 'border-rose-200 bg-rose-50/20' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-mono font-bold text-slate-500">{t.taskId}</span>
                            <span className="text-sm font-bold text-slate-900 truncate">{t.title}</span>
                            {t.milestone?.title && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-brand-50 text-brand-700">
                                {t.milestone.title}
                              </span>
                            )}
                            {t.isOverdue && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700">
                                Overdue
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 mt-1 text-[11px] text-slate-500">
                            <span>Due: {fmtDate(t.dueDate)}</span>
                            <span>Assignees: {assignees.join(', ') || 'Unassigned'}</span>
                            <span>Progress: {t.progressPercent || 0}%</span>
                          </div>
                        </div>

                        <span
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                            t.status === 'COMPLETED'
                              ? 'bg-emerald-100 text-emerald-700'
                              : t.status === 'IN_PROGRESS'
                              ? 'bg-blue-100 text-blue-700'
                              : t.status === 'REVIEW'
                              ? 'bg-purple-100 text-purple-700'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {t.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 6. PROJECT DOCUMENTS */}
          {activeTab === 'DOCUMENTS' && (
            <div className="space-y-4">
              <form
                onSubmit={handleUploadDocuments}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-brand-600" /> Secure Private Project Document Upload
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    PDF, JPG, PNG, DOC, DOCX, XLS, XLSX, ZIP (Max 25MB)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Document Label</label>
                    <input
                      type="text"
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      placeholder="Optional custom title"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
                    <select
                      value={docCategory}
                      onChange={(e) => setDocCategory(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                    >
                      {DOC_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Select Files *</label>
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx,.zip"
                      onChange={(e) => setDocFiles(Array.from(e.target.files || []))}
                      className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-brand-50 file:text-brand-700"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    {canManage && (
                      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                        <input
                          type="checkbox"
                          checked={docClientVisible}
                          onChange={(e) => setDocClientVisible(e.target.checked)}
                        />
                        Client Portal
                      </label>
                    )}
                    <button
                      type="submit"
                      disabled={uploadingDocs || docFiles.length === 0}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold hover:bg-brand-700 disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingDocs ? 'Uploading...' : 'Upload'}
                    </button>
                  </div>
                </div>
              </form>

              {(project.documents || []).length === 0 ? (
                <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl text-sm text-slate-500">
                  No project documents uploaded yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(project.documents || []).map((doc) => {
                    const isPreviewable =
                      doc.mimeType?.includes('pdf') || doc.mimeType?.startsWith('image/');
                    const canDeleteDoc = canManage || doc.uploadedById === currentUserId;
                    return (
                      <div
                        key={doc.id}
                        className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              {doc.category}
                            </span>
                            <p className="text-xs font-extrabold text-slate-900 truncate" title={doc.fileName}>
                              {doc.title || doc.fileName}
                            </p>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1">
                            {(doc.fileSize / 1024).toFixed(1)} KB • Uploaded by {doc.uploadedBy?.name || 'User'} on{' '}
                            {fmtDate(doc.createdAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isPreviewable && (
                            <button
                              type="button"
                              onClick={() => handleDocumentAccess(doc.id, doc.fileName, doc.mimeType, true)}
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
                              title="Preview Document"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDocumentAccess(doc.id, doc.fileName, doc.mimeType, false)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-brand-50 text-brand-700"
                            title="Download Secure Document"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {canDeleteDoc && (
                            <button
                              type="button"
                              onClick={() => handleDeleteDocument(doc.id, doc.fileName)}
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 text-rose-600"
                              title="Delete Document"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {previewDoc && (
                <div className="fixed inset-0 z-60 bg-slate-900/70 flex items-center justify-center p-4">
                  <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                      <h4 className="text-sm font-bold text-slate-900 truncate">{previewDoc.title}</h4>
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(null)}
                        className="p-1 text-slate-500 hover:text-slate-900"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                    <div className="flex-1 bg-slate-100 p-4 overflow-auto flex items-center justify-center">
                      {previewDoc.mimeType.startsWith('image/') ? (
                        <img src={previewDoc.url} alt={previewDoc.title} className="max-h-[72vh] rounded-lg shadow" />
                      ) : (
                        <iframe src={previewDoc.url} title={previewDoc.title} className="w-full h-[72vh] rounded-lg bg-white" />
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 7. BUDGET & FINANCE */}
          {activeTab === 'BUDGET' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Estimated Budget</p>
                  <p className="text-lg font-extrabold text-slate-900 mt-1">
                    {fmtCurrency(budgetSummary?.estimatedBudget || 0)}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Actual Expenses</p>
                  <p className="text-lg font-extrabold text-amber-700 mt-1">
                    {fmtCurrency(budgetSummary?.actualExpenses || 0)}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {budgetSummary?.budgetUtilizationPercent || 0}% utilized
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Remaining Budget</p>
                  <p
                    className={`text-lg font-extrabold mt-1 ${
                      (budgetSummary?.remainingBudget || 0) < 0 ? 'text-rose-600' : 'text-slate-900'
                    }`}
                  >
                    {fmtCurrency(budgetSummary?.remainingBudget || 0)}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50">
                  <p className="text-[10px] font-bold uppercase text-emerald-700">Payments Received</p>
                  <p className="text-lg font-extrabold text-emerald-700 mt-1">
                    {fmtCurrency(budgetSummary?.paymentsReceived || 0)}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/50">
                  <p className="text-[10px] font-bold uppercase text-rose-700">Outstanding Balance</p>
                  <p className="text-lg font-extrabold text-rose-700 mt-1">
                    {fmtCurrency(budgetSummary?.outstandingAmount || 0)}
                  </p>
                </div>
              </div>

              {/* Project Expenses Section */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Recorded Project Expenses ({(project.expenses || []).length})
                  </h4>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setShowExpenseForm((v) => !v)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-bold hover:bg-brand-700"
                    >
                      <Plus className="w-3.5 h-3.5" /> Record Expense
                    </button>
                  )}
                </div>

                {showExpenseForm && (
                  <form
                    onSubmit={handleAddExpense}
                    className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 items-end"
                  >
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Expense Title *</label>
                      <input
                        type="text"
                        required
                        value={expenseForm.title}
                        onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
                        placeholder="AWS Cloud / UI Audit"
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Category</label>
                      <select
                        value={expenseForm.category}
                        onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                      >
                        {EXPENSE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Amount (INR) *</label>
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        required
                        value={expenseForm.amount}
                        onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Date</label>
                      <input
                        type="date"
                        value={expenseForm.expenseDate}
                        onChange={(e) => setExpenseForm({ ...expenseForm, expenseDate: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingExpense}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                    >
                      {savingExpense ? 'Saving...' : 'Save Expense'}
                    </button>
                  </form>
                )}

                {(project.expenses || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No itemized project expenses logged yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {(project.expenses || []).map((exp) => (
                      <div key={exp.id} className="py-2.5 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-bold text-slate-900">{exp.title}</span>
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-600">
                            {exp.category}
                          </span>
                          <p className="text-[11px] text-slate-500">
                            {fmtDate(exp.expenseDate)} • Logged by {exp.recordedBy?.name || 'Staff'}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-extrabold text-slate-900">{fmtCurrency(exp.amount)}</span>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => handleDeleteExpense(exp.id, exp.title)}
                              className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Linked Tax Invoices */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Linked Tax Invoices & Payments ({(project.invoices || []).length})
                </h4>
                {(project.invoices || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No tax invoices linked to this project yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-[11px] text-slate-500 border-b border-slate-200">
                          <th className="py-2 pr-3">Invoice #</th>
                          <th className="py-2 pr-3">Date</th>
                          <th className="py-2 pr-3">Total</th>
                          <th className="py-2 pr-3">Paid</th>
                          <th className="py-2 pr-3">Balance</th>
                          <th className="py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(project.invoices || []).map((inv) => (
                          <tr key={inv.id}>
                            <td className="py-2 pr-3 font-mono font-bold text-brand-700">{inv.invoiceId}</td>
                            <td className="py-2 pr-3 text-slate-600">{fmtDate(inv.invoiceDate)}</td>
                            <td className="py-2 pr-3 font-bold text-slate-900">{fmtCurrency(inv.totalAmount)}</td>
                            <td className="py-2 pr-3 font-bold text-emerald-700">{fmtCurrency(inv.paidAmount)}</td>
                            <td className="py-2 pr-3 font-bold text-rose-600">{fmtCurrency(inv.balanceAmount)}</td>
                            <td className="py-2">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                                {inv.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 8. ACTIVITY TIMELINE & PROJECT REPORTING */}
          {activeTab === 'ACTIVITY' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 space-y-4">
                <form
                  onSubmit={handleAddActivity}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                >
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Log Activity / Client Approval Update
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <select
                      value={activityForm.type}
                      onChange={(e) => setActivityForm({ ...activityForm, type: e.target.value })}
                      className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-semibold"
                    >
                      <option value="PROGRESS_UPDATED">Progress Update</option>
                      <option value="CLIENT_APPROVAL_RECEIVED">Client Approval Received</option>
                      <option value="MEETING">Client / Team Meeting</option>
                      <option value="NOTE">General Delivery Note</option>
                    </select>
                    <input
                      type="text"
                      required
                      value={activityForm.summary}
                      onChange={(e) => setActivityForm({ ...activityForm, summary: e.target.value })}
                      placeholder="Summary (e.g. Client signed off UAT build)"
                      className="sm:col-span-2 px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={activityForm.details}
                      onChange={(e) => setActivityForm({ ...activityForm, details: e.target.value })}
                      placeholder="Optional detailed remarks..."
                      className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                    />
                    <button
                      type="submit"
                      disabled={savingActivity}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold hover:bg-brand-700"
                    >
                      <Send className="w-3.5 h-3.5" /> Log
                    </button>
                  </div>
                </form>

                <div className="space-y-2.5">
                  {(project.activities || []).map((act) => (
                    <div
                      key={act.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start gap-3"
                    >
                      <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold flex items-center justify-center shrink-0">
                        {getInitials(act.user?.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-brand-50 text-brand-700">
                            {act.type.replace(/_/g, ' ')}
                          </span>
                          <span className="text-[11px] text-slate-400 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {new Date(act.createdAt).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-900 mt-1">{act.summary}</p>
                        {act.details && <p className="text-[11px] text-slate-600 mt-0.5">{act.details}</p>}
                        <p className="text-[10px] text-slate-400 mt-1">
                          By {act.user?.name || 'System'} ({act.user?.role || 'STAFF'})
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right Column: Reporting Summary Card */}
              <div className="space-y-4">
                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Executive Delivery Reports
                  </h4>
                  <p className="text-xs text-slate-500">
                    Download comprehensive project reporting including employee-wise performance, milestone
                    completion, overdue deliverables, and live budget utilization.
                  </p>
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleExportPDF}
                      disabled={exporting !== null}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                    >
                      <Download className="w-4 h-4 text-rose-400" />
                      Download Project Report (PDF)
                    </button>
                    <button
                      type="button"
                      onClick={handleExportExcel}
                      disabled={exporting !== null}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      Download Workbook (Excel)
                    </button>
                  </div>

                  <div className="pt-3 border-t border-slate-200 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Overdue Tasks:</span>
                      <span className="font-bold text-rose-600">{metrics?.tasksOverdue || 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Overdue Milestones:</span>
                      <span className="font-bold text-rose-600">{metrics?.milestonesOverdue || 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Milestone Completion:</span>
                      <span className="font-bold text-slate-900">
                        {metrics?.milestonesCompleted || 0}/{metrics?.milestonesTotal || 0}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Linked Task Modals */}
      {showCreateTaskModal && (
        <CreateEditTaskModal
          task={editingTask}
          isAdmin={Boolean(userRole === 'SUPER_ADMIN' || userRole === 'ADMIN')}
          canAssignTeam={canManage}
          defaultProjectId={project.id}
          milestonesList={(project.milestones || []).map((m) => ({ id: m.id, title: m.title }))}
          projectTasksList={(project.tasks || []).map((t) => ({
            id: t.id,
            taskId: t.taskId,
            title: t.title,
          }))}
          currentUserId={currentUserId}
          staffList={staffList}
          projectsList={projectsList}
          onClose={() => {
            setShowCreateTaskModal(false);
            setEditingTask(null);
          }}
          onSuccess={(msg) => {
            onToast('success', msg);
            loadWorkspace();
            onProjectUpdated();
          }}
          onError={(msg) => onToast('error', msg)}
        />
      )}

      {viewingTaskId && (
        <ViewTaskModal
          taskId={viewingTaskId}
          isAdmin={Boolean(userRole === 'SUPER_ADMIN' || userRole === 'ADMIN')}
          currentUserId={currentUserId}
          onClose={() => setViewingTaskId(null)}
          onTaskUpdated={() => {
            loadWorkspace();
            onProjectUpdated();
          }}
          onEdit={(t) => {
            setViewingTaskId(null);
            setEditingTask(t);
            setShowCreateTaskModal(true);
          }}
          onProgress={() => {
            loadWorkspace();
          }}
          onReview={() => {
            loadWorkspace();
          }}
          onDelete={async (t) => {
            if (!window.confirm(`Delete task ${t.taskId}?`)) return;
            try {
              await api.delete(`/tasks/${t.id}`);
              onToast('success', `Task ${t.taskId} deleted`);
              setViewingTaskId(null);
              loadWorkspace();
              onProjectUpdated();
            } catch (err: any) {
              onToast('error', err.response?.data?.message || 'Failed to delete task');
            }
          }}
        />
      )}
    </div>
  );
};
