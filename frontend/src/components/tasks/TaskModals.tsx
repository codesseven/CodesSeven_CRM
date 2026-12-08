import React, { useState, useMemo } from 'react';
import { Task, Priority, TaskChecklistItem, TaskAssignment } from '../../types';
import api from '../../services/api';
import { MultiEmployeeSelect } from './MultiEmployeeSelect';
import { StagedFilesDropzone, TaskAttachmentGallery } from './TaskAttachmentSection';
import {
  X,
  CheckCircle2,
  Clock,
  User,
  Users,
  FolderGit2,
  Paperclip,
  Send,
  Trash2,
  Edit,
  ShieldCheck,
  AlertCircle,
  Check,
  RotateCcw,
  Plus,
  ListChecks,
  Tag,
  MessageSquare,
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

export const TASK_CATEGORY_OPTIONS = [
  { value: 'DEVELOPMENT', label: 'Development' },
  { value: 'BUG_FIX', label: 'Bug Fix' },
  { value: 'TESTING', label: 'Testing' },
  { value: 'DESIGN', label: 'Design' },
  { value: 'DOCUMENTATION', label: 'Documentation' },
  { value: 'OTHER', label: 'Other' },
];

export function formatCategoryLabel(cat?: string): string {
  const found = TASK_CATEGORY_OPTIONS.find((c) => c.value === cat);
  return found ? found.label : cat || 'Other';
}

function getAssignmentStatusBadge(status: string) {
  switch (status) {
    case 'COMPLETED':
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
          Completed
        </span>
      );
    case 'REVIEW':
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 text-purple-800 border border-purple-200">
          Review
        </span>
      );
    case 'IN_PROGRESS':
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-800 border border-blue-200">
          In Progress
        </span>
      );
    case 'TODO':
    default:
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-200">
          Pending
        </span>
      );
  }
}

