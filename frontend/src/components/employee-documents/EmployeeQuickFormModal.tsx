import React, { useState } from 'react';
import { Building2, Upload, UserCheck, X } from 'lucide-react';
import api from '../../services/api';
import { Role, User } from '../../types';

interface Props {
  employee?: User | null;
  managers: User[];
  brandSummary: {
    name: string;
    address: string;
    authorizedPersonName?: string;
    hasLogo?: boolean;
    hasSignature?: boolean;
    hasStamp?: boolean;
  } | null;
  onClose: () => void;
  onSuccess: (savedEmployee: User, message: string) => void;
  onError: (msg: string) => void;
}

export const EmployeeQuickFormModal: React.FC<Props> = ({
  employee,
  managers,
  brandSummary,
  onClose,
  onSuccess,
  onError,
}) => {
  const isEditing = Boolean(employee?.id);
  const prof = employee?.employeeProfile;

  const [formData, setFormData] = useState({
    name: employee?.name || '',
    email: employee?.email || '',
    personalEmail: prof?.personalEmail || '',
    phone: employee?.phone || '',
    address: prof?.address || '',
    role: (employee?.role || 'EMPLOYEE') as Role,
    designation: prof?.designation || employee?.designation || 'Software Engineer',
    department: prof?.department || employee?.department || 'Technology & Sales',
    employmentType: prof?.employmentType || 'FULL_TIME',
    joiningDate: prof?.joiningDate
      ? prof.joiningDate.split('T')[0]
      : new Date().toISOString().split('T')[0],
    reportingManagerId: prof?.reportingManagerId || '',
    workLocation: prof?.workLocation || 'Pune, Maharashtra',
    monthlySalary: prof?.monthlySalary != null ? String(prof.monthlySalary) : '',
    ctcAnnual: prof?.ctcAnnual != null ? String(prof.ctcAnnual) : '',
    internshipDuration: prof?.internshipDuration || '',
    internshipEndDate: prof?.internshipEndDate ? prof.internshipEndDate.split('T')[0] : '',
    probationPeriod: prof?.probationPeriod || '3 Months',
    bloodGroup: prof?.bloodGroup || '',
    lastWorkingDate: prof?.lastWorkingDate ? prof.lastWorkingDate.split('T')[0] : '',
    relievingDate: prof?.relievingDate ? prof.relievingDate.split('T')[0] : '',
    authorizedSignatory:
      prof?.authorizedSignatory || brandSummary?.authorizedPersonName || 'Authorized Signatory',
    signatoryDesignation: prof?.signatoryDesignation || 'Authorized Signatory',
    password: '',
  });
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSalaryChange = (val: string) => {
    const monthly = Number(val);
    setFormData((prev) => ({
      ...prev,
      monthlySalary: val,
      ctcAnnual:
        val && !Number.isNaN(monthly) && monthly > 0 ? String(Math.round(monthly * 12)) : prev.ctcAnnual,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);

    try {
      const payload = {
        name: formData.name.trim(),
        email: formData.email.trim(),
        personalEmail: formData.personalEmail.trim() || null,
        phone: formData.phone.trim() || null,
        address: formData.address.trim() || null,
        role: formData.role,
        designation: formData.designation.trim(),
        department: formData.department.trim(),
        employmentType: formData.employmentType,
        joiningDate: formData.joiningDate || null,
        reportingManagerId: formData.reportingManagerId || null,
        workLocation: formData.workLocation.trim() || null,
        monthlySalary: formData.monthlySalary ? Number(formData.monthlySalary) : null,
        ctcAnnual: formData.ctcAnnual ? Number(formData.ctcAnnual) : null,
        internshipDuration: formData.internshipDuration.trim() || null,
        internshipEndDate: formData.internshipEndDate || null,
        probationPeriod: formData.probationPeriod.trim() || null,
        bloodGroup: formData.bloodGroup.trim() || null,
        lastWorkingDate: formData.lastWorkingDate || null,
        relievingDate: formData.relievingDate || null,
        authorizedSignatory: formData.authorizedSignatory.trim() || null,
        signatoryDesignation: formData.signatoryDesignation.trim() || null,
        employmentStatus: prof?.employmentStatus || 'ACTIVE',
      };

      let savedUser: User;
      if (isEditing && employee) {
        const res = await api.put(`/users/employees/${employee.id}`, payload);
        savedUser = res.data.data;
      } else {
        const res = await api.post('/users/employees', {
          ...payload,
          password: formData.password.trim() || 'CodesSeven@123',
        });
        savedUser = res.data.data;
      }

      if (photoFile && savedUser?.id) {
        const fd = new FormData();
        fd.append('photo', photoFile);
        const photoRes = await api.post(`/users/employees/${savedUser.id}/photo`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        if (photoRes.data?.data?.avatarUrl) {
          savedUser.avatarUrl = photoRes.data.data.avatarUrl;
        }
      }

      onSuccess(
        savedUser,
        isEditing
          ? `${savedUser.name} (${savedUser.employeeId}) updated — templates auto-mapped.`
          : `${savedUser.name} (${savedUser.employeeId}) registered & mapped to all HR templates.`
      );
      onClose();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to save employee HR record');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center">
              <UserCheck size={20} />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                {isEditing
                  ? `Update HR Profile — ${employee?.employeeId || employee?.name}`
                  : 'Employee Quick Registration (Single-Entry Auto Mapping)'}
              </h3>
              <p className="text-xs text-slate-500">
                Enter employee details once to auto-populate ID cards, Offer, Appointment, Internship, Experience & Salary letters.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-200/60"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
          {/* 1. Basic Information */}
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-brand-700 mb-3">
              1. Basic Information
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Rajesh Kumar"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Official Email *</label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="rajesh@codesseven.com"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Personal Email</label>
                <input
                  type="email"
                  value={formData.personalEmail}
                  onChange={(e) => setFormData({ ...formData, personalEmail: e.target.value })}
                  placeholder="personal@gmail.com"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mobile Number</label>
                <input
                  type="text"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="+91 98220 12345"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Blood Group</label>
                <input
                  type="text"
                  value={formData.bloodGroup}
                  onChange={(e) => setFormData({ ...formData, bloodGroup: e.target.value })}
                  placeholder="O+ / B+ / A+"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Profile Photo (for ID Card)</label>
                <label className="flex items-center gap-2 px-3 py-2 text-xs border border-dashed border-slate-300 rounded-xl cursor-pointer hover:bg-slate-50 truncate">
                  <Upload size={14} className="text-brand-600 shrink-0" />
                  <span className="truncate">{photoFile ? photoFile.name : 'Upload photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
            </div>

            <div className="mt-3">
              <label className="block text-xs font-bold text-slate-700 mb-1">Current Address</label>
              <input
                type="text"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Street, Area, City, State, PIN"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          {/* 2. Professional Information */}
          <div className="pt-2 border-t border-slate-100">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-brand-700 mb-3">
              2. Professional Information
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Employment Type</label>
                <select
                  value={formData.employmentType}
                  onChange={(e) => setFormData({ ...formData, employmentType: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white font-semibold"
                >
                  <option value="FULL_TIME">Full-time</option>
                  <option value="PART_TIME">Part-time</option>
                  <option value="INTERN">Intern</option>
                  <option value="CONTRACT">Contract</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Designation *</label>
                <input
                  type="text"
                  required
                  value={formData.designation}
                  onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Department *</label>
                <input
                  type="text"
                  required
                  value={formData.department}
                  onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Joining Date</label>
                <input
                  type="date"
                  value={formData.joiningDate}
                  onChange={(e) => setFormData({ ...formData, joiningDate: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Reporting Manager</label>
                <select
                  value={formData.reportingManagerId}
                  onChange={(e) => setFormData({ ...formData, reportingManagerId: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                >
                  <option value="">Select Manager</option>
                  {managers
                    .filter((m) => m.id !== employee?.id)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.employeeId || m.role})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Work Location</label>
                <input
                  type="text"
                  value={formData.workLocation}
                  onChange={(e) => setFormData({ ...formData, workLocation: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {formData.employmentType === 'INTERN' ? 'Monthly Stipend (₹)' : 'Monthly Salary (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={formData.monthlySalary}
                  onChange={(e) => handleSalaryChange(e.target.value)}
                  placeholder="55000"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Annual CTC (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={formData.ctcAnnual}
                  onChange={(e) => setFormData({ ...formData, ctcAnnual: e.target.value })}
                  placeholder="660000"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Probation Period</label>
                <input
                  type="text"
                  value={formData.probationPeriod}
                  onChange={(e) => setFormData({ ...formData, probationPeriod: e.target.value })}
                  placeholder="3 Months"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              {formData.employmentType === 'INTERN' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Internship Duration</label>
                    <input
                      type="text"
                      value={formData.internshipDuration}
                      onChange={(e) => setFormData({ ...formData, internshipDuration: e.target.value })}
                      placeholder="6 Months"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Internship End Date</label>
                    <input
                      type="date"
                      value={formData.internshipEndDate}
                      onChange={(e) => setFormData({ ...formData, internshipEndDate: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">CRM Role</label>
                <select
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value as Role })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                >
                  <option value="EMPLOYEE">Employee</option>
                  <option value="SALES_MANAGER">Sales Manager</option>
                  <option value="ACCOUNTS">Accounts & Finance</option>
                  <option value="ADMIN">Admin / HR</option>
                </select>
              </div>
            </div>
          </div>

          {/* 3. Company & Signatory Information */}
          <div className="pt-2 border-t border-slate-100">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-brand-700 mb-3 flex items-center gap-1.5">
              <Building2 size={14} /> 3. Company & Authorized Signatory Mapping
            </h4>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 mb-3 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold text-slate-900">
                  {brandSummary?.name || 'CodesSeven Technologies'}
                </span>{' '}
                — {brandSummary?.address || 'Loaded from System Configuration'}
              </div>
              <span className="text-[11px] font-semibold text-emerald-700">
                Logo: {brandSummary?.hasLogo ? 'Configured' : 'Default'} • Stamp:{' '}
                {brandSummary?.hasStamp ? 'Configured' : 'Optional'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Authorized Signatory Name
                </label>
                <input
                  type="text"
                  value={formData.authorizedSignatory}
                  onChange={(e) => setFormData({ ...formData, authorizedSignatory: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Signatory Designation
                </label>
                <input
                  type="text"
                  value={formData.signatoryDesignation}
                  onChange={(e) => setFormData({ ...formData, signatoryDesignation: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-xs font-extrabold text-white bg-brand-600 hover:bg-brand-700 rounded-xl disabled:opacity-50"
            >
              {submitting
                ? 'Saving & Mapping...'
                : isEditing
                  ? 'Save & Update Templates'
                  : 'Register Employee & Map Templates'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
