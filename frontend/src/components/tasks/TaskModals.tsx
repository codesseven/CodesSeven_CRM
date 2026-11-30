import React, { useState } from 'react';
import { Task, Priority } from '../../types';
import api from '../../services/api';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Clock,
  User,
  FolderGit2,
  Paperclip,
  Send,
  Trash2,
  Edit,
  ShieldCheck,
  Building2,
  Calendar,
  AlertCircle,
  FileText,
  Check,
  RotateCcw,
  Plus
} from 'lucide-react';

export interface StaffOption {
  id: string;
  name: string;
  employeeId?: string;
  email?: string;
  role?: string;
  employeeProfile?: { designation?: string; department?: string };
}

export interface ProjectOption {
  id: string;
  projectId: string;
  title: string;
  status: string;
}

// ─────────────────────────────────────────────────────────────
// 1. CREATE / EDIT TASK MODAL
// ─────────────────────────────────────────────────────────────
interface CreateEditTaskModalProps {
  task: Task | null;
  isAdmin: boolean;
  currentUserId?: string;
  staffList: StaffOption[];
  projectsList: ProjectOption[];
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export const CreateEditTaskModal: React.FC<CreateEditTaskModalProps> = ({
  task,
  isAdmin,
  currentUserId,
  staffList,
  projectsList,
  onClose,
  onSuccess,
  onError,
}) => {
  const isEditing = !!task;

  const [formData, setFormData] = useState({
    title: task?.title || '',
    description: task?.description || '',
    projectId: task?.projectId || task?.project?.id || '',
    assignedToId: task?.assignedToId || task?.assignedTo?.id || (isAdmin ? (staffList[0]?.id || '') : currentUserId || ''),
    priority: task?.priority || 'MEDIUM',
    status: task?.status || 'TODO',
    startDate: task?.startDate ? task.startDate.split('T')[0] : new Date().toISOString().split('T')[0],
    dueDate: task?.dueDate ? task.dueDate.split('T')[0] : '',
    attachments: task?.attachments ? String(task.attachments) : '',
  });

  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      onError('Task title is required');
      return;
    }

