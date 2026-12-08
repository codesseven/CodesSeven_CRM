import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Task, Priority } from '../types';
import {
  CheckSquare,
  Plus,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FolderGit2,
  Search,
  ShieldCheck,
  Eye,
  Edit,
  Trash2,
  Send,
  Paperclip,
  X
} from 'lucide-react';
import {
  CreateEditTaskModal,
  ViewTaskModal,
  TaskProgressModal,
  TaskReviewModal,
  DeleteTaskDialog,
  StaffOption,
  ProjectOption,
  formatCategoryLabel
} from '../components/tasks/TaskModals';
import {
  TaskAnalyticsCards,
  TaskAnalyticsData
} from '../components/tasks/TaskAnalyticsCards';
import { Toast } from '../components/leads/LeadModals';

export const TasksPage: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // Tasks List & Analytics
  const [tasks, setTasks] = useState<Task[]>([]);
  const [analytics, setAnalytics] = useState<TaskAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);

  // References
  const [staffList, setStaffList] = useState<StaffOption[]>([]);
  const [projectsList, setProjectsList] = useState<ProjectOption[]>([]);

  // Navigation / Tabs Filter
  // Tabs: ALL (Admin only), MY, TODO, IN_PROGRESS, REVIEW, COMPLETED, OVERDUE
  const [activeTab, setActiveTab] = useState<string>(isAdmin ? 'ALL' : 'MY');

  // Filter Bar
  const [search, setSearch] = useState('');
  const [filterProjectId, setFilterProjectId] = useState('ALL');
  const [filterPriority, setFilterPriority] = useState('ALL');
  const [filterEmployeeId, setFilterEmployeeId] = useState('');

  // Modals State
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [viewingTaskId, setViewingTaskId] = useState<string | null>(null);
  const [progressTask, setProgressTask] = useState<Task | null>(null);
  const [reviewTask, setReviewTask] = useState<Task | null>(null);
  const [deletingTask, setDeletingTask] = useState<Task | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Open deep-linked task from notifications (?taskId=...)
  useEffect(() => {
    const linkedTaskId = searchParams.get('taskId');
    if (linkedTaskId) {
      setViewingTaskId(linkedTaskId);
    }
  }, [searchParams]);

  const handleCloseViewModal = () => {
    setViewingTaskId(null);
    if (searchParams.has('taskId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('taskId');
      setSearchParams(next, { replace: true });
    }
  };

  // Fetch References (Staff & Projects)
  useEffect(() => {
    api
      .get('/tasks/staff')
      .then((res: any) => setStaffList(res.data.data || []))
      .catch(() => {});

    api
      .get('/projects')
      .then((res: any) => setProjectsList(res.data.data || []))
      .catch(() => {});
  }, []);

  // Fetch Analytics
  const fetchAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    try {
      const res = await api.get('/tasks/analytics');
      setAnalytics(res.data.data);
    } catch (err) {
      console.error('Failed to load task analytics:', err);
    } finally {
      setAnalyticsLoading(false);
    }
  }, []);

  // Fetch Tasks with filters & role-scoping
  const fetchTasks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();

      // If activeTab is MY, filter by my user ID
      if (activeTab === 'MY' && !filterEmployeeId) {
        if (isAdmin && user?.id) {
          params.append('assignedToId', user.id);
        }
      } else if (filterEmployeeId && isAdmin) {
        params.append('assignedToId', filterEmployeeId);
      }

      // Tab Status or Timeframe
      if (activeTab === 'TODO') params.append('status', 'TODO');
      else if (activeTab === 'IN_PROGRESS') params.append('status', 'IN_PROGRESS');
      else if (activeTab === 'REVIEW') params.append('status', 'REVIEW');
      else if (activeTab === 'COMPLETED') params.append('status', 'COMPLETED');
      else if (activeTab === 'OVERDUE') params.append('timeframe', 'overdue');

      if (filterProjectId && filterProjectId !== 'ALL') {
        params.append('projectId', filterProjectId);
      }
      if (filterPriority && filterPriority !== 'ALL') {
        params.append('priority', filterPriority);
      }
      if (search) {
        params.append('search', search);
      }

      const res = await api.get(`/tasks?${params.toString()}`);
      setTasks(res.data.data || []);
    } catch (err: any) {
      console.error('Failed to retrieve tasks:', err);
      setToast({ message: err?.response?.data?.message || 'Failed to load tasks', type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [activeTab, filterEmployeeId, filterProjectId, filterPriority, search, isAdmin, user?.id]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const handleRefreshAll = () => {
    fetchTasks();
    fetchAnalytics();
  };

  const getPriorityBadge = (priority: Priority) => {
    switch (priority) {
      case 'URGENT':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-700 border border-rose-200">
            URGENT
          </span>
        );
      case 'HIGH':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
            HIGH
          </span>
        );
      case 'MEDIUM':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            MEDIUM
          </span>
        );
      case 'LOW':
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
            LOW
          </span>
        );
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>Completed</span>
          </span>
        );
      case 'REVIEW':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 text-purple-800 border border-purple-200 animate-pulse flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-purple-600" />
            <span>Under Review</span>
          </span>
        );
      case 'IN_PROGRESS':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-800 border border-blue-200 flex items-center gap-1">
            <Clock className="w-3 h-3 text-blue-600" />
            <span>In Progress</span>
          </span>
        );
      case 'TODO':
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
            <span>Pending</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Tasks & Operational Deliverables</span>
            <span className="text-xs bg-brand-50 text-brand-700 px-2.5 py-0.5 rounded-full font-bold border border-brand-200">
              {tasks.length} Tasks
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-extrabold border border-slate-200">
              {isAdmin ? '🛡️ Super Admin Control' : '👤 Employee Workspace'}
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Strict role-based assignment, progress verification, quality reviews & deadline management
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <button
              onClick={() => {
                setEditingTask(null);
                setCreateModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs transition"
            >
              <Plus className="w-4 h-4" />
              <span>New Task</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Role-Based Analytics Cards ── */}
      <TaskAnalyticsCards
        data={analytics}
        loading={analyticsLoading}
        selectedEmployeeId={filterEmployeeId}
        onFilterEmployee={(empId: string) => setFilterEmployeeId(empId)}
      />

      {/* ── Navigation Tabs ── */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white p-2 rounded-2xl border border-slate-200 shadow-2xs">
        {isAdmin && (
          <button
            onClick={() => setActiveTab('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'ALL'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <FolderGit2 className="w-3.5 h-3.5" />
            <span>All Tasks</span>
          </button>
        )}

        <button
          onClick={() => setActiveTab('MY')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
            activeTab === 'MY'
              ? 'bg-brand-600 text-white shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <CheckSquare className="w-3.5 h-3.5" />
          <span>My Tasks</span>
        </button>

        <button
          onClick={() => setActiveTab('TODO')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
            activeTab === 'TODO'
              ? 'bg-amber-600 text-white shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <span>Pending</span>
        </button>

        <button
          onClick={() => setActiveTab('IN_PROGRESS')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
            activeTab === 'IN_PROGRESS'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>In Progress</span>
        </button>

        <button
          onClick={() => setActiveTab('REVIEW')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
            activeTab === 'REVIEW'
              ? 'bg-purple-600 text-white shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Under Review</span>
        </button>

        <button
          onClick={() => setActiveTab('COMPLETED')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
            activeTab === 'COMPLETED'
              ? 'bg-emerald-600 text-white shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Completed</span>
        </button>

        <button
          onClick={() => setActiveTab('OVERDUE')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
            activeTab === 'OVERDUE'
              ? 'bg-rose-600 text-white shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Overdue</span>
        </button>
      </div>

      {/* ── Filter Bar ── */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
          {/* Search */}
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, ID, or description..."
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          </div>

          {/* Project Filter */}
          <select
            value={filterProjectId}
            onChange={(e) => setFilterProjectId(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 font-semibold focus:border-brand-500"
          >
            <option value="ALL">All Projects</option>
            {projectsList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.projectId} - {p.title}
              </option>
            ))}
          </select>

          {/* Priority Filter */}
          <select
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 font-semibold focus:border-brand-500"
          >
            <option value="ALL">All Priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          {/* Employee Filter (Super Admin only) */}
          {isAdmin && (
            <select
              value={filterEmployeeId}
              onChange={(e) => setFilterEmployeeId(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 font-semibold focus:border-brand-500"
            >
              <option value="">Filter by Employee...</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.employeeId || s.role})
                </option>
              ))}
            </select>
          )}
        </div>

        {(search || filterProjectId !== 'ALL' || filterPriority !== 'ALL' || filterEmployeeId) && (
          <button
            onClick={() => {
              setSearch('');
              setFilterProjectId('ALL');
              setFilterPriority('ALL');
              setFilterEmployeeId('');
            }}
            className="text-xs text-rose-600 hover:text-rose-800 font-bold flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>Reset Filters</span>
          </button>
        )}
      </div>

      {/* ── Tasks Table View ── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs table-fixed">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-extrabold">
              <tr>
                <th className="py-3 px-4 w-[28%]">Assigned Task</th>
                <th className="py-3 px-3 w-[20%]">Project & Client</th>
                <th className="py-3 px-3 w-[18%]">Employee</th>
                <th className="py-3 px-2 w-[10%] text-center">Priority</th>
                <th className="py-3 px-3 w-[12%]">Deadline</th>
                <th className="py-3 px-2 w-[12%] text-center">Status</th>
                <th className="py-3 px-3 w-[120px] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Clock className="w-6 h-6 animate-spin mx-auto mb-2 text-brand-600" />
                    <span>Loading operational deliverables...</span>
                  </td>
                </tr>
              ) : tasks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <CheckSquare className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-bold text-slate-600">No tasks found</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {activeTab === 'MY'
                        ? 'You have zero assigned tasks matching the selected filters.'
                        : 'No tasks recorded for this view.'}
                    </p>
                  </td>
                </tr>
              ) : (
                tasks.map((task) => {
                  const isOverdue =
                    task.status !== 'COMPLETED' &&
                    task.dueDate &&
                    new Date(task.dueDate) < new Date(new Date().setHours(0, 0, 0, 0));

                  const assignees = task.assignments || [];
                  const isAssignedToMe =
                    task.assignedTo?.id === user?.id ||
                    task.assignedToId === user?.id ||
                    assignees.some((a) => a.userId === user?.id);

                  const attachmentCount =
                    task._count?.taskAttachments ?? task.taskAttachments?.length ?? 0;

                  const completedAssignees = assignees.filter((a) => a.status === 'COMPLETED').length;
                  const overallPercent =
                    typeof task.progressPercent === 'number'
                      ? task.progressPercent
                      : assignees.length > 0
                      ? Math.round((completedAssignees / assignees.length) * 100)
                      : task.status === 'COMPLETED'
                      ? 100
                      : 0;

                  return (
                    <tr key={task.id} className="hover:bg-slate-50/80 transition group">
                      {/* Task ID, Category & Title */}
                      <td className="py-3 px-4">
                        <div className="flex items-start gap-2">
                          <button
                            onClick={() => setViewingTaskId(task.id)}
                            className="text-left group-hover:text-brand-700 transition min-w-0"
                          >
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-[10px] text-brand-700 font-extrabold">
                                {task.taskId}
                              </span>
                              {task.category && task.category !== 'OTHER' && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                  {formatCategoryLabel(task.category)}
                                </span>
                              )}
                              {attachmentCount > 0 && (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[9px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200"
                                  title={`${attachmentCount} file attachment(s)`}
                                >
                                  <Paperclip className="w-2.5 h-2.5" />
                                  {attachmentCount}
                                </span>
                              )}
                            </div>
                            <span className="font-bold text-slate-900 line-clamp-1 text-xs mt-0.5 block">
                              {task.title}
                            </span>
                          </button>
                        </div>
                      </td>

                      {/* Project & Client */}
                      <td className="py-3 px-3">
                        {task.project ? (
                          <div className="truncate">
                            <span className="font-semibold text-slate-800 truncate block">
                              {task.project.title}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {task.project.projectId}
                            </span>
                          </div>
                        ) : task.client ? (
                          <div className="truncate">
                            <span className="text-slate-700 font-medium truncate block">
                              {task.client.companyName}
                            </span>
                            <span className="text-[10px] text-slate-400">Direct Client Task</span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px] italic">General CRM</span>
                        )}
                      </td>

                      {/* Employees (Single or Multi-Assigned) */}
                      <td className="py-3 px-3">
                        {assignees.length > 1 ? (
                          <div
                            className="flex items-center gap-2"
                            title={assignees.map((a) => `${a.user.name} (${a.status})`).join(', ')}
                          >
                            <div className="flex -space-x-1.5 shrink-0">
                              {assignees.slice(0, 3).map((a) => (
                                <div
                                  key={a.id}
                                  className={`w-5 h-5 rounded-full text-[9px] font-bold flex items-center justify-center ring-2 ring-white ${
                                    a.status === 'COMPLETED'
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-800 text-white'
                                  }`}
                                >
                                  {a.user?.name?.[0] || 'U'}
                                </div>
                              ))}
                            </div>
                            <div className="min-w-0">
                              <span className="font-bold text-slate-800 text-[11px] truncate block">
                                {assignees[0]?.user?.name} +{assignees.length - 1}
                              </span>
                              <span className="text-[9px] text-slate-500 font-semibold">
                                {completedAssignees}/{assignees.length} done
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <div className="w-5 h-5 rounded-full bg-slate-900 text-white text-[9px] font-bold flex items-center justify-center flex-shrink-0">
                              {task.assignedTo?.name?.[0] || 'U'}
                            </div>
                            <div className="truncate">
                              <span className="font-bold text-slate-800 text-[11px] truncate block">
                                {task.assignedTo?.name || 'Unassigned'}
                              </span>
                              <span className="text-[9px] text-slate-400 font-mono">
                                {task.assignedTo?.employeeId || ''}
                              </span>
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Priority */}
                      <td className="py-3 px-2 text-center">{getPriorityBadge(task.priority)}</td>

                      {/* Deadline */}
                      <td className="py-3 px-3">
                        {task.dueDate ? (
                          <div className="flex items-center gap-1 text-[11px]">
                            <Clock
                              className={`w-3 h-3 ${isOverdue ? 'text-rose-500' : 'text-slate-400'}`}
                            />
                            <span
                              className={`font-semibold ${
                                isOverdue ? 'text-rose-600 font-bold' : 'text-slate-700'
                              }`}
                            >
                              {new Date(task.dueDate).toLocaleDateString()}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[10px]">—</span>
                        )}
                      </td>

                      {/* Status & Progress */}
                      <td className="py-3 px-2 text-center">
                        <div className="inline-flex flex-col items-center gap-1">
                          {getStatusBadge(task.status)}
                          {assignees.length > 1 && (
                            <span className="text-[9px] font-bold text-slate-500">
                              {overallPercent}% Overall
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Table Actions */}
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* View details */}
                          <button
                            type="button"
                            onClick={() => setViewingTaskId(task.id)}
                            className="p-1.5 text-slate-500 hover:text-brand-600 hover:bg-slate-100 rounded-lg transition"
                            title="View Details & Activity Timeline"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Admin Review (If status is REVIEW and Admin) */}
                          {isAdmin && task.status === 'REVIEW' && (
                            <button
                              type="button"
                              onClick={() => setReviewTask(task)}
                              className="p-1.5 text-purple-600 hover:text-purple-800 hover:bg-purple-50 rounded-lg transition"
                              title="Review Submitted Work"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Employee or Admin: Log Progress / Submit */}
                          {(isAssignedToMe || isAdmin) && task.status !== 'COMPLETED' && (
                            <button
                              type="button"
                              onClick={() => setProgressTask(task)}
                              className="p-1.5 text-brand-600 hover:text-brand-800 hover:bg-brand-50 rounded-lg transition"
                              title="Add Progress Remarks / Submit for Review"
                            >
                              <Send className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Super Admin Edit */}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTask(task);
                                setCreateModalOpen(true);
                              }}
                              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                              title="Edit Task"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Super Admin Delete */}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeletingTask(task)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                              title="Delete Task"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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

      {/* ── MODALS ── */}

      {/* 1. Create / Edit Task Modal */}
      {createModalOpen && (
        <CreateEditTaskModal
          task={editingTask}
          isAdmin={isAdmin}
          currentUserId={user?.id}
          staffList={staffList}
          projectsList={projectsList}
          onClose={() => {
            setCreateModalOpen(false);
            setEditingTask(null);
          }}
          onSuccess={(msg: string) => {
            setToast({ message: msg, type: 'success' });
            handleRefreshAll();
          }}
          onError={(msg: string) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {/* 2. View Task Details & History Modal */}
      {viewingTaskId && (
        <ViewTaskModal
          taskId={viewingTaskId}
          isAdmin={isAdmin}
          currentUserId={user?.id}
          onClose={handleCloseViewModal}
          onTaskUpdated={handleRefreshAll}
          onEdit={(t: Task) => {
            handleCloseViewModal();
            setEditingTask(t);
            setCreateModalOpen(true);
          }}
          onProgress={(t: Task) => {
            handleCloseViewModal();
            setProgressTask(t);
          }}
          onReview={(t: Task) => {
            handleCloseViewModal();
            setReviewTask(t);
          }}
          onDelete={(t: Task) => {
            handleCloseViewModal();
            setDeletingTask(t);
          }}
        />
      )}

      {/* 3. Progress Update & Review Submission Modal */}
      {progressTask && (
        <TaskProgressModal
          task={progressTask}
          onClose={() => setProgressTask(null)}
          onSuccess={(msg: string) => {
            setToast({ message: msg, type: 'success' });
            handleRefreshAll();
          }}
          onError={(msg: string) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {/* 4. Super Admin Review Modal */}
      {reviewTask && (
        <TaskReviewModal
          task={reviewTask}
          onClose={() => setReviewTask(null)}
          onSuccess={(msg: string) => {
            setToast({ message: msg, type: 'success' });
            handleRefreshAll();
          }}
          onError={(msg: string) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {/* 5. Delete Task Dialog */}
      {deletingTask && (
        <DeleteTaskDialog
          task={deletingTask}
          onClose={() => setDeletingTask(null)}
          onSuccess={(msg: string) => {
            setToast({ message: msg, type: 'success' });
            handleRefreshAll();
          }}
          onError={(msg: string) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {/* Toast Notification */}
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
