import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { User } from '../types';
import {
  Plus,
  Search,
  Eye,
  Edit3,
  KeyRound,
  Trash2,
  UserCheck,
  UserX,
  X,
  Users,
  AlertCircle,
  FileBadge2,
} from 'lucide-react';
import { Toast } from '../components/leads/LeadModals';
import {
  EmployeeAvatar,
  EmployeeFormModal,
  ResetEmployeePasswordModal,
  DeleteEmployeeConfirmModal,
} from '../components/employees/EmployeeModals';

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PROBATION: 'bg-blue-50 text-blue-700 border-blue-200',
  ON_LEAVE: 'bg-amber-50 text-amber-700 border-amber-200',
  INACTIVE: 'bg-slate-100 text-slate-600 border-slate-300',
  TERMINATED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const EmployeesPage: React.FC = () => {
  const navigate = useNavigate();
  const { user: currentUser, isSuperAdmin, hasPermission } = useAuth();
  const canViewHrDocs = hasPermission('EMPLOYEE_DOCUMENTS', 'view');

  const [employees, setEmployees] = useState<User[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshAvatarKey, setRefreshAvatarKey] = useState(0);

  // Search & Filter states
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('ALL');
  const [filterDepartment, setFilterDepartment] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');

  // Modals
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<User | null>(null);
  const [resettingEmployee, setResettingEmployee] = useState<User | null>(null);
  const [deletingEmployee, setDeletingEmployee] = useState<User | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const fetchEmployees = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      if (filterRole !== 'ALL') params.append('role', filterRole);
      if (filterDepartment !== 'ALL') params.append('department', filterDepartment);
      if (filterStatus !== 'ALL') params.append('status', filterStatus);

      const res = await api.get(`/users/employees?${params.toString()}`);
      setEmployees(res.data.data || []);
      if (Array.isArray(res.data.departments)) {
        setDepartments(res.data.departments);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to retrieve employees directory');
    } finally {
      setLoading(false);
    }
  }, [search, filterRole, filterDepartment, filterStatus]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  const handleToggleStatus = async (emp: User) => {
    const nextActive = !emp.isActive;
    try {
      const res = await api.patch(`/users/employees/${emp.id}/status`, {
        isActive: nextActive,
      });
      setToast({
        message: res.data.message || `Employee status updated`,
        type: 'success',
      });
      fetchEmployees();
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.message || 'Failed to update employee status',
        type: 'error',
      });
    }
  };

  const openProfile = (emp: User) => {
    navigate(`/employees/${emp.employeeId || emp.id}`);
  };

  const canModifyTarget = (emp: User) =>
    isSuperAdmin || emp.role !== 'SUPER_ADMIN';

  const managerOptions = employees
    .filter((e) => e.isActive !== false)
    .map((e) => ({ id: e.id, name: e.name, employeeId: e.employeeId }));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Employee & Staff Directory</span>
            <span className="text-xs bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full font-bold border border-brand-200">
              {employees.length} Staff
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage staff accounts, designations, performance profiles and role-based access permissions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canViewHrDocs && (
            <button
              type="button"
              onClick={() => navigate('/employee-documents')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-sm transition"
            >
              <FileBadge2 className="w-4 h-4" />
              <span>HR Document Generator</span>
            </button>
          )}
          <button
            onClick={() => {
              setEditingEmployee(null);
              setIsFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>New Employee</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Employee ID, Name, Email, or Phone..."
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          </div>

          <select
            value={filterRole}
            onChange={(e) => setFilterRole(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 font-semibold focus:border-brand-500"
          >
            <option value="ALL">All Roles</option>
            <option value="SUPER_ADMIN">Super Admin</option>
            <option value="ADMIN">Admin</option>
            <option value="SALES_MANAGER">Sales Manager</option>
            <option value="EMPLOYEE">Employee</option>
            <option value="ACCOUNTS">Accounts</option>
          </select>

          <select
            value={filterDepartment}
            onChange={(e) => setFilterDepartment(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 font-semibold focus:border-brand-500"
          >
            <option value="ALL">All Departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 font-semibold focus:border-brand-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="PROBATION">Probation</option>
            <option value="ON_LEAVE">On Leave</option>
            <option value="INACTIVE">Inactive / Deactivated</option>
            <option value="TERMINATED">Terminated</option>
          </select>
        </div>

        {(search || filterRole !== 'ALL' || filterDepartment !== 'ALL' || filterStatus !== 'ALL') && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setFilterRole('ALL');
              setFilterDepartment('ALL');
              setFilterStatus('ALL');
            }}
            className="text-xs text-rose-600 hover:text-rose-800 font-bold flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>Reset Filters</span>
          </button>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Employees Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-extrabold">
              <tr>
                <th className="py-3 px-4">Emp ID</th>
                <th className="py-3 px-4">Full Name</th>
                <th className="py-3 px-4">Role & RBAC</th>
                <th className="py-3 px-4">Designation & Department</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Phone</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Loading employees...
                  </td>
                </tr>
              ) : employees.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-bold text-slate-700">No Matching Employees Found</p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Adjust search or filter criteria to view staff members.
                    </p>
                  </td>
                </tr>
              ) : (
                employees.map((emp) => {
                  const prof = emp.employeeProfile;
                  const empStatus =
                    prof?.employmentStatus || (emp.isActive ? 'ACTIVE' : 'INACTIVE');
                  const statusClass =
                    STATUS_BADGE[empStatus] ||
                    (emp.isActive ? STATUS_BADGE.ACTIVE : STATUS_BADGE.INACTIVE);
                  const isSelf = emp.id === currentUser?.id;
                  const canManageRow = canModifyTarget(emp);

                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openProfile(emp)}
                          className="font-mono font-bold text-brand-700 hover:text-brand-900 hover:underline cursor-pointer"
                          title={`Open ${emp.name} profile`}
                        >
                          {emp.employeeId || emp.id.slice(0, 8)}
                        </button>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <EmployeeAvatar
                            userId={emp.id}
                            name={emp.name}
                            avatarUrl={emp.avatarUrl}
                            sizeClass="w-8 h-8"
                            textClass="text-[11px]"
                            refreshKey={refreshAvatarKey}
                          />
                          <div>
                            <button
                              type="button"
                              onClick={() => openProfile(emp)}
                              className="font-bold text-slate-900 hover:text-brand-700 text-left"
                            >
                              {emp.name}
                            </button>
                            {prof?.reportingManager && (
                              <p className="text-[10px] text-slate-400">
                                Mgr: {prof.reportingManager.name}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-brand-50 text-brand-700 border border-brand-200">
                          {emp.role.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-800">
                          {prof?.department || emp.department || 'Technology & Sales'}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {prof?.designation || emp.designation || 'Staff Member'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-600">{emp.email}</td>
                      <td className="py-3.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {emp.phone || '—'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusClass}`}
                        >
                          {empStatus.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openProfile(emp)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-brand-700 hover:bg-brand-50 transition"
                            title="View Profile"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {canViewHrDocs && (
                            <button
                              type="button"
                              onClick={() => navigate(`/employee-documents?employeeId=${emp.id}`)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition"
                              title="Generate HR Documents"
                            >
                              <FileBadge2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {canManageRow && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingEmployee(emp);
                                  setIsFormOpen(true);
                                }}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-700 hover:bg-blue-50 transition"
                                title="Edit Employee"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleStatus(emp)}
                                  className={`p-1.5 rounded-lg border border-slate-200 transition ${
                                    emp.isActive
                                      ? 'text-amber-600 hover:bg-amber-50'
                                      : 'text-emerald-600 hover:bg-emerald-50'
                                  }`}
                                  title={emp.isActive ? 'Deactivate Employee' : 'Activate Employee'}
                                >
                                  {emp.isActive ? (
                                    <UserX className="w-3.5 h-3.5" />
                                  ) : (
                                    <UserCheck className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => setResettingEmployee(emp)}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-amber-700 hover:bg-amber-50 transition"
                                title="Reset Password"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                              </button>

                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => setDeletingEmployee(emp)}
                                  className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition"
                                  title="Delete / Deactivate Employee"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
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

      {/* Create / Edit Modal */}
      {isFormOpen && (
        <EmployeeFormModal
          employee={editingEmployee}
          managers={managerOptions}
          isSuperAdmin={isSuperAdmin}
          onClose={() => {
            setIsFormOpen(false);
            setEditingEmployee(null);
          }}
          onSuccess={(msg) => {
            setToast({ message: msg, type: 'success' });
            setRefreshAvatarKey((k) => k + 1);
            fetchEmployees();
          }}
          onError={(msg) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {/* Reset Password Modal */}
      {resettingEmployee && (
        <ResetEmployeePasswordModal
          employee={resettingEmployee}
          onClose={() => setResettingEmployee(null)}
          onSuccess={(msg) => setToast({ message: msg, type: 'success' })}
          onError={(msg) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {/* Confirm Delete / Deactivate Modal */}
      {deletingEmployee && (
        <DeleteEmployeeConfirmModal
          employee={deletingEmployee}
          onClose={() => setDeletingEmployee(null)}
          onSuccess={(msg) => {
            setToast({ message: msg, type: 'success' });
            fetchEmployees();
          }}
          onError={(msg) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {/* Toast */}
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
