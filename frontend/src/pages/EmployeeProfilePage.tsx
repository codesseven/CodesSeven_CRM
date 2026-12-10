import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { User } from '../types';
import {
  ArrowLeft,
  Mail,
  Phone,
  Building2,
  Calendar,
  MapPin,
  ShieldCheck,
  UserCheck,
  UserX,
  Edit3,
  KeyRound,
  Trash2,
  Camera,
  CheckSquare,
  FolderGit2,
  PhoneCall,
  BarChart3,
  History,
  User as UserIcon,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Briefcase,
  FileBadge2,
} from 'lucide-react';
import { Toast } from '../components/leads/LeadModals';
import {
  EmployeeAvatar,
  EmployeeFormModal,
  ResetEmployeePasswordModal,
  DeleteEmployeeConfirmModal,
} from '../components/employees/EmployeeModals';
import { MyIssuedDocumentsSection } from '../components/employee-documents/MyIssuedDocumentsSection';

interface ProfileResponse {
  employee: User;
  performance: {
    totalAssignedTasks: number;
    completedTasks: number;
    pendingTasks: number;
    overdueTasks: number;
    assignedProjects: number;
    completedProjects: number;
    activeProjects: number;
    completionRate: number;
    followUpsTotal: number;
    followUpsCompleted: number;
    followUpsPending: number;
    assignedLeadsCount: number;
    assignedClientsCount: number;
  };
  tasks: any[];
  projects: any[];
  followUps: any[];
  activityHistory: Array<{
    id: string;
    source: string;
    type: string;
    summary: string;
    details?: string | null;
    entityLabel?: string | null;
    createdAt: string;
  }>;
  permissions: {
    isAdmin: boolean;
    isSuperAdmin: boolean;
    isSelf: boolean;
    canEdit: boolean;
    canManageStatus: boolean;
    canResetPassword: boolean;
    canDelete: boolean;
    canUploadPhoto: boolean;
  };
}

type ProfileTab =
  | 'OVERVIEW'
  | 'TASKS'
  | 'PROJECTS'
  | 'FOLLOWUPS'
  | 'PERFORMANCE'
  | 'HISTORY'
  | 'DOCUMENTS';

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Not set';

