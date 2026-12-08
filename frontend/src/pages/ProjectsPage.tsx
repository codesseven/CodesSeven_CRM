import React, { useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { Project, Client, Priority, ProjectStatus, Role } from '../types';
import { useAuth } from '../context/AuthContext';
import { ProjectWorkspaceModal } from '../components/projects/ProjectWorkspaceModal';
import {
  FolderGit2,
  Plus,
  CheckCircle2,
  ExternalLink,
  Clock,
  Building2,
  Percent,
  X,
  User,
  Users,
  Search,
  Calendar,
  AlertTriangle,
  Edit,
  Trash2,
  Check,
  ShieldCheck,
  Activity
} from 'lucide-react';
import { Toast } from '../components/leads/LeadModals';

interface StaffUser {
  id: string;
  name: string;
  employeeId?: string;
  email?: string;
  role: Role;
}

export const ProjectsPage: React.FC = () => {
  const { isAdmin, user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [staffList, setStaffList] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterPriority, setFilterPriority] = useState('ALL');

  // Modal State
  const [workspaceProjectId, setWorkspaceProjectId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    clientId: '',
    managerId: '',
    startDate: new Date().toISOString().split('T')[0],
    targetEndDate: '',
    priority: 'MEDIUM' as Priority,
    status: 'PLANNING' as ProjectStatus,
    budget: '',
    progressPercent: 0,
    stagingUrl: '',
    liveUrl: '',
    internalNotes: '',
    memberIds: [] as string[],
  });

  const [submitting, setSubmitting] = useState(false);

  // Fetch Projects
  const fetchProjects = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterStatus !== 'ALL') params.append('status', filterStatus);
      if (filterPriority !== 'ALL') params.append('priority', filterPriority);
      if (search) params.append('search', search);

      const res = await api.get(`/projects?${params.toString()}`);
      setProjects(res.data.data || []);
    } catch (err) {
      console.error('Failed to load projects:', err);
    } finally {
      setLoading(false);
    }
  }, [filterStatus, filterPriority, search]);

  useEffect(() => {
    fetchProjects();
    api.get('/clients?limit=100').then((res) => setClients(res.data.data || [])).catch(() => {});
    api.get('/tasks/staff').then((res) => setStaffList(res.data.data || [])).catch(() => {});
  }, [fetchProjects]);

  const openCreateModal = () => {
    setEditingProject(null);
    setFormData({
      title: '',
      description: '',
      clientId: clients[0]?.id || '',
      managerId: user?.id || staffList[0]?.id || '',
      startDate: new Date().toISOString().split('T')[0],
      targetEndDate: '',
      priority: 'MEDIUM',
      status: 'PLANNING',
      budget: '',
      progressPercent: 0,
      stagingUrl: '',
      liveUrl: '',
      internalNotes: '',
      memberIds: [],
    });
    setIsModalOpen(true);
  };

  const openEditModal = (p: Project) => {
    setEditingProject(p);
    setFormData({
      title: p.title,
      description: p.description || '',
      clientId: p.clientId || p.client?.id || '',
      managerId: p.managerId || p.manager?.id || '',
      startDate: p.startDate ? p.startDate.split('T')[0] : '',
      targetEndDate: p.targetEndDate ? p.targetEndDate.split('T')[0] : '',
      priority: (p.priority as Priority) || 'MEDIUM',
      status: p.status,
      budget: p.budget ? String(p.budget) : '',
      progressPercent: p.progressPercent || 0,
      stagingUrl: p.stagingUrl || '',
      liveUrl: p.liveUrl || '',
      internalNotes: p.internalNotes || '',
      memberIds: p.members ? p.members.map((m) => m.userId) : [],
    });
    setIsModalOpen(true);
  };

  const toggleMemberSelection = (userId: string) => {
    setFormData((prev) => {
      const exists = prev.memberIds.includes(userId);
      return {
        ...prev,
        memberIds: exists ? prev.memberIds.filter((id) => id !== userId) : [...prev.memberIds, userId],
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      setToast({ message: 'Project Name is required', type: 'error' });
      return;
    }
    if (!formData.clientId) {
      setToast({ message: 'Client / Company Name is required', type: 'error' });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: formData.title.trim(),
        description: formData.description.trim() || null,
        clientId: formData.clientId,
        managerId: formData.managerId || user?.id,
        startDate: formData.startDate ? new Date(formData.startDate).toISOString() : null,
        targetEndDate: formData.targetEndDate ? new Date(formData.targetEndDate).toISOString() : null,
        priority: formData.priority,
        status: formData.status,
        budget: Number(formData.budget) || 0,
        progressPercent: Number(formData.progressPercent) || 0,
        stagingUrl: formData.stagingUrl.trim() || null,
        liveUrl: formData.liveUrl.trim() || null,
        internalNotes: formData.internalNotes.trim() || null,
        memberIds: formData.memberIds,
      };

      if (editingProject) {
        await api.put(`/projects/${editingProject.id}`, payload);
        setToast({ message: `Project ${editingProject.projectId} updated successfully`, type: 'success' });
      } else {
        const res = await api.post('/projects', payload);
        setToast({ message: res.data.message || 'Project created successfully', type: 'success' });
      }
      setIsModalOpen(false);
      fetchProjects();
    } catch (err: any) {
      setToast({ message: err?.response?.data?.message || 'Failed to save project', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!deletingProject) return;
    try {
      await api.delete(`/projects/${deletingProject.id}`);
      setToast({ message: `Project ${deletingProject.projectId} deleted permanently`, type: 'success' });
      setDeletingProject(null);
      fetchProjects();
    } catch (err: any) {
      setToast({ message: err?.response?.data?.message || 'Failed to delete project', type: 'error' });
    }
  };

  const getPriorityBadge = (priority?: Priority) => {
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

  const getStatusBadge = (status: ProjectStatus) => {
    switch (status) {
      case 'COMPLETED':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
            Completed
          </span>
        );
      case 'IN_PROGRESS':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-800 border border-blue-200">
            Active
          </span>
        );
      case 'TESTING':
      case 'IN_REVIEW':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 text-purple-800 border border-purple-200">
            In Review
          </span>
        );
      case 'ON_HOLD':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-200">
            On Hold
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 border border-rose-200">
            Cancelled
          </span>
        );
      case 'PLANNING':
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-700 border border-slate-200">
            Planning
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
            <span>Project Deliveries & Team Workspaces</span>
            <span className="text-xs bg-brand-50 text-brand-700 px-2.5 py-0.5 rounded-full font-bold border border-brand-200">
              {projects.length} Projects
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            End-to-end client projects, milestone sprints, team member assignments and production deployments
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Project</span>
          </button>
        )}
      </div>

      {/* ── Filters Bar ── */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
          {/* Search */}
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by project name, ID, or client..."
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          </div>

          {/* Status Filter */}
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 font-semibold focus:border-brand-500"
          >
            <option value="ALL">All Project Statuses</option>
            <option value="PLANNING">Planning</option>
            <option value="IN_PROGRESS">Active (In Progress)</option>
            <option value="IN_REVIEW">In Review</option>
            <option value="ON_HOLD">On Hold</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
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
        </div>

        {(search || filterStatus !== 'ALL' || filterPriority !== 'ALL') && (
          <button
            onClick={() => {
              setSearch('');
              setFilterStatus('ALL');
              setFilterPriority('ALL');
            }}
            className="text-xs text-rose-600 hover:text-rose-800 font-bold flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>Reset Filters</span>
          </button>
        )}
      </div>

      {/* ── Project Cards Grid ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {loading ? (
          <div className="col-span-2 p-12 text-center text-xs text-slate-400">Loading projects...</div>
        ) : projects.length === 0 ? (
          <div className="col-span-2 p-12 text-center bg-white rounded-2xl border border-slate-200 shadow-2xs">
            <FolderGit2 className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="font-bold text-slate-700 text-sm">No Projects Found</p>
            <p className="text-xs text-slate-400 mt-1">
              {isAdmin ? 'Click "Create New Project" to initiate a client project.' : 'No active projects assigned to you.'}
            </p>
          </div>
        ) : (
          projects.map((p) => (
            <div
              key={p.id}
              onClick={() => setWorkspaceProjectId(p.id)}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4 hover:border-brand-300 hover:shadow-md transition group cursor-pointer"
            >
              {/* Header */}
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <span className="font-mono text-xs font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md border border-brand-200">
                      {p.projectId}
                    </span>
                    {getStatusBadge(p.status)}
                    {getPriorityBadge(p.priority)}
                    {p.isOverdue && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                        <AlertTriangle className="w-2.5 h-2.5" /> Overdue
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-brand-700 transition">
                    {p.title}
                  </h3>
                  <div className="flex items-center gap-1 text-xs text-slate-500 mt-0.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    <span>{p.client?.companyName}</span>
                  </div>
                </div>

                <div className="text-right flex flex-col items-end">
                  <span className="text-xl font-black text-brand-600">{p.progressPercent}%</span>
                  <span className="text-[10px] text-slate-400 font-bold block">Progress</span>
                </div>
              </div>

              {/* Description */}
              {p.description && (
                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed bg-slate-50/70 p-2.5 rounded-xl border border-slate-100">
                  {p.description}
                </p>
              )}

              {/* Progress Bar */}
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-brand-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${p.progressPercent}%` }}
                ></div>
              </div>

              {/* Manager & Team Members */}
              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Manager:</span>
                  <span className="font-bold text-slate-800">{p.manager?.name || 'Unassigned'}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Team:</span>
                  {!p.members || p.members.length === 0 ? (
                    <span className="text-slate-400 text-[11px] italic">No members assigned</span>
                  ) : (
                    <div className="flex items-center -space-x-1.5">
                      {p.members.slice(0, 4).map((m) => (
                        <div
                          key={m.id}
                          className="w-5 h-5 rounded-full bg-slate-900 text-white text-[9px] font-bold border border-white flex items-center justify-center"
                          title={m.user?.name}
                        >
                          {m.user?.name?.[0] || 'U'}
                        </div>
                      ))}
                      {p.members.length > 4 && (
                        <span className="text-[9px] font-bold text-slate-500 pl-2">
                          +{p.members.length - 4} more
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Deadlines & URLs */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                <div className="flex items-center gap-3">
                  {p.startDate && (
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      Start: {new Date(p.startDate).toLocaleDateString()}
                    </span>
                  )}
                  {p.targetEndDate && (
                    <span className="flex items-center gap-1 font-semibold text-slate-700">
                      <Clock className="w-3 h-3 text-amber-500" />
                      Due: {new Date(p.targetEndDate).toLocaleDateString()}
                    </span>
                  )}
                </div>

                {/* Workspace & Admin/Manager Controls */}
                <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => setWorkspaceProjectId(p.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-700 font-bold text-[11px] transition"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>View Details</span>
                  </button>
                  {(isAdmin || p.canManage) && (
                    <button
                      onClick={() => openEditModal(p)}
                      className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                      title="Edit Project"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {isAdmin && (
                    <button
                      onClick={() => setDeletingProject(p)}
                      className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                      title="Delete Project"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ── CREATE / EDIT PROJECT MODAL ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 flex items-center justify-center font-bold">
                  <FolderGit2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {editingProject ? `Edit Project ${editingProject.projectId}` : 'Create New Project'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Assign manager, team members, priorities and delivery milestones
                  </p>
                </div>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Project Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Project Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g. Paranjape Schemes Enterprise Booking & Tenant CRM"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
                />
              </div>

              {/* Project Description */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Project Description</label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Overview of scope, deliverables, and architecture..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
                />
              </div>

              {/* Client & Project Manager */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Client / Company Name <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={formData.clientId}
                    onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 bg-white"
                  >
                    <option value="">Select Client...</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.companyName} ({c.clientId})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Project Manager</label>
                  <select
                    value={formData.managerId}
                    onChange={(e) => setFormData({ ...formData, managerId: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 bg-white"
                  >
                    <option value="">Select Manager...</option>
                    {staffList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.employeeId || s.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Priority & Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Project Priority</label>
                  <select
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: e.target.value as Priority })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 bg-white font-semibold"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Project Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as ProjectStatus })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 bg-white font-semibold"
                  >
                    <option value="PLANNING">Planning</option>
                    <option value="IN_PROGRESS">Active (In Progress)</option>
                    <option value="IN_REVIEW">In Review</option>
                    <option value="TESTING">Testing / QA</option>
                    <option value="ON_HOLD">On Hold</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </div>
              </div>

              {/* Start Date & Deadline */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Project Start Date</label>
                  <input
                    type="date"
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Project Deadline</label>
                  <input
                    type="date"
                    value={formData.targetEndDate}
                    onChange={(e) => setFormData({ ...formData, targetEndDate: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
                  />
                </div>
              </div>

              {/* Progress Percentage & Budget */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Progress Percentage (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={formData.progressPercent}
                    onChange={(e) => setFormData({ ...formData, progressPercent: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Budget (₹ INR)</label>
                  <input
                    type="number"
                    value={formData.budget}
                    onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
                    placeholder="e.g. 500000"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
                  />
                </div>
              </div>

              {/* Assign Team Members (Multi-select) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                  <span>Assign Team Members ({formData.memberIds.length} Selected)</span>
                  <span className="text-[10px] text-slate-400 font-normal">Click to toggle</span>
                </label>
                <div className="p-2.5 border border-slate-200 rounded-xl max-h-32 overflow-y-auto grid grid-cols-2 gap-1.5 bg-slate-50">
                  {staffList.map((s) => {
                    const isSelected = formData.memberIds.includes(s.id);
                    return (
                      <button
                        type="button"
                        key={s.id}
                        onClick={() => toggleMemberSelection(s.id)}
                        className={`p-1.5 rounded-lg text-xs font-semibold text-left flex items-center justify-between border transition ${
                          isSelected
                            ? 'bg-brand-50 border-brand-500 text-brand-800'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="truncate">{s.name}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-brand-600 flex-shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs transition disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : editingProject ? 'Update Project' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DELETE CONFIRMATION DIALOG ── */}
      {deletingProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-3">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-extrabold text-slate-900 mb-1">
              Delete Project {deletingProject.projectId}?
            </h3>
            <p className="text-xs text-slate-500 mb-4 leading-relaxed">
              Are you sure you want to permanently delete "{deletingProject.title}"? Associated milestones and records will be removed.
            </p>

            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setDeletingProject(null)}
                className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteProject}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Project Workspace Modal */}
      {workspaceProjectId && (
        <ProjectWorkspaceModal
          key={workspaceProjectId}
          projectId={workspaceProjectId}
          currentUserId={user?.id}
          userRole={user?.role}
          staffList={staffList}
          projectsList={projects.map((p) => ({
            id: p.id,
            projectId: p.projectId,
            title: p.title,
            status: p.status,
          }))}
          onClose={() => setWorkspaceProjectId(null)}
          onProjectUpdated={fetchProjects}
          onEditProjectDetails={(proj) => {
            setWorkspaceProjectId(null);
            openEditModal(proj);
          }}
          onToast={(type, text) => setToast({ type, message: text })}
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