// ─────────────────────────────────────────────────────────────
// 1. CREATE / EDIT TASK MODAL
// ─────────────────────────────────────────────────────────────
interface CreateEditTaskModalProps {
  task: Task | null;
  isAdmin: boolean;
  canAssignTeam?: boolean;
  defaultProjectId?: string;
  milestonesList?: { id: string; title: string }[];
  projectTasksList?: { id: string; taskId: string; title: string }[];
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
  canAssignTeam,
  defaultProjectId,
  milestonesList = [],
  projectTasksList = [],
  currentUserId,
  staffList,
  projectsList,
  onClose,
  onSuccess,
  onError,
}) => {
  const isEditing = !!task;
  const allowAssignMulti = canAssignTeam ?? isAdmin;

  const initialAssigneeIds = useMemo(() => {
    if (task?.assignments && task.assignments.length > 0) {
      return Array.from(new Set(task.assignments.map((a) => a.userId)));
    }
    if (task?.assignedToId || task?.assignedTo?.id) {
      return [task.assignedToId || task.assignedTo.id];
    }
    if (!allowAssignMulti && currentUserId) return [currentUserId];
    return [];
  }, [task, allowAssignMulti, currentUserId]);

  const [formData, setFormData] = useState({
    title: task?.title || '',
    description: task?.description || '',
    category: task?.category || 'DEVELOPMENT',
    projectId: task?.projectId || task?.project?.id || defaultProjectId || '',
    milestoneId: task?.milestoneId || '',
    dependsOnTaskId: task?.dependsOnTaskId || '',
    priority: task?.priority || 'MEDIUM',
    status: task?.status || 'TODO',
    startDate: task?.startDate ? task.startDate.split('T')[0] : new Date().toISOString().split('T')[0],
    dueDate: task?.dueDate ? task.dueDate.split('T')[0] : '',
    attachments: task?.attachments ? String(task.attachments) : '',
    internalRemarks: task?.internalRemarks || '',
  });

  const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<string[]>(initialAssigneeIds);
  const [checklist, setChecklist] = useState<TaskChecklistItem[]>(
    Array.isArray(task?.checklist) ? task!.checklist! : []
  );
  const [newChecklistText, setNewChecklistText] = useState('');
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleAddChecklistItem = () => {
    const trimmed = newChecklistText.trim();
    if (!trimmed) return;
    setChecklist((prev) => [
      ...prev,
      { id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text: trimmed, completed: false },
    ]);
    setNewChecklistText('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (!formData.title.trim()) {
      onError('Task title is required');
      return;
    }

    if (allowAssignMulti && selectedAssigneeIds.length === 0) {
      onError('Please select at least one employee to assign this task.');
      return;
    }

    setSubmitting(true);
    try {
      if (isEditing && task) {
        const payload: any = {
          title: formData.title.trim(),
          description: formData.description.trim() || null,
          category: formData.category,
          projectId: formData.projectId || null,
          milestoneId: formData.milestoneId || null,
          dependsOnTaskId: formData.dependsOnTaskId || null,
          priority: formData.priority,
          status: formData.status,
          startDate: formData.startDate ? new Date(formData.startDate).toISOString() : null,
          dueDate: formData.dueDate ? new Date(formData.dueDate).toISOString() : null,
          attachments: formData.attachments.trim() || null,
          internalRemarks: formData.internalRemarks.trim() || null,
          checklist,
        };

        if (allowAssignMulti) {
          payload.assignedToIds = selectedAssigneeIds;
        }

        await api.put(`/tasks/${task.id}`, payload);

        if (stagedFiles.length > 0) {
          const fd = new FormData();
          stagedFiles.forEach((f) => fd.append('files', f));
          await api.post(`/tasks/${task.id}/attachments`, fd, {
            headers: { 'Content-Type': 'multipart/form-data' },
            onUploadProgress: (evt) => {
              if (evt.total) setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
            },
          });
        }

        onSuccess(`Task ${task.taskId} updated successfully`);
      } else {
        const fd = new FormData();
        fd.append('title', formData.title.trim());
        if (formData.description.trim()) fd.append('description', formData.description.trim());
        fd.append('category', formData.category);
        if (formData.projectId) fd.append('projectId', formData.projectId);
        if (formData.milestoneId) fd.append('milestoneId', formData.milestoneId);
        if (formData.dependsOnTaskId) fd.append('dependsOnTaskId', formData.dependsOnTaskId);
        fd.append('priority', formData.priority);
        fd.append('status', formData.status);
        if (formData.startDate) fd.append('startDate', new Date(formData.startDate).toISOString());
        if (formData.dueDate) fd.append('dueDate', new Date(formData.dueDate).toISOString());
        if (formData.attachments.trim()) fd.append('attachments', formData.attachments.trim());
        if (formData.internalRemarks.trim()) fd.append('internalRemarks', formData.internalRemarks.trim());
        if (checklist.length > 0) fd.append('checklist', JSON.stringify(checklist));
        if (allowAssignMulti) {
          fd.append('assignedToIds', JSON.stringify(selectedAssigneeIds));
        }

        stagedFiles.forEach((file) => fd.append('files', file));

        const res = await api.post('/tasks', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
          onUploadProgress: (evt) => {
            if (evt.total && stagedFiles.length > 0) {
              setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
            }
          },
        });
        onSuccess(res.data.message || 'New task created successfully');
      }
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to save task');
    } finally {
      setSubmitting(false);
      setUploadProgress(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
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
                {isEditing
                  ? 'Update deliverables, team assignments, and attachments'
                  : 'Assign task to one or multiple employees with deadlines & attachments'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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
              placeholder="e.g. Develop CRM Dashboard & Analytics Integration"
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
              placeholder="Detailed acceptance criteria, scope of work, or technical deliverables..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
            />
          </div>

          {/* Select Project & Task Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Task Category</label>
              <select
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 bg-white font-semibold"
              >
                {TASK_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Optional Milestone & Task Dependency Links */}
          {(milestonesList.length > 0 || projectTasksList.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {milestonesList.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Link to Milestone</label>
                  <select
                    value={formData.milestoneId}
                    onChange={(e) => setFormData({ ...formData, milestoneId: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 bg-white"
                  >
                    <option value="">No specific milestone</option>
                    {milestonesList.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {projectTasksList.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Depends On Task</label>
                  <select
                    value={formData.dependsOnTaskId}
                    onChange={(e) => setFormData({ ...formData, dependsOnTaskId: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 bg-white"
                  >
                    <option value="">No prerequisite dependency</option>
                    {projectTasksList
                      .filter((pt) => pt.id !== task?.id)
                      .map((pt) => (
                        <option key={pt.id} value={pt.id}>
                          {pt.taskId} - {pt.title}
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Multi-Employee Assignment */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Assign To Employees {allowAssignMulti && <span className="text-rose-500">*</span>}
            </label>
            {allowAssignMulti ? (
              <MultiEmployeeSelect
                staffList={staffList}
                selectedIds={selectedAssigneeIds}
                onChange={setSelectedAssigneeIds}
                disabled={submitting}
              />
            ) : (
              <div className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 text-slate-600 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>Assigned to yourself (Employee role)</span>
              </div>
            )}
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

          {/* Optional Checklist / Subtasks */}
          <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <ListChecks className="w-3.5 h-3.5 text-brand-600" />
                <span>Checklist / Subtasks (Optional)</span>
              </label>
              <span className="text-[10px] font-bold text-slate-500">{checklist.length} items</span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newChecklistText}
                onChange={(e) => setNewChecklistText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddChecklistItem();
                  }
                }}
                placeholder="Add a subtask or acceptance checklist item..."
                className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:border-brand-500"
              />
              <button
                type="button"
                onClick={handleAddChecklistItem}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {checklist.length > 0 && (
              <div className="space-y-1.5 max-h-32 overflow-y-auto pt-1">
                {checklist.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                  >
                    <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={item.completed}
                        onChange={() =>
                          setChecklist((prev) =>
                            prev.map((c) => (c.id === item.id ? { ...c, completed: !c.completed } : c))
                          )
                        }
                        className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                      />
                      <span className={`truncate ${item.completed ? 'line-through text-slate-400' : 'text-slate-700'}`}>
                        {item.text}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setChecklist((prev) => prev.filter((c) => c.id !== item.id))}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Multiple File Upload Dropzone */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Task Attachments (Documents & Images)
            </label>
            <StagedFilesDropzone
              files={stagedFiles}
              onAddFiles={(added) => setStagedFiles((prev) => [...prev, ...added])}
              onRemoveFile={(idx) => setStagedFiles((prev) => prev.filter((_, i) => i !== idx))}
              onValidationError={onError}
              uploadProgress={uploadProgress}
              disabled={submitting}
            />
          </div>

          {/* Deliverable Link & Internal Remarks */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Deliverable Link (Optional)
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={formData.attachments}
                  onChange={(e) => setFormData({ ...formData, attachments: e.target.value })}
                  placeholder="https://github.com/CodesSeven/repo/pull/42"
                  className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
                />
                <Paperclip className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Internal Remarks (Optional)
              </label>
              <input
                type="text"
                value={formData.internalRemarks}
                onChange={(e) => setFormData({ ...formData, internalRemarks: e.target.value })}
                placeholder="Coordination notes, sprint tag, or priority context..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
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
  onTaskUpdated?: () => void;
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
  onTaskUpdated,
  onEdit,
  onProgress,
  onReview,
  onDelete,
}) => {
  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [myStatus, setMyStatus] = useState<'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'COMPLETED'>('IN_PROGRESS');
  const [myNotes, setMyNotes] = useState('');
  const [savingMyProgress, setSavingMyProgress] = useState(false);

  const fetchTaskDetails = async () => {
    setLoading(true);
    setInlineError(null);
    try {
      const res = await api.get(`/tasks/${taskId}`);
      const loaded: Task = res.data.data;
      setTask(loaded);
      const mine = loaded.assignments?.find((a) => a.userId === currentUserId);
      if (mine) {
        setMyStatus(mine.status === 'CANCELLED' ? 'TODO' : mine.status);
        setMyNotes(mine.progressNotes || '');
      }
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

  const assignments: TaskAssignment[] = task.assignments || [];
  const isParticipant =
    task.assignedTo?.id === currentUserId ||
    task.assignedToId === currentUserId ||
    assignments.some((a) => a.userId === currentUserId);

  const completedCount = assignments.filter((a) => a.status === 'COMPLETED').length;
  const overallProgress =
    typeof task.progressPercent === 'number'
      ? task.progressPercent
      : assignments.length > 0
      ? Math.round((completedCount / assignments.length) * 100)
      : task.status === 'COMPLETED'
      ? 100
      : 0;

  const handleSaveMyProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingMyProgress) return;
    setSavingMyProgress(true);
    setInlineError(null);
    try {
      await api.patch(`/tasks/${task.id}/my-progress`, {
        status: myStatus,
        progressNotes: myNotes.trim(),
      });
      await fetchTaskDetails();
      onTaskUpdated?.();
    } catch (err: any) {
      setInlineError(err?.response?.data?.message || 'Failed to update progress');
    } finally {
      setSavingMyProgress(false);
    }
  };

  const handleToggleChecklistItem = async (itemId: string) => {
    if (!task.checklist || (!isParticipant && !isAdmin)) return;
    const updatedChecklist = task.checklist.map((item) =>
      item.id === itemId ? { ...item, completed: !item.completed } : item
    );
    setTask({ ...task, checklist: updatedChecklist });
    try {
      await api.put(`/tasks/${task.id}`, { checklist: updatedChecklist });
      onTaskUpdated?.();
    } catch (err: any) {
      setInlineError(err?.response?.data?.message || 'Failed to update checklist');
      fetchTaskDetails();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between pb-4 border-b border-slate-100 mb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="font-mono text-xs font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md border border-brand-200">
                {task.taskId}
              </span>
              {task.category && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 flex items-center gap-1">
                  <Tag className="w-2.5 h-2.5" />
                  {formatCategoryLabel(task.category)}
                </span>
              )}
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

        {inlineError && (
          <div className="mb-3 p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{inlineError}</span>
          </div>
        )}

        {/* Task Core Metadata Grid & Overall Progress Bar */}
        <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs mb-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Assigned Team</span>
              <div className="font-bold text-slate-800 flex items-center gap-1.5 mt-0.5">
                <Users className="w-3.5 h-3.5 text-brand-600" />
                <span>
                  {assignments.length > 0
                    ? `${assignments.length} Member${assignments.length > 1 ? 's' : ''}`
                    : task.assignedTo?.name || 'Unassigned'}
                </span>
              </div>
              <span className="text-[10px] text-slate-500">
                {assignments.length > 0 ? `${completedCount}/${assignments.length} completed` : ''}
              </span>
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

          <div className="pt-2 border-t border-slate-200/70">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 mb-1">
              <span>Overall Task Completion Progress</span>
              <span className="text-brand-700">{overallProgress}%</span>
            </div>
            <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  overallProgress === 100 ? 'bg-emerald-500' : 'bg-brand-600'
                }`}
                style={{ width: `${overallProgress}%` }}
              />
            </div>
          </div>
        </div>

        {/* Individual Employee Progress Breakdown */}
        {assignments.length > 0 && (
          <div className="mb-4">
            <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-brand-600" />
              <span>Employee-Wise Progress ({assignments.length})</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {assignments.map((assign) => {
                const isMe = assign.userId === currentUserId;
                return (
                  <div
                    key={assign.id}
                    className={`p-2.5 rounded-xl border text-xs ${
                      isMe ? 'bg-brand-50/40 border-brand-200' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-6 h-6 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                          {assign.user?.name?.[0] || 'U'}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate flex items-center gap-1">
                            <span>{assign.user?.name}</span>
                            {isMe && (
                              <span className="text-[9px] bg-brand-600 text-white px-1.5 rounded font-bold">
                                You
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {assign.user?.employeeId || assign.user?.role}
                          </div>
                        </div>
                      </div>
                      {getAssignmentStatusBadge(assign.status)}
                    </div>
                    {assign.progressNotes && (
                      <p className="text-[11px] text-slate-600 mt-1.5 pl-8 italic">
                        "{assign.progressNotes}"
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Inline Individual Progress Update (For Assigned Employee) */}
        {isParticipant && (
          <form
            onSubmit={handleSaveMyProgress}
            className="mb-4 p-3.5 bg-brand-50/50 border border-brand-200/80 rounded-xl space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-brand-900">
                Update My Individual Progress
              </span>
              <span className="text-[10px] text-brand-700 font-semibold">
                {assignments.length > 1
                  ? 'Updates only your assignment status; task completes when all assignees finish'
                  : 'Updates your task execution status'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={myStatus}
                onChange={(e) => setMyStatus(e.target.value as any)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-bold text-slate-700"
              >
                <option value="TODO">Pending</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="REVIEW">Review</option>
                <option value="COMPLETED">Completed</option>
              </select>
              <input
                type="text"
                value={myNotes}
                onChange={(e) => setMyNotes(e.target.value)}
                placeholder="Progress remarks..."
                className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingMyProgress}
                className="px-3.5 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-2xs disabled:opacity-50"
              >
                {savingMyProgress ? 'Updating...' : 'Save My Progress'}
              </button>
            </div>
          </form>
        )}

        {/* Description & Internal Remarks */}
        {task.description && (
          <div className="mb-4">
            <h4 className="text-xs font-bold text-slate-700 mb-1">Description & Requirements</h4>
            <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
              {task.description}
            </div>
          </div>
        )}

        {task.internalRemarks && (
          <div className="mb-4 p-3 bg-amber-50/70 rounded-xl border border-amber-200/80 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-amber-900 mb-0.5">
              <MessageSquare className="w-3.5 h-3.5 text-amber-600" />
              <span>Internal Remarks</span>
            </div>
            <p className="text-amber-800">{task.internalRemarks}</p>
          </div>
        )}

        {/* Interactive Checklist */}
        {Array.isArray(task.checklist) && task.checklist.length > 0 && (
          <div className="mb-4 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                <ListChecks className="w-3.5 h-3.5 text-brand-600" />
                <span>Checklist / Subtasks</span>
              </h4>
              <span className="text-[10px] font-bold text-slate-500">
                {task.checklist.filter((c) => c.completed).length}/{task.checklist.length} Done
              </span>
            </div>
            <div className="space-y-1.5">
              {task.checklist.map((item) => (
                <label
                  key={item.id}
                  className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={item.completed}
                    disabled={!isParticipant && !isAdmin}
                    onChange={() => handleToggleChecklistItem(item.id)}
                    className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span className={item.completed ? 'line-through text-slate-400' : 'text-slate-700'}>
                    {item.text}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Deliverable URL */}
        {task.attachments && (
          <div className="mb-4 p-3 bg-blue-50/50 rounded-xl border border-blue-200/60 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-blue-900 mb-1">
              <Paperclip className="w-3.5 h-3.5 text-blue-600" />
              <span>Deliverable / External Reference</span>
            </div>
            <p className="text-blue-800 font-mono text-[11px] break-all">{String(task.attachments)}</p>
          </div>
        )}

        {/* Private File Attachments Section with Thumbnails, Preview & Upload */}
        <div className="mb-4 pt-3 border-t border-slate-100">
          <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
            <Paperclip className="w-3.5 h-3.5 text-brand-600" />
            <span>Task Files & Attachments</span>
            <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-bold">
              {task.taskAttachments?.length || 0}
            </span>
          </h4>
          <TaskAttachmentGallery
            taskId={task.id}
            attachments={task.taskAttachments || []}
            canUpload={isParticipant || isAdmin}
            onUploaded={() => {
              fetchTaskDetails();
              onTaskUpdated?.();
            }}
            onError={(msg) => setInlineError(msg)}
          />
        </div>

        {/* Review Feedback Banner */}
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
            {(isParticipant || isAdmin) && (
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
            {isAdmin && (task.status === 'REVIEW' || assignments.some((a) => a.status === 'REVIEW')) && (
              <button
                onClick={() => onReview(task)}
                className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Review Work</span>
              </button>
            )}

            {(isParticipant || isAdmin) && task.status !== 'COMPLETED' && (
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
// 3. PROGRESS UPDATE & SUBMIT FOR REVIEW MODAL (Individual / Employee)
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
  const [actionType, setActionType] = useState<'PROGRESS' | 'IN_PROGRESS' | 'SUBMIT_REVIEW' | 'COMPLETE'>('PROGRESS');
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
        onSuccess(`Your work for ${task.taskId} has been submitted for Admin review.`);
      } else if (actionType === 'COMPLETE') {
        await api.patch(`/tasks/${task.id}/my-progress`, {
          status: 'COMPLETED',
          progressNotes: remarks.trim(),
        });
        onSuccess(`Your individual part of ${task.taskId} marked as completed.`);
      } else if (actionType === 'IN_PROGRESS') {
        await api.patch(`/tasks/${task.id}/my-progress`, {
          status: 'IN_PROGRESS',
          progressNotes: remarks.trim(),
        });
        onSuccess(`Your progress on ${task.taskId} updated to In Progress.`);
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
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Action to Perform</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => setActionType('PROGRESS')}
                className={`p-2 rounded-xl text-[11px] font-bold border text-center transition ${
                  actionType === 'PROGRESS'
                    ? 'border-brand-600 bg-brand-50 text-brand-700 shadow-xs'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Add Note
              </button>
              <button
                type="button"
                onClick={() => setActionType('IN_PROGRESS')}
                className={`p-2 rounded-xl text-[11px] font-bold border text-center transition ${
                  actionType === 'IN_PROGRESS'
                    ? 'border-blue-600 bg-blue-50 text-blue-700 shadow-xs'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                In Progress
              </button>
              <button
                type="button"
                onClick={() => setActionType('SUBMIT_REVIEW')}
                className={`p-2 rounded-xl text-[11px] font-bold border text-center transition ${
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
                className={`p-2 rounded-xl text-[11px] font-bold border text-center transition ${
                  actionType === 'COMPLETE'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700 shadow-xs'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Complete My Part
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Remarks / Progress Summary <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Tested API endpoints, uploaded documentation..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Deliverable URL / Reference (Optional)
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
          <p className="font-bold text-purple-900 mb-0.5">
            Assignees:{' '}
            {task.assignments && task.assignments.length > 0
              ? task.assignments.map((a) => a.user.name).join(', ')
              : task.assignedTo?.name}
          </p>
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
          Are you sure you want to permanently delete "{task.title}"? All assignments, attachments and activity history will be removed.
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