    setSubmitting(true);
    try {
      const payload: any = {
        title: formData.title.trim(),
        description: formData.description.trim() || null,
        projectId: formData.projectId || null,
        priority: formData.priority,
        status: formData.status,
        startDate: formData.startDate ? new Date(formData.startDate).toISOString() : null,
        dueDate: formData.dueDate ? new Date(formData.dueDate).toISOString() : null,
        attachments: formData.attachments.trim() || null,
      };

      if (isAdmin) {
        payload.assignedToId = formData.assignedToId;
      }

      if (isEditing && task) {
        await api.put(`/tasks/${task.id}`, payload);
        onSuccess(`Task ${task.taskId} updated successfully`);
      } else {
        const res = await api.post('/tasks', payload);
        onSuccess(res.data.message || 'New task created successfully');
      }
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to save task');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-brand-50 border border-brand-200 text-brand-700 flex items-center justify-center font-bold text-sm">
              <FolderGit2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                {isEditing ? `Edit Task ${task?.taskId}` : 'Create New Task'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isEditing ? 'Update operational deliverables and status' : 'Assign task with deadlines to team employees'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Task Title */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Task Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="e.g. Implement Payment Gateway Webhook Verification"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
            />
          </div>

          {/* Task Description */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Task Description</label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Detailed acceptance criteria, instructions, or deliverables..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
            />
          </div>

          {/* Project & Assignee Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Select Project */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Select Project</label>
              <select
                value={formData.projectId}
                onChange={(e) => setFormData({ ...formData, projectId: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 bg-white"
              >
                <option value="">No Project (General CRM Task)</option>
                {projectsList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.projectId} - {p.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Assign To (Employee dropdown) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Assign To {isAdmin && <span className="text-rose-500">*</span>}
              </label>
              {isAdmin ? (
                <select
                  required
                  value={formData.assignedToId}
                  onChange={(e) => setFormData({ ...formData, assignedToId: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 bg-white"
                >
                  <option value="">Select Employee...</option>
                  {staffList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.employeeId || s.role})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 text-slate-600 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span>Assigned to yourself (Employee role)</span>
                </div>
              )}
            </div>
          </div>

          {/* Priority & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Priority</label>
              <select
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: e.target.value as Priority })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 bg-white font-semibold"
              >
                <option value="LOW">Low Priority</option>
                <option value="MEDIUM">Medium Priority</option>
                <option value="HIGH">High Priority</option>
                <option value="URGENT">Urgent (Critical)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Task Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 bg-white font-semibold"
              >
                <option value="TODO">Pending (To-Do)</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="REVIEW">Under Review</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>
          </div>

          {/* Start Date & Due Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                value={formData.startDate}
                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Due Date (Deadline)</label>
              <input
                type="date"
                value={formData.dueDate}
                onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>
          </div>

          {/* Attachments (Optional URL or File Name) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Attachments / Deliverable Link (Optional)
            </label>
            <div className="relative">
              <input
                type="text"
                value={formData.attachments}
                onChange={(e) => setFormData({ ...formData, attachments: e.target.value })}
                placeholder="e.g. https://github.com/CodesSeven/repo/pull/42 or file URL"
                className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
              <Paperclip className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            </div>
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs transition disabled:opacity-50"
            >
              {submitting ? 'Saving...' : isEditing ? 'Update Task' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────
// 2. VIEW TASK DETAILS & ACTIVITY TIMELINE MODAL
// ─────────────────────────────────────────────────────────────
interface ViewTaskModalProps {
  taskId: string;
  isAdmin: boolean;
  currentUserId?: string;
  onClose: () => void;
  onEdit: (task: Task) => void;
  onProgress: (task: Task) => void;
  onReview: (task: Task) => void;
  onDelete: (task: Task) => void;
}

export const ViewTaskModal: React.FC<ViewTaskModalProps> = ({
  taskId,
  isAdmin,
  currentUserId,
  onClose,
  onEdit,
  onProgress,
  onReview,
  onDelete,
}) => {
  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTaskDetails = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/tasks/${taskId}`);
      setTask(res.data.data);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to retrieve task details or access forbidden');
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    fetchTaskDetails();
  }, [taskId]);

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <div className="bg-white rounded-2xl p-8 max-w-sm w-full text-center shadow-2xl">
          <Clock className="w-8 h-8 text-brand-600 animate-spin mx-auto mb-3" />
          <p className="text-xs font-bold text-slate-700">Loading task details...</p>
        </div>
      </div>
    );
  }

  if (error || !task) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-rose-200 text-center">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-2" />
          <h4 className="text-sm font-extrabold text-slate-900 mb-1">Access Blocked</h4>
          <p className="text-xs text-rose-600 mb-4">{error}</p>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  const isAssignedToMe = task.assignedTo?.id === currentUserId || task.assignedToId === currentUserId;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between pb-4 border-b border-slate-100 mb-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="font-mono text-xs font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md border border-brand-200">
                {task.taskId}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                  task.status === 'COMPLETED'
                    ? 'bg-emerald-100 text-emerald-800'
                    : task.status === 'REVIEW'
                    ? 'bg-purple-100 text-purple-800 animate-pulse'
                    : task.status === 'IN_PROGRESS'
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {task.status}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  task.priority === 'URGENT'
                    ? 'bg-rose-100 text-rose-700 font-black'
                    : task.priority === 'HIGH'
                    ? 'bg-rose-50 text-rose-600'
                    : task.priority === 'MEDIUM'
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {task.priority} Priority
              </span>
            </div>
            <h2 className="text-base font-extrabold text-slate-900 leading-snug">{task.title}</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Task Core Metadata Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs mb-4">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Assigned Employee</span>
            <div className="font-bold text-slate-800 flex items-center gap-1.5 mt-0.5">
              <div className="w-4 h-4 rounded-full bg-brand-600 text-white text-[9px] font-bold flex items-center justify-center">
                {task.assignedTo?.name?.[0] || 'U'}
              </div>
              <span className="truncate">{task.assignedTo?.name || 'Unassigned'}</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono">{task.assignedTo?.employeeId || ''}</span>
          </div>

          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Linked Project</span>
            <p className="font-bold text-slate-800 mt-0.5 truncate">{task.project?.title || 'Standalone'}</p>
            {task.project?.projectId && (
              <span className="text-[10px] text-brand-700 font-mono">{task.project.projectId}</span>
            )}
          </div>

          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Start Date</span>
            <p className="font-bold text-slate-800 mt-0.5">
              {task.startDate ? new Date(task.startDate).toLocaleDateString() : 'Immediate'}
            </p>
          </div>

          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Deadline (Due Date)</span>
            <p className="font-bold text-slate-800 mt-0.5 flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400" />
              {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : 'No deadline'}
            </p>
          </div>
        </div>

        {/* Description */}
        {task.description && (
          <div className="mb-4">
            <h4 className="text-xs font-bold text-slate-700 mb-1">Description & Requirements</h4>
            <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
              {task.description}
            </div>
          </div>
        )}

        {/* Deliverables / Attachments */}
        {task.attachments && (
          <div className="mb-4 p-3 bg-blue-50/50 rounded-xl border border-blue-200/60 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-blue-900 mb-1">
              <Paperclip className="w-3.5 h-3.5 text-blue-600" />
              <span>Deliverable / Attachment Reference</span>
            </div>
            <p className="text-blue-800 font-mono text-[11px] break-all">{String(task.attachments)}</p>
          </div>
        )}

        {/* Review Feedback Banner (if rejected or approved) */}
        {task.reviewFeedback && (
          <div className="mb-4 p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-amber-900 mb-1">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
              <span>Admin Review Feedback</span>
            </div>
            <p className="text-amber-800">{task.reviewFeedback}</p>
          </div>
        )}

        {/* Activity & Progress Timeline Stream */}
        <div className="border-t border-slate-100 pt-4 mb-5">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <span>Activity & Progress Timeline</span>
              <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-bold">
                {task.activities?.length || 0}
              </span>
            </h4>
            {(isAssignedToMe || isAdmin) && (
              <button
                onClick={() => onProgress(task)}
                className="text-xs text-brand-600 hover:text-brand-800 font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Progress Note</span>
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {!task.activities || task.activities.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No progress logs recorded yet.</p>
            ) : (
              task.activities.map((act) => (
                <div key={act.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-brand-500"></span>
                      {act.user?.name || 'Staff User'}
                      <span className="text-[10px] text-slate-400 font-normal">({act.type})</span>
                    </span>
                    <span className="text-[10px] text-slate-400">{new Date(act.createdAt).toLocaleString()}</span>
                  </div>
                  {act.remarks && <p className="text-slate-600 pl-3 leading-relaxed">{act.remarks}</p>}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                onClick={() => onDelete(task)}
                className="px-3 py-1.5 text-rose-600 hover:bg-rose-50 text-xs font-bold rounded-lg transition flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* If task is in REVIEW and user is Admin -> show Review button */}
            {isAdmin && task.status === 'REVIEW' && (
              <button
                onClick={() => onReview(task)}
                className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Review Work</span>
              </button>
            )}

            {/* If assigned to me, show Progress/Submit button */}
            {(isAssignedToMe || isAdmin) && task.status !== 'COMPLETED' && (
              <button
                onClick={() => onProgress(task)}
                className="px-3.5 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Log Progress / Submit</span>
              </button>
            )}

            {isAdmin && (
              <button
                onClick={() => onEdit(task)}
                className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition flex items-center gap-1.5"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Edit Task</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────
// 3. PROGRESS UPDATE & SUBMIT FOR REVIEW MODAL (Employee)
// ─────────────────────────────────────────────────────────────
interface TaskProgressModalProps {
  task: Task;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export const TaskProgressModal: React.FC<TaskProgressModalProps> = ({
  task,
  onClose,
  onSuccess,
  onError,
}) => {
  const [remarks, setRemarks] = useState('');
  const [attachment, setAttachment] = useState('');
  const [actionType, setActionType] = useState<'PROGRESS' | 'SUBMIT_REVIEW' | 'COMPLETE'>('PROGRESS');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remarks.trim()) {
      onError('Please provide a progress update or remarks');
      return;
    }

    setSubmitting(true);
    try {
      if (actionType === 'SUBMIT_REVIEW') {
        await api.post(`/tasks/${task.id}/submit-review`, {
          remarks: remarks.trim(),
          attachment: attachment.trim() || undefined,
        });
        onSuccess(`Work for ${task.taskId} submitted for Admin review.`);
      } else if (actionType === 'COMPLETE') {
        await api.put(`/tasks/${task.id}`, {
          status: 'COMPLETED',
          completionRemarks: remarks.trim(),
        });
        onSuccess(`Task ${task.taskId} marked as completed.`);
      } else {
        await api.post(`/tasks/${task.id}/activities`, {
          remarks: remarks.trim(),
          attachment: attachment.trim() || undefined,
          type: 'PROGRESS_UPDATE',
        });
        onSuccess('Progress note logged to task timeline.');
      }
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to submit progress update');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Task Progress & Review</h3>
            <p className="text-[11px] text-slate-500">{task.taskId} - {task.title}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Action Choice */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Action to Perform</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setActionType('PROGRESS')}
                className={`p-2 rounded-xl text-xs font-bold border text-center transition ${
                  actionType === 'PROGRESS'
                    ? 'border-brand-600 bg-brand-50 text-brand-700 shadow-xs'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Progress Note
              </button>
              <button
                type="button"
                onClick={() => setActionType('SUBMIT_REVIEW')}
                className={`p-2 rounded-xl text-xs font-bold border text-center transition ${
                  actionType === 'SUBMIT_REVIEW'
                    ? 'border-purple-600 bg-purple-50 text-purple-700 shadow-xs'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Submit Review
              </button>
              <button
                type="button"
                onClick={() => setActionType('COMPLETE')}
                className={`p-2 rounded-xl text-xs font-bold border text-center transition ${
                  actionType === 'COMPLETE'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700 shadow-xs'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Complete Task
              </button>
            </div>
          </div>

          {/* Remarks */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Remarks / Progress Summary <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Tested all webhook signatures, verified database transaction rollbacks..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
            />
          </div>

          {/* Optional Attachment Reference */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Deliverable URL / File Reference (Optional)
            </label>
            <input
              type="text"
              value={attachment}
              onChange={(e) => setAttachment(e.target.value)}
              placeholder="e.g. https://github.com/CodesSeven/repo/commit/abc123"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs transition disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Save & Submit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────
// 4. ADMIN REVIEW MODAL (Super Admin / Admin)
// ─────────────────────────────────────────────────────────────
interface TaskReviewModalProps {
  task: Task;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export const TaskReviewModal: React.FC<TaskReviewModalProps> = ({
  task,
  onClose,
  onSuccess,
  onError,
}) => {
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleAction = async (action: 'APPROVE' | 'REJECT') => {
    setSubmitting(true);
    try {
      const res = await api.post(`/tasks/${task.id}/review`, {
        action,
        feedback: feedback.trim() || undefined,
      });
      onSuccess(res.data.message || (action === 'APPROVE' ? 'Task Approved' : 'Task Rejected'));
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to review task');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center font-bold">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Admin Quality Review</h3>
              <p className="text-[11px] text-slate-500">{task.taskId} - {task.title}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 bg-purple-50/50 rounded-xl border border-purple-200/60 text-xs mb-4">
          <p className="font-bold text-purple-900 mb-0.5">Submitted By: {task.assignedTo?.name}</p>
          {task.completionRemarks && (
            <p className="text-purple-800 text-[11px] italic">"{task.completionRemarks}"</p>
          )}
        </div>

        <div className="space-y-3 mb-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Admin Review Feedback / Revision Instructions
            </label>
            <textarea
              rows={3}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="e.g. Excellent work, all deliverables verified. OR: Please add unit tests for corner cases."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleAction('REJECT')}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition disabled:opacity-50 flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reject / Request Changes</span>
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleAction('APPROVE')}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition disabled:opacity-50 flex items-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Approve & Complete</span>
          </button>
        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────
// 5. DELETE TASK CONFIRMATION DIALOG (Super Admin Only)
// ─────────────────────────────────────────────────────────────
interface DeleteTaskDialogProps {
  task: Task;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export const DeleteTaskDialog: React.FC<DeleteTaskDialogProps> = ({
  task,
  onClose,
  onSuccess,
  onError,
}) => {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await api.delete(`/tasks/${task.id}`);
      onSuccess(`Task ${task.taskId} deleted permanently`);
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to delete task');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 text-center">
        <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-3">
          <Trash2 className="w-6 h-6" />
        </div>
        <h3 className="text-sm font-extrabold text-slate-900 mb-1">Delete Task {task.taskId}?</h3>
        <p className="text-xs text-slate-500 mb-4 leading-relaxed">
          Are you sure you want to permanently delete "{task.title}"? All activity history will be removed.
        </p>

        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition disabled:opacity-50"
          >
            {deleting ? 'Deleting...' : 'Delete Permanently'}
          </button>
        </div>
      </div>
    </div>
  );
};
