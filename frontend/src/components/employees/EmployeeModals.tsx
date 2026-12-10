import React, { useEffect, useState } from 'react';
import { X, KeyRound, AlertTriangle, ShieldAlert, User as UserIcon } from 'lucide-react';
import api from '../../services/api';
import { Role, User } from '../../types';

interface EmployeeAvatarProps {
  userId: string;
  name: string;
  avatarUrl?: string | null;
  sizeClass?: string;
  textClass?: string;
  refreshKey?: number;
}

export const EmployeeAvatar: React.FC<EmployeeAvatarProps> = ({
  userId,
  name,
  avatarUrl,
  sizeClass = 'w-9 h-9',
  textClass = 'text-xs',
  refreshKey = 0,
}) => {
  const [blobSrc, setBlobSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    if (!avatarUrl || !userId) {
      setBlobSrc(null);
      return;
    }

    if (avatarUrl.startsWith('http://') || avatarUrl.startsWith('https://')) {
      setBlobSrc(avatarUrl);
      return;
    }

    api
      .get(`/users/employees/${userId}/photo?v=${refreshKey}`, { responseType: 'blob' })
      .then((res) => {
        if (!active) return;
        objectUrl = window.URL.createObjectURL(res.data);
        setBlobSrc(objectUrl);
      })
      .catch(() => {
        if (active) setBlobSrc(null);
      });

    return () => {
      active = false;
      if (objectUrl) window.URL.revokeObjectURL(objectUrl);
    };
  }, [userId, avatarUrl, refreshKey]);

  const initials = (name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  if (blobSrc) {
    return (
      <img
        src={blobSrc}
        alt={name}
        className={`${sizeClass} rounded-full object-cover border border-slate-200 shadow-2xs shrink-0 bg-slate-100`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full bg-gradient-to-br from-brand-600 to-cyan-600 text-white font-bold ${textClass} flex items-center justify-center shrink-0 shadow-2xs`}
    >
      {initials || <UserIcon className="w-4 h-4" />}
    </div>
  );
};

interface EmployeeFormModalProps {
  employee: User | null;
  managers: Array<{ id: string; name: string; employeeId?: string | null }>;
  isSuperAdmin: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export const EmployeeFormModal: React.FC<EmployeeFormModalProps> = ({
  employee,
  managers,
  isSuperAdmin,
  onClose,
  onSuccess,
  onError,
}) => {
  const isEditing = Boolean(employee);
  const prof = employee?.employeeProfile;

  const [formData, setFormData] = useState({
    name: employee?.name || '',
    email: employee?.email || '',
    phone: employee?.phone || '',
    role: (employee?.role || 'EMPLOYEE') as Role,
    designation: prof?.designation || employee?.designation || 'Executive',
    department: prof?.department || employee?.department || 'Technology & Sales',
    joiningDate: prof?.joiningDate
      ? prof.joiningDate.split('T')[0]
      : new Date().toISOString().split('T')[0],
    reportingManagerId: prof?.reportingManagerId || '',
    employmentStatus:
      prof?.employmentStatus || (employee?.isActive === false ? 'INACTIVE' : 'ACTIVE'),
    employmentType: prof?.employmentType || 'FULL_TIME',
    personalEmail: prof?.personalEmail || '',
    workLocation: prof?.workLocation || 'Pune, Maharashtra',
    monthlySalary: prof?.monthlySalary != null ? String(prof.monthlySalary) : '',
    probationPeriod: prof?.probationPeriod || '3 Months',
    bloodGroup: prof?.bloodGroup || '',
    address: prof?.address || '',
    emergencyContact: prof?.emergencyContact || '',
    notes: prof?.notes || '',
    password: '',
  });
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);

    try {
      let targetId = employee?.id;
      if (isEditing && employee) {
        const res = await api.put(`/users/employees/${employee.id}`, {
          name: formData.name.trim(),
          email: formData.email.trim(),
          phone: formData.phone.trim() || null,
          role: formData.role,
          designation: formData.designation.trim(),
          department: formData.department.trim(),
          joiningDate: formData.joiningDate || null,
          reportingManagerId: formData.reportingManagerId || null,
          employmentStatus: formData.employmentStatus,
          employmentType: formData.employmentType,
          personalEmail: formData.personalEmail.trim() || null,
          workLocation: formData.workLocation.trim() || null,
          monthlySalary: formData.monthlySalary ? Number(formData.monthlySalary) : null,
          probationPeriod: formData.probationPeriod.trim() || null,
          bloodGroup: formData.bloodGroup.trim() || null,
          address: formData.address.trim() || null,
          emergencyContact: formData.emergencyContact.trim() || null,
          notes: formData.notes.trim() || null,
        });
        targetId = res.data?.data?.id || employee.id;
      } else {
        const res = await api.post('/users/employees', {
          name: formData.name.trim(),
          email: formData.email.trim(),
          phone: formData.phone.trim() || null,
          role: formData.role,
          designation: formData.designation.trim(),
          department: formData.department.trim(),
          joiningDate: formData.joiningDate || null,
          reportingManagerId: formData.reportingManagerId || null,
          employmentStatus: formData.employmentStatus,
          employmentType: formData.employmentType,
          personalEmail: formData.personalEmail.trim() || null,
          workLocation: formData.workLocation.trim() || null,
          monthlySalary: formData.monthlySalary ? Number(formData.monthlySalary) : null,
          probationPeriod: formData.probationPeriod.trim() || null,
          bloodGroup: formData.bloodGroup.trim() || null,
          address: formData.address.trim() || null,
          emergencyContact: formData.emergencyContact.trim() || null,
          notes: formData.notes.trim() || null,
          password: formData.password.trim() || 'CodesSeven@123',
        });
        targetId = res.data?.data?.id;
      }

      if (photoFile && targetId) {
        const fd = new FormData();
        fd.append('photo', photoFile);
        await api.post(`/users/employees/${targetId}/photo`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }

      onSuccess(
        isEditing
          ? `Employee ${employee?.employeeId || employee?.name} updated successfully`
          : 'New employee account created successfully'
      );
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to save employee record');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              {isEditing
                ? `Edit Employee ${employee?.employeeId || ''}`
                : 'Add Staff Account'}
            </h3>
            <p className="text-xs text-slate-500">
              {isEditing
                ? 'Update employee profile, RBAC permissions, and reporting details'
                : 'Employee ID is generated atomically (CS-EMP-XXXXXX)'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Rahul Sharma"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Company Email *</label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="name@codesseven.com"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number</label>
              <input
                type="text"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="+91 98220 12345"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">System Role & RBAC *</label>
              <select
                value={formData.role}
                onChange={(e) => setFormData({ ...formData, role: e.target.value as Role })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 font-bold bg-white"
              >
                <option value="EMPLOYEE">Employee (Assigned Records Only)</option>
                <option value="SALES_MANAGER">Sales Manager (Sales Team Records)</option>
                <option value="ACCOUNTS">Accounts / Finance (Invoices & Payments)</option>
                <option value="ADMIN">Admin (Operational Management)</option>
                {isSuperAdmin && <option value="SUPER_ADMIN">Super Admin (Universal Access)</option>}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Designation</label>
              <input
                type="text"
                value={formData.designation}
                onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Department</label>
              <input
                type="text"
                value={formData.department}
                onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                placeholder="Technology, Sales, Finance..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Joining Date</label>
              <input
                type="date"
                value={formData.joiningDate}
                onChange={(e) => setFormData({ ...formData, joiningDate: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Reporting Manager</label>
              <select
                value={formData.reportingManagerId}
                onChange={(e) => setFormData({ ...formData, reportingManagerId: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 bg-white"
              >
                <option value="">No Reporting Manager</option>
                {managers
                  .filter((m) => m.id !== employee?.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.employeeId ? `(${m.employeeId})` : ''}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Employment Status</label>
              <select
                value={formData.employmentStatus}
                onChange={(e) => setFormData({ ...formData, employmentStatus: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 bg-white font-semibold"
              >
                <option value="ACTIVE">Active</option>
                <option value="PROBATION">Probation</option>
                <option value="ON_LEAVE">On Leave</option>
                <option value="INACTIVE">Inactive</option>
                <option value="TERMINATED">Terminated</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Employment Type</label>
              <select
                value={formData.employmentType}
                onChange={(e) => setFormData({ ...formData, employmentType: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 bg-white font-semibold"
              >
                <option value="FULL_TIME">Full-time</option>
                <option value="PART_TIME">Part-time</option>
                <option value="INTERN">Intern</option>
                <option value="CONTRACT">Contract</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Work Location</label>
              <input
                type="text"
                value={formData.workLocation}
                onChange={(e) => setFormData({ ...formData, workLocation: e.target.value })}
                placeholder="Pune, Maharashtra"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Monthly Salary / Stipend (₹)</label>
              <input
                type="number"
                min={0}
                value={formData.monthlySalary}
                onChange={(e) => setFormData({ ...formData, monthlySalary: e.target.value })}
                placeholder="e.g. 55000"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Personal Email</label>
              <input
                type="email"
                value={formData.personalEmail}
                onChange={(e) => setFormData({ ...formData, personalEmail: e.target.value })}
                placeholder="personal@gmail.com"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Blood Group</label>
              <input
                type="text"
                value={formData.bloodGroup}
                onChange={(e) => setFormData({ ...formData, bloodGroup: e.target.value })}
                placeholder="e.g. O+, B+"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Emergency Contact</label>
              <input
                type="text"
                value={formData.emergencyContact}
                onChange={(e) => setFormData({ ...formData, emergencyContact: e.target.value })}
                placeholder="Name / Relation / +91..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>
          </div>

          {!isEditing && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Initial Login Password (optional, default: CodesSeven@123)
              </label>
              <input
                type="password"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                placeholder="Leave blank for default password"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Residential Address</label>
            <textarea
              rows={2}
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              placeholder="Full residential address"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Profile Photo (JPG, PNG, WEBP)
              </label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp"
                onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-brand-50 file:text-brand-700"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Admin / HR Notes</label>
              <input
                type="text"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Internal HR notes (Admin only)"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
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
              className="px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs disabled:opacity-50"
            >
              {submitting ? 'Saving...' : isEditing ? 'Update Employee' : 'Save Employee'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ResetEmployeePasswordModalProps {
  employee: User;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export const ResetEmployeePasswordModal: React.FC<ResetEmployeePasswordModalProps> = ({
  employee,
  onClose,
  onSuccess,
  onError,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      onError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      onError('New password and confirmation do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post(`/users/employees/${employee.id}/reset-password`, {
        newPassword,
      });
      onSuccess(res.data.message || 'Password reset successfully');
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to reset employee password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-amber-50 text-amber-700">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Reset Employee Password</h3>
              <p className="text-[11px] text-slate-500">
                {employee.name} ({employee.employeeId || employee.email})
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose}>
            <X className="w-4 h-4 text-slate-400" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">New Password *</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Confirm New Password *</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
            />
          </div>
          <p className="text-[11px] text-slate-500">
            All active login sessions for this employee will be revoked immediately.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-bold rounded-xl bg-amber-600 hover:bg-amber-700 text-white"
            >
              {submitting ? 'Resetting...' : 'Reset Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface DeleteEmployeeConfirmModalProps {
  employee: User;
  onClose: () => void;
  onSuccess: (message: string, softDeleted: boolean) => void;
  onError: (message: string) => void;
}

export const DeleteEmployeeConfirmModal: React.FC<DeleteEmployeeConfirmModalProps> = ({
  employee,
  onClose,
  onSuccess,
  onError,
}) => {
  const [deleting, setDeleting] = useState(false);

  const handleConfirm = async () => {
    setDeleting(true);
    try {
      const res = await api.delete(`/users/employees/${employee.id}`);
      onSuccess(
        res.data.message || 'Employee removed',
        Boolean(res.data.softDeleted)
      );
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to delete employee');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Confirm Employee Removal
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Are you sure you want to remove{' '}
              <span className="font-bold text-slate-900">{employee.name}</span> (
              <span className="font-mono">{employee.employeeId || employee.email}</span>)?
            </p>
            <div className="mt-3 p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2 text-[11px] text-amber-800">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                If this employee has linked financial, project, task, or CRM records, they will be
                <strong> safely deactivated (soft-deleted)</strong> to preserve audit integrity.
              </span>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 text-slate-600"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleConfirm}
            className="px-4 py-2 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
          >
            {deleting ? 'Processing...' : 'Confirm Delete / Deactivate'}
          </button>
        </div>
      </div>
    </div>
  );
};