export const EmployeeProfilePage: React.FC = () => {
  const { employeeId } = useParams<{ employeeId: string }>();
  const navigate = useNavigate();
  const { isAdmin, isSuperAdmin, hasPermission } = useAuth();
  const canViewHrGenerator = hasPermission('EMPLOYEE_DOCUMENTS', 'view');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [data, setData] = useState<ProfileResponse | null>(null);
  const [managers, setManagers] = useState<Array<{ id: string; name: string; employeeId?: string | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>('OVERVIEW');
  const [avatarRefreshKey, setAvatarRefreshKey] = useState(0);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isResetOpen, setIsResetOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const loadProfile = useCallback(async () => {
    if (!employeeId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/users/employees/${employeeId}`);
      setData(res.data.data);
      if (isAdmin) {
        api
          .get('/users/employees')
          .then((listRes) => {
            setManagers(
              (listRes.data.data || []).map((u: User) => ({
                id: u.id,
                name: u.name,
                employeeId: u.employeeId,
              }))
            );
          })
          .catch(() => {});
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          'Unable to load this employee profile or access is restricted.'
      );
    } finally {
      setLoading(false);
    }
  }, [employeeId, isAdmin]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !data?.employee) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('photo', file);
      await api.post(`/users/employees/${data.employee.id}/photo`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setAvatarRefreshKey((k) => k + 1);
      setToast({ message: 'Employee profile photo updated', type: 'success' });
      await loadProfile();
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.message || 'Failed to upload profile photo',
        type: 'error',
      });
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleToggleStatus = async () => {
    if (!data?.employee) return;
    try {
      const res = await api.patch(`/users/employees/${data.employee.id}/status`, {
        isActive: !data.employee.isActive,
      });
      setToast({ message: res.data.message || 'Status updated', type: 'success' });
      await loadProfile();
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.message || 'Failed to change employment status',
        type: 'error',
      });
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
        <div className="w-8 h-8 border-2 border-brand-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs font-semibold text-slate-500">Loading employee profile...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center shadow-sm space-y-3">
        <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-base font-extrabold text-slate-900">Profile Unavailable</h2>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          {error || 'The requested employee record could not be loaded.'}
        </p>
        <button
          type="button"
          onClick={() => navigate(isAdmin ? '/employees' : '/dashboard')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold hover:bg-brand-700"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{isAdmin ? 'Back to Employee Directory' : 'Back to Dashboard'}</span>
        </button>
      </div>
    );
  }

  const { employee: emp, performance, tasks, projects, followUps, activityHistory, permissions } = data;
  const prof = emp.employeeProfile;
  const empStatus = prof?.employmentStatus || (emp.isActive ? 'ACTIVE' : 'INACTIVE');

  const tabs: Array<{ key: ProfileTab; label: string; icon: React.ReactNode; count?: number }> = [
    { key: 'OVERVIEW', label: 'Overview', icon: <UserIcon className="w-3.5 h-3.5" /> },
    { key: 'TASKS', label: 'Assigned Tasks', icon: <CheckSquare className="w-3.5 h-3.5" />, count: tasks.length },
    { key: 'PROJECTS', label: 'Assigned Projects', icon: <FolderGit2 className="w-3.5 h-3.5" />, count: projects.length },
    { key: 'FOLLOWUPS', label: 'Follow-up Activities', icon: <PhoneCall className="w-3.5 h-3.5" />, count: followUps.length },
    { key: 'PERFORMANCE', label: 'Performance', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { key: 'HISTORY', label: 'Activity History', icon: <History className="w-3.5 h-3.5" />, count: activityHistory.length },
    ...(permissions.isSelf || canViewHrGenerator
      ? [{ key: 'DOCUMENTS' as ProfileTab, label: 'Official HR Docs', icon: <FileBadge2 className="w-3.5 h-3.5" /> }]
      : []),
  ];

  return (
    <div className="space-y-5">
      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(isAdmin ? '/employees' : '/dashboard')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-2xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{isAdmin ? 'Back to Employee Directory' : 'Back to Dashboard'}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {permissions.canEdit && (
            <button
              type="button"
              onClick={() => setIsEditOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-xs"
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit Profile
            </button>
          )}
          {permissions.canManageStatus && (
            <button
              type="button"
              onClick={handleToggleStatus}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border ${
                emp.isActive
                  ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              {emp.isActive ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
              <span>{emp.isActive ? 'Deactivate' : 'Activate'}</span>
            </button>
          )}
          {permissions.canResetPassword && (
            <button
              type="button"
              onClick={() => setIsResetOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold"
            >
              <KeyRound className="w-3.5 h-3.5 text-amber-600" /> Reset Password
            </button>
          )}
          {permissions.canDelete && (
            <button
              type="button"
              onClick={() => setIsDeleteOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 text-xs font-bold"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          )}
        </div>
      </div>

      {/* Employee Header Banner Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4">
            <div className="relative shrink-0">
              <EmployeeAvatar
                userId={emp.id}
                name={emp.name}
                avatarUrl={emp.avatarUrl}
                sizeClass="w-20 h-20"
                textClass="text-2xl"
                refreshKey={avatarRefreshKey}
              />
              {permissions.canUploadPhoto && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    title="Upload Profile Photo"
                    className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-slate-900 text-white hover:bg-brand-600 shadow border-2 border-white transition"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-lg bg-brand-50 text-brand-700 border border-brand-200">
                  {emp.employeeId || emp.id.slice(0, 8)}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-700 border border-slate-200">
                  {emp.role.replace(/_/g, ' ')}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                    emp.isActive
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  {empStatus.replace(/_/g, ' ')}
                </span>
              </div>

              <h1 className="text-xl font-extrabold text-slate-900">{emp.name}</h1>
              <p className="text-xs font-semibold text-slate-600">
                {prof?.designation || 'Staff Member'} • {prof?.department || 'Operations'}
              </p>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-slate-400" /> {emp.email}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400" /> {emp.phone || 'Not provided'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" /> Joined {fmtDate(prof?.joiningDate || emp.createdAt)}
                </span>
              </div>
            </div>
          </div>

          {/* Quick KPI Counters */}
          <div className="grid grid-cols-3 gap-2.5 shrink-0">
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
              <p className="text-lg font-extrabold text-slate-900">{performance.totalAssignedTasks}</p>
              <p className="text-[10px] font-bold uppercase text-slate-500">Tasks</p>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
              <p className="text-lg font-extrabold text-slate-900">{performance.assignedProjects}</p>
              <p className="text-[10px] font-bold uppercase text-slate-500">Projects</p>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-center">
              <p className="text-lg font-extrabold text-emerald-700">{performance.completionRate}%</p>
              <p className="text-[10px] font-bold uppercase text-emerald-700">Completion</p>
            </div>
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 bg-slate-50 border-b border-slate-200 flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-1.5 px-4 py-3 text-xs font-bold whitespace-nowrap border-b-2 transition ${
                activeTab === tab.key
                  ? 'border-brand-600 text-brand-700 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-200/80 text-slate-700">
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="p-5 sm:p-6">
          {/* 1. OVERVIEW TAB */}
          {activeTab === 'OVERVIEW' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Personal & Employment Information
                </h3>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-slate-400">Employee ID</dt>
                    <dd className="font-mono font-bold text-brand-700 mt-0.5">{emp.employeeId || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Full Name</dt>
                    <dd className="font-bold text-slate-900 mt-0.5">{emp.name}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Email Address</dt>
                    <dd className="font-mono text-slate-800 mt-0.5">{emp.email}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Phone Number</dt>
                    <dd className="font-mono text-slate-800 mt-0.5">{emp.phone || 'Not provided'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Designation</dt>
                    <dd className="font-semibold text-slate-800 mt-0.5">{prof?.designation || 'Executive'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Department</dt>
                    <dd className="font-semibold text-slate-800 mt-0.5">{prof?.department || 'Technology & Sales'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Role & RBAC</dt>
                    <dd className="font-bold text-brand-700 mt-0.5">{emp.role.replace(/_/g, ' ')}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Joining Date</dt>
                    <dd className="font-semibold text-slate-800 mt-0.5">{fmtDate(prof?.joiningDate || emp.createdAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Reporting Manager</dt>
                    <dd className="font-semibold text-slate-800 mt-0.5">
                      {prof?.reportingManager ? (
                        isAdmin ? (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/employees/${prof.reportingManager!.employeeId || prof.reportingManager!.id}`)
                            }
                            className="text-brand-700 hover:underline font-bold"
                          >
                            {prof.reportingManager.name} ({prof.reportingManager.employeeId})
                          </button>
                        ) : (
                          `${prof.reportingManager.name} (${prof.reportingManager.employeeId || ''})`
                        )
                      ) : (
                        'Not Assigned'
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Employment Status</dt>
                    <dd className="font-bold text-slate-900 mt-0.5">{empStatus.replace(/_/g, ' ')}</dd>
                  </div>
                </dl>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Contact, Address & Emergency Information
                </h3>
                <div className="space-y-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                    <span className="text-slate-400 flex items-center gap-1 mb-1">
                      <MapPin className="w-3.5 h-3.5" /> Address
                    </span>
                    <p className="font-medium text-slate-800 whitespace-pre-wrap">
                      {prof?.address || 'No residential address recorded.'}
                    </p>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                    <span className="text-slate-400 flex items-center gap-1 mb-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> Emergency Contact
                    </span>
                    <p className="font-semibold text-slate-800">
                      {prof?.emergencyContact || 'No emergency contact recorded.'}
                    </p>
                  </div>

                  {permissions.isAdmin && prof?.notes && (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                      <span className="font-bold block mb-0.5">Internal HR Notes:</span>
                      <p>{prof.notes}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. ASSIGNED TASKS */}
          {activeTab === 'TASKS' && (
            <div className="space-y-3">
              {tasks.length === 0 ? (
                <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                  No tasks assigned to {emp.name}.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-[11px] text-slate-500 border-b border-slate-200">
                        <th className="py-2.5 pr-3">Task ID</th>
                        <th className="py-2.5 pr-3">Title</th>
                        <th className="py-2.5 pr-3">Project / Client</th>
                        <th className="py-2.5 pr-3">Priority</th>
                        <th className="py-2.5 pr-3">Due Date</th>
                        <th className="py-2.5 pr-3">Progress</th>
                        <th className="py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {tasks.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-3 font-mono font-bold text-brand-700">{t.taskId}</td>
                          <td className="py-2.5 pr-3 font-bold text-slate-900">{t.title}</td>
                          <td className="py-2.5 pr-3 text-slate-600">
                            {t.project ? `${t.project.projectId} - ${t.project.title}` : t.client?.companyName || 'General CRM'}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold">{t.priority}</td>
                          <td className={`py-2.5 pr-3 ${t.isOverdue ? 'text-rose-600 font-bold' : 'text-slate-600'}`}>
                            {fmtDate(t.dueDate)} {t.isOverdue ? '(Overdue)' : ''}
                          </td>
                          <td className="py-2.5 pr-3 font-bold text-slate-800">{t.effectiveProgress}%</td>
                          <td className="py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                t.effectiveStatus === 'COMPLETED'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : t.effectiveStatus === 'IN_PROGRESS'
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {String(t.effectiveStatus).replace(/_/g, ' ')}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 3. ASSIGNED PROJECTS */}
          {activeTab === 'PROJECTS' && (
            <div className="space-y-3">
              {projects.length === 0 ? (
                <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                  No projects assigned to {emp.name}.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {projects.map((p) => (
                    <div
                      key={p.id}
                      className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded">
                              {p.projectId}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                              {String(p.status).replace(/_/g, ' ')}
                            </span>
                          </div>
                          <h4 className="text-sm font-extrabold text-slate-900 mt-1">{p.title}</h4>
                          <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                            <Building2 className="w-3.5 h-3.5" /> {p.client?.companyName || '—'}
                          </p>
                        </div>
                        <span className="text-base font-black text-brand-600">{p.progressPercent}%</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-600 pt-2 border-t border-slate-100">
                        <span className="font-semibold text-brand-700">Role: {p.employeeProjectRole}</span>
                        <span>Deadline: {fmtDate(p.targetEndDate)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 4. FOLLOW-UP ACTIVITIES */}
          {activeTab === 'FOLLOWUPS' && (
            <div className="space-y-3">
              {followUps.length === 0 ? (
                <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                  No follow-up activities recorded for {emp.name}.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {followUps.map((f) => (
                    <div key={f.id} className="p-3.5 bg-white flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-brand-700">{f.followUpId}</span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-700">
                            {f.type}
                          </span>
                          <span className="font-bold text-slate-900">{f.subject}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {f.lead?.companyName || f.client?.companyName || 'CRM Follow-up'} • Scheduled{' '}
                          {new Date(f.scheduledAt).toLocaleString('en-IN')}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          f.status === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-700'
                            : f.status === 'OVERDUE'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {f.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 5. PERFORMANCE OVERVIEW */}
          {activeTab === 'PERFORMANCE' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Total Assigned Tasks</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">{performance.totalAssignedTasks}</p>
                </div>
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/60">
                  <p className="text-[11px] font-bold uppercase text-emerald-700">Completed Tasks</p>
                  <p className="text-2xl font-extrabold text-emerald-700 mt-1">{performance.completedTasks}</p>
                </div>
                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/60">
                  <p className="text-[11px] font-bold uppercase text-amber-700">Pending Tasks</p>
                  <p className="text-2xl font-extrabold text-amber-700 mt-1">{performance.pendingTasks}</p>
                </div>
                <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/60">
                  <p className="text-[11px] font-bold uppercase text-rose-700">Overdue Tasks</p>
                  <p className="text-2xl font-extrabold text-rose-700 mt-1">{performance.overdueTasks}</p>
                </div>
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Assigned Projects</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">{performance.assignedProjects}</p>
                </div>
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/60">
                  <p className="text-[11px] font-bold uppercase text-emerald-700">Completed Projects</p>
                  <p className="text-2xl font-extrabold text-emerald-700 mt-1">{performance.completedProjects}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                  <h4 className="text-xs font-extrabold uppercase text-slate-600 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Task Completion Efficiency
                  </h4>
                  <p className="text-2xl font-black text-slate-900">{performance.completionRate}%</p>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${performance.completionRate}%` }}
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5 text-xs">
                  <h4 className="text-xs font-extrabold uppercase text-slate-600 flex items-center gap-1.5 mb-2">
                    <Briefcase className="w-4 h-4 text-brand-600" /> CRM Ownership Snapshot
                  </h4>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Assigned Leads</span>
                    <span className="font-bold text-slate-900">{performance.assignedLeadsCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Managed Clients</span>
                    <span className="font-bold text-slate-900">{performance.assignedClientsCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Follow-ups Completed / Total</span>
                    <span className="font-bold text-slate-900">
                      {performance.followUpsCompleted} / {performance.followUpsTotal}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 6. ACTIVITY HISTORY */}
          {activeTab === 'HISTORY' && (
            <div className="space-y-2.5">
              {activityHistory.length === 0 ? (
                <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                  No historical activity entries recorded for {emp.name}.
                </div>
              ) : (
                activityHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-wrap items-start justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-brand-50 text-brand-700 text-[10px] font-bold">
                          {item.source.replace(/_/g, ' ')}
                        </span>
                        <span className="font-bold text-slate-900">{item.summary}</span>
                      </div>
                      {item.details && <p className="text-[11px] text-slate-600 mt-1">{item.details}</p>}
                    </div>
                    <span className="text-[11px] text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(item.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 7. OFFICIAL HR DOCUMENTS */}
          {activeTab === 'DOCUMENTS' && (
            <div className="space-y-4">
              {canViewHrGenerator && (
                <div className="p-4 rounded-xl bg-brand-50 border border-brand-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-extrabold text-brand-900">
                      One-Click HR Document Generator Ready
                    </h4>
                    <p className="text-[11px] text-brand-700">
                      Generate, preview, approve, or bulk-download ID cards, Offer letters, Salary slips & certificates for {emp.name}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/employee-documents?employeeId=${emp.id}`)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-xl bg-brand-600 text-white hover:bg-brand-700"
                  >
                    <FileBadge2 className="w-4 h-4" /> Open HR Document Generator
                  </button>
                </div>
              )}

              {permissions.isSelf && <MyIssuedDocumentsSection />}
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      {isEditOpen && (
        <EmployeeFormModal
          employee={emp}
          managers={managers}
          isSuperAdmin={isSuperAdmin}
          onClose={() => setIsEditOpen(false)}
          onSuccess={(msg) => {
            setToast({ message: msg, type: 'success' });
            setAvatarRefreshKey((k) => k + 1);
            loadProfile();
          }}
          onError={(msg) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {isResetOpen && (
        <ResetEmployeePasswordModal
          employee={emp}
          onClose={() => setIsResetOpen(false)}
          onSuccess={(msg) => setToast({ message: msg, type: 'success' })}
          onError={(msg) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {isDeleteOpen && (
        <DeleteEmployeeConfirmModal
          employee={emp}
          onClose={() => setIsDeleteOpen(false)}
          onSuccess={(msg, softDeleted) => {
            setToast({ message: msg, type: 'success' });
            if (!softDeleted) {
              navigate('/employees');
            } else {
              loadProfile();
            }
          }}
          onError={(msg) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
};
