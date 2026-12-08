import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Toast } from '../components/leads/LeadModals';
import { EmployeePermissionsTab } from '../components/rbac/EmployeePermissionsTab';
import { ClientPortalPermissionsTab } from '../components/rbac/ClientPortalPermissionsTab';
import { notifyRbacPolicyUpdated } from '../utils/rbacRoutes';
import {
  AuditLog,
  ModuleKey,
  PermissionAction,
  PermissionFlags,
  RbacModuleDefinition,
  Role,
} from '../types';
import {
  ShieldCheck,
  Save,
  RotateCcw,
  Lock,
  AlertTriangle,
  Check,
  History,
  LayoutGrid,
  Users,
  Settings,
  Loader2,
  X,
  Search,
  UserCog,
  Filter,
} from 'lucide-react';

interface RoleInfo {
  role: Role;
  label: string;
  badge: string;
  description: string;
  locked?: boolean;
}

type MatrixState = Record<string, Record<string, PermissionFlags>>;

const ACTION_COLUMNS: Array<{ key: PermissionAction; label: string; shortLabel: string }> = [
  { key: 'view', label: 'View', shortLabel: 'View' },
  { key: 'create', label: 'Create', shortLabel: 'Create' },
  { key: 'edit', label: 'Edit', shortLabel: 'Edit' },
  { key: 'delete', label: 'Delete', shortLabel: 'Delete' },
  { key: 'export', label: 'Export', shortLabel: 'Export' },
  { key: 'manage', label: 'Manage Configuration', shortLabel: 'Manage Config' },
];

const ACTION_DESCRIPTIONS: Record<PermissionAction, string> = {
  view: 'Access and view data inside this module',
  create: 'Create new records inside this module',
  edit: 'Modify existing records inside this module',
  delete: 'Delete or deactivate records inside this module',
  export: 'Export reports, PDFs, or CSV/Excel data',
  manage: 'Configure widgets, workflows, approvals, or settings',
};

const getPermissionTooltip = (
  moduleLabel: string,
  action: PermissionAction,
  canEditPolicy: boolean,
  rowLocked: boolean
): string => {
  const base = `${ACTION_COLUMNS.find((a) => a.key === action)?.label || action} (${moduleLabel}): ${ACTION_DESCRIPTIONS[action]}`;
  if (!canEditPolicy) return `${base} — Read-only (Super Admin required)`;
  if (rowLocked) return `${base} — Locked policy`;
  return base;
};

export const RoleAccessPolicyPage: React.FC = () => {
  const { user: currentUser, refreshPermissions } = useAuth();
  const isActualSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  const [roles, setRoles] = useState<RoleInfo[]>([]);
  const [editableRoles, setEditableRoles] = useState<Role[]>([]);
  const [modules, setModules] = useState<RbacModuleDefinition[]>([]);
  const [matrix, setMatrix] = useState<MatrixState>({});
  const [initialMatrix, setInitialMatrix] = useState<MatrixState>({});
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [selectedRole, setSelectedRole] = useState<Role>('ADMIN');
  const [activeTab, setActiveTab] = useState<'role' | 'employees' | 'client' | 'matrix' | 'audit'>('role');
  const [moduleSearch, setModuleSearch] = useState('');
  const [moduleGroupFilter, setModuleGroupFilter] = useState('ALL');
  const [employeeTabDirty, setEmployeeTabDirty] = useState(false);
  const [clientTabDirty, setClientTabDirty] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetTarget, setResetTarget] = useState<'ALL' | Role | null>(null);
  const [resetting, setResetting] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const fetchPolicies = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.get('/rbac/policies');
      const d = res.data?.data;
      if (!d || typeof d !== 'object') {
        throw new Error('Invalid RBAC policies response from server');
      }
      setRoles(Array.isArray(d.roles) ? d.roles : []);
      setEditableRoles(Array.isArray(d.editableRoles) ? d.editableRoles : []);
      setModules(Array.isArray(d.modules) ? d.modules : []);
      const safeMatrix = d.matrix && typeof d.matrix === 'object' ? d.matrix : {};
      setMatrix(safeMatrix);
      setInitialMatrix(JSON.parse(JSON.stringify(safeMatrix)));
      setAuditLogs(Array.isArray(d.auditLogs) ? d.auditLogs : []);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to load Role Access Policies';
      setLoadError(msg);
      setToast({
        message: msg,
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPolicies();
  }, [fetchPolicies]);

  const changedCellsCount = useMemo(() => {
    let count = 0;
    for (const r of editableRoles) {
      for (const m of modules) {
        const cur = matrix[r]?.[m.key];
        const orig = initialMatrix[r]?.[m.key];
        if (!cur || !orig) continue;
        for (const a of ACTION_COLUMNS) {
          if (Boolean(cur[a.key]) !== Boolean(orig[a.key])) count++;
        }
      }
    }
    return count;
  }, [editableRoles, modules, matrix, initialMatrix]);

  const hasUnsavedChanges = changedCellsCount > 0;

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges || employeeTabDirty || clientTabDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges, employeeTabDirty, clientTabDirty]);

  const moduleGroupsMeta = useMemo(() => {
    const seen = new Map<string, string>();
    for (const m of modules) {
      if (!seen.has(m.group)) seen.set(m.group, m.groupLabel);
    }
    return Array.from(seen.entries()).map(([group, groupLabel]) => ({ group, groupLabel }));
  }, [modules]);

  const filteredModules = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    return modules.filter((m) => {
      if (moduleGroupFilter !== 'ALL' && m.group !== moduleGroupFilter) return false;
      if (!q) return true;
      return (
        m.label.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.groupLabel.toLowerCase().includes(q)
      );
    });
  }, [modules, moduleSearch, moduleGroupFilter]);

  const groupedModules = useMemo(() => {
    const groups: Array<{ group: string; groupLabel: string; items: RbacModuleDefinition[] }> = [];
    const map = new Map<string, { group: string; groupLabel: string; items: RbacModuleDefinition[] }>();
    for (const mod of filteredModules) {
      let entry = map.get(mod.group);
      if (!entry) {
        entry = { group: mod.group, groupLabel: mod.groupLabel, items: [] };
        map.set(mod.group, entry);
        groups.push(entry);
      }
      entry.items.push(mod);
    }
    return groups;
  }, [filteredModules]);

  const togglePermission = (role: Role, moduleKey: ModuleKey, action: PermissionAction) => {
    if (!isActualSuperAdmin || role === 'SUPER_ADMIN') return;
    const modDef = modules.find((m) => m.key === moduleKey);
    if (!modDef || modDef.isLocked || !(modDef.applicableActions || []).includes(action)) return;

    setMatrix((prev) => {
      const roleMap = { ...(prev[role] || {}) };
      const cur: PermissionFlags = {
        ...(roleMap[moduleKey] || {
          view: false,
          create: false,
          edit: false,
          delete: false,
          export: false,
          manage: false,
        }),
      };

      const nextVal = !cur[action];
      cur[action] = nextVal;

      // View Access is prerequisite for any write/export/manage permission
      if (action === 'view' && !nextVal) {
        cur.create = false;
        cur.edit = false;
        cur.delete = false;
        cur.export = false;
        cur.manage = false;
      } else if (action !== 'view' && nextVal) {
        cur.view = true;
      }

      roleMap[moduleKey] = cur;
      return { ...prev, [role]: roleMap };
    });
  };

  const setRowPermissions = (role: Role, mod: RbacModuleDefinition, grantAll: boolean) => {
    if (!isActualSuperAdmin || role === 'SUPER_ADMIN' || mod.isLocked) return;
    setMatrix((prev) => {
      const roleMap = { ...(prev[role] || {}) };
      roleMap[mod.key] = {
        view: grantAll && mod.applicableActions.includes('view'),
        create: grantAll && mod.applicableActions.includes('create'),
        edit: grantAll && mod.applicableActions.includes('edit'),
        delete: grantAll && mod.applicableActions.includes('delete'),
        export: grantAll && mod.applicableActions.includes('export'),
        manage: grantAll && mod.applicableActions.includes('manage'),
      };
      return { ...prev, [role]: roleMap };
    });
  };

  const setAllRolePermissions = (role: Role, grantAll: boolean) => {
    if (!isActualSuperAdmin || role === 'SUPER_ADMIN') return;
    setMatrix((prev) => {
      const roleMap = { ...(prev[role] || {}) };
      for (const mod of modules) {
        if (mod.isLocked) continue;
        roleMap[mod.key] = {
          view: grantAll && mod.applicableActions.includes('view'),
          create: grantAll && mod.applicableActions.includes('create'),
          edit: grantAll && mod.applicableActions.includes('edit'),
          delete: grantAll && mod.applicableActions.includes('delete'),
          export: grantAll && mod.applicableActions.includes('export'),
          manage: grantAll && mod.applicableActions.includes('manage'),
        };
      }
      return { ...prev, [role]: roleMap };
    });
  };

  const handleSavePolicies = async () => {
    if (!isActualSuperAdmin) return;
    setSaving(true);
    try {
      const payloadMatrix: MatrixState = {};
      for (const r of editableRoles) {
        payloadMatrix[r] = matrix[r] || {};
      }
      const res = await api.put('/rbac/policies', { matrix: payloadMatrix });
      setToast({ message: res.data.message || 'Policies saved successfully', type: 'success' });
      await fetchPolicies();
      await refreshPermissions();
      notifyRbacPolicyUpdated();
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.message || 'Failed to save policies',
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!isActualSuperAdmin || !resetTarget) return;
    setResetting(true);
    try {
      const res = await api.post('/rbac/policies/reset', resetTarget === 'ALL' ? {} : { role: resetTarget });
      setToast({ message: res.data.message || 'Reset complete', type: 'success' });
      setResetTarget(null);
      await fetchPolicies();
      await refreshPermissions();
      notifyRbacPolicyUpdated();
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.message || 'Failed to reset policies',
        type: 'error',
      });
    } finally {
      setResetting(false);
    }
  };

  const activeRoleMeta = roles.find((r) => r.role === selectedRole);
  const isLockedRole = selectedRole === 'SUPER_ADMIN';

  // Keep ALL hooks unconditionally before any early return (Rules of Hooks)
  const roleSummary = useMemo(() => {
    let granted = 0;
    let restricted = 0;
    let actionsEnabled = 0;
    for (const mod of modules) {
      const perms = matrix[selectedRole]?.[mod.key];
      if (perms?.view) granted++;
      else restricted++;
      for (const act of mod.applicableActions || []) {
        if (perms?.[act]) actionsEnabled++;
      }
    }
    return {
      totalModules: modules.length,
      grantedModules: granted,
      restrictedModules: restricted,
      actionsEnabled,
    };
  }, [modules, matrix, selectedRole]);

  const handleDiscard = () => {
    setMatrix(JSON.parse(JSON.stringify(initialMatrix)));
    setToast({ message: 'Unsaved policy edits discarded', type: 'success' });
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
        <Loader2 className="w-7 h-7 animate-spin text-brand-600 mx-auto mb-3" />
        <p className="text-xs text-slate-600 font-semibold">Loading Role Access Policy Control Center...</p>
      </div>
    );
  }

  if (loadError && modules.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center shadow-sm space-y-3">
        <AlertTriangle className="w-9 h-9 text-rose-500 mx-auto" />
        <h2 className="text-base font-extrabold text-slate-900">Unable to Load Role Access Policies</h2>
        <p className="text-xs text-slate-600 max-w-md mx-auto">{loadError}</p>
        <button
          type="button"
          onClick={fetchPolicies}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs transition"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Retry Loading Policies</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Header Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-navy-900 text-accent-cyan flex items-center justify-center shrink-0 shadow-sm">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                Role &amp; Employee Access Management Center
              </h1>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200">
                Super Admin Governance
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Configure PostgreSQL role defaults and individual employee permission overrides across all CRM modules and System Configuration &amp; Backup Center sections
            </p>
          </div>
        </div>

        {(activeTab === 'role' || activeTab === 'matrix') && (
          <div className="flex flex-wrap items-center gap-2">
            {isActualSuperAdmin ? (
              <>
                <button
                  type="button"
                  onClick={() => setResetTarget('ALL')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset to Default Settings</span>
                </button>

                {hasUnsavedChanges && (
                  <button
                    type="button"
                    onClick={handleDiscard}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Discard ({changedCellsCount})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSavePolicies}
                  disabled={saving || !hasUnsavedChanges}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-md shadow-brand-500/20 transition disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{saving ? 'Saving Policies...' : 'Save Policies'}</span>
                </button>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl">
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                <span>Read-Only Mode (Super Admin Required)</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Primary Navigation Tabs + Module Search/Filter Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('role')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition ${
              activeTab === 'role'
                ? 'bg-navy-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Role Permissions</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('employees')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition ${
              activeTab === 'employees'
                ? 'bg-navy-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <UserCog className="w-3.5 h-3.5" />
            <span>Employee Permissions</span>
            {employeeTabDirty && (
              <span className="w-2 h-2 rounded-full bg-amber-400" title="Unsaved employee overrides" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('client')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition ${
              activeTab === 'client'
                ? 'bg-navy-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Client Portal Permissions</span>
            {clientTabDirty && (
              <span className="w-2 h-2 rounded-full bg-amber-400" title="Unsaved client portal changes" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('matrix')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition ${
              activeTab === 'matrix'
                ? 'bg-navy-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Cross-Role Matrix</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition ${
              activeTab === 'audit'
                ? 'bg-navy-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Permission Audit Logs ({auditLogs.length})</span>
          </button>
        </div>

        {activeTab !== 'audit' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={moduleSearch}
                onChange={(e) => setModuleSearch(e.target.value)}
                placeholder="Search CRM modules..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
            {activeTab !== 'client' && (
              <div className="flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={moduleGroupFilter}
                  onChange={(e) => setModuleGroupFilter(e.target.value)}
                  aria-label="Filter modules by group"
                  className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
                >
                  <option value="ALL">All Module Groups ({modules.length})</option>
                  {moduleGroupsMeta.map((g) => (
                    <option key={g.group} value={g.group}>
                      {g.groupLabel}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Unsaved Role Policy Changes Warning */}
      {(activeTab === 'role' || activeTab === 'matrix') && hasUnsavedChanges && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              You have <strong>{changedCellsCount} unsaved role policy change(s)</strong>. Click <strong>Save Policies</strong> for them to take effect immediately across all users.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDiscard}
              className="px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100 rounded-lg"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={handleSavePolicies}
              className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold rounded-lg"
            >
              Save Policies
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: Individual Employee Permissions */}
      {activeTab === 'employees' && (
        <EmployeePermissionsTab
          modules={modules}
          currentUserId={currentUser?.id}
          isSuperAdmin={isActualSuperAdmin}
          searchQuery={moduleSearch}
          selectedGroup={moduleGroupFilter}
          onAuditChanged={fetchPolicies}
          onToast={(message, type) => setToast({ message, type })}
          onDirtyChange={setEmployeeTabDirty}
        />
      )}

      {/* TAB 2B: Client Portal Role & Account Permissions (Isolated from Staff Roles) */}
      {activeTab === 'client' && (
        <ClientPortalPermissionsTab
          isSuperAdmin={isActualSuperAdmin}
          searchQuery={moduleSearch}
          onAuditChanged={fetchPolicies}
          onToast={(message, type) => setToast({ message, type })}
          onDirtyChange={setClientTabDirty}
        />
      )}

      {/* TAB 4: Permission Audit Logs */}
      {activeTab === 'audit' && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-brand-600" />
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Role &amp; Employee Permission Audit Trail
                </h3>
                <p className="text-[11px] text-slate-500">
                  Immutable history of role policy saves, resets, individual employee overrides, and permission copies
                </p>
              </div>
            </div>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No policy modifications recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-brand-50 text-brand-700 border border-brand-200 text-[10px] font-bold">
                        {log.action}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                        {log.entity}
                      </span>
                      <span className="font-bold text-slate-800">{log.user?.name || 'Super Admin'}</span>
                      {log.entityId && <span className="font-mono text-[10px] text-slate-500">Target: {log.entityId}</span>}
                    </div>
                    {log.newValues && (
                      <p className="text-[11px] font-mono text-slate-500 break-all line-clamp-3">{log.newValues}</p>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 1: Role Selector + Summary Cards + Bulk Actions */}
      {activeTab === 'role' && (
        <>
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {roles.map((r) => {
                  const active = selectedRole === r.role;
                  return (
                    <button
                      key={r.role}
                      type="button"
                      onClick={() => setSelectedRole(r.role)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition border ${
                        active
                          ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {r.locked ? <Lock className="w-3.5 h-3.5" /> : <Users className="w-3.5 h-3.5" />}
                      <span>{r.label}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                          active ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'
                        }`}
                      >
                        {r.badge}
                      </span>
                    </button>
                  );
                })}
              </div>

              {!isLockedRole && isActualSuperAdmin && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAllRolePermissions(selectedRole, true)}
                    className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold rounded-xl transition"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllRolePermissions(selectedRole, false)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition"
                  >
                    Deselect All
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetTarget(selectedRole)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset {activeRoleMeta?.label}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Role Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Modules</p>
                <p className="text-lg font-extrabold text-slate-900 mt-0.5">{roleSummary.totalModules}</p>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Granted Modules</p>
                <p className="text-lg font-extrabold text-emerald-800 mt-0.5">{roleSummary.grantedModules}</p>
              </div>
              <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200">
                <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700">Restricted Modules</p>
                <p className="text-lg font-extrabold text-rose-800 mt-0.5">{roleSummary.restrictedModules}</p>
              </div>
              <div className="p-3 rounded-xl bg-brand-50/70 border border-brand-200">
                <p className="text-[10px] font-bold uppercase tracking-wider text-brand-700">Enabled Action Flags</p>
                <p className="text-lg font-extrabold text-brand-800 mt-0.5">{roleSummary.actionsEnabled}</p>
              </div>
            </div>
          </div>

          {activeRoleMeta && (
            <div
              className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                isLockedRole
                  ? 'bg-slate-900 text-slate-100 border-slate-800'
                  : 'bg-brand-50/50 text-slate-700 border-brand-200'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {isLockedRole ? <Lock className="w-4 h-4 text-accent-cyan shrink-0" /> : <ShieldCheck className="w-4 h-4 text-brand-600 shrink-0" />}
                <div>
                  <p className="font-extrabold">
                    {activeRoleMeta.label} Policy Profile {isLockedRole && '(Locked — Unrestricted Access)'}
                  </p>
                  <p className={`text-[11px] ${isLockedRole ? 'text-slate-300' : 'text-slate-500'}`}>
                    {activeRoleMeta.description}
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/10 border border-current/20 shrink-0">
                Client Portal Role Kept Separate
              </span>
            </div>
          )}

          <div className="space-y-6">
          {groupedModules.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-10 text-center text-xs text-slate-500">
              {modules.length === 0
                ? 'No RBAC policy modules configured in database.'
                : 'No CRM modules match the active search or group filter.'}
            </div>
          ) : groupedModules.map((group) => {
            const isSystemConfigGroup = group.group === 'SYSTEM_CONFIGURATION_BACKUP';
            return (
              <div
                key={group.group}
                className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${
                  isSystemConfigGroup ? 'border-brand-300 ring-1 ring-brand-500/10' : 'border-slate-200'
                }`}
              >
                <div
                  className={`px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2 ${
                    isSystemConfigGroup
                      ? 'bg-navy-900 text-white border-slate-800'
                      : 'bg-slate-50 text-slate-800 border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {isSystemConfigGroup && <Settings className="w-4 h-4 text-accent-cyan" />}
                    <h3 className="text-xs font-extrabold uppercase tracking-wider">{group.groupLabel}</h3>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        isSystemConfigGroup ? 'bg-cyan-950 text-accent-cyan border border-cyan-800/50' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {group.items.length} {isSystemConfigGroup ? 'Sections' : 'Modules'}
                    </span>
                  </div>
                  {isSystemConfigGroup && (
                    <span className="text-[10px] text-slate-300">
                      Section-level access control for SettingsPage.tsx
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/60 text-[10px] uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-4 min-w-[240px]">Module / Section</th>
                        {ACTION_COLUMNS.map((col) => (
                          <th key={col.key} className="py-2.5 px-3 text-center whitespace-nowrap">
                            {col.shortLabel}
                          </th>
                        ))}
                        {!isLockedRole && isActualSuperAdmin && <th className="py-2.5 px-4 text-right">Quick</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {group.items.map((mod) => {
                        const rowPerms = matrix[selectedRole]?.[mod.key] || {
                          view: false,
                          create: false,
                          edit: false,
                          delete: false,
                          export: false,
                          manage: false,
                        };
                        const allApplicableGranted = mod.applicableActions.every((a) => rowPerms[a]);

                        return (
                          <tr key={mod.key} className="hover:bg-slate-50/80 transition">
                            <td className="py-3 px-4">
                              <p className="font-bold text-slate-900">{mod.label}</p>
                              <p className="text-[11px] text-slate-500">{mod.description}</p>
                            </td>

                            {ACTION_COLUMNS.map((col) => {
                              const checked = Boolean(rowPerms[col.key]);
                              const cellLocked = !isActualSuperAdmin || isLockedRole || Boolean(mod.isLocked);
                              const tooltip = getPermissionTooltip(
                                mod.label,
                                col.key,
                                isActualSuperAdmin,
                                isLockedRole || Boolean(mod.isLocked)
                              );

                              return (
                                <td key={col.key} className="py-3 px-3 text-center">
                                  <button
                                    type="button"
                                    disabled={cellLocked}
                                    onClick={() => togglePermission(selectedRole, mod.key, col.key)}
                                    title={tooltip}
                                    aria-label={`${mod.label} ${col.label}`}
                                    className={`relative w-7 h-7 rounded-lg inline-flex items-center justify-center border transition ${
                                      checked
                                        ? isLockedRole || mod.isLocked
                                          ? 'bg-emerald-600 border-emerald-600 text-white opacity-85 cursor-not-allowed'
                                          : cellLocked
                                          ? 'bg-emerald-600/80 border-emerald-600 text-white cursor-not-allowed'
                                          : 'bg-brand-600 border-brand-600 text-white hover:bg-emerald-600 hover:border-emerald-600 shadow-xs'
                                        : cellLocked
                                        ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                                        : 'bg-white border-slate-300 text-transparent hover:border-brand-500'
                                    }`}
                                  >
                                    {!isActualSuperAdmin ? (
                                      <Lock className="w-3 h-3" />
                                    ) : checked ? (
                                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                                    ) : null}
                                  </button>
                                </td>
                              );
                            })}

                            {!isLockedRole && isActualSuperAdmin && (
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {mod.isLocked ? (
                                  <span className="text-[10px] font-bold text-slate-400">Super Admin Only</span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setRowPermissions(selectedRole, mod, !allApplicableGranted)}
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition ${
                                      allApplicableGranted
                                        ? 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-rose-50 hover:text-rose-700'
                                        : 'bg-brand-50 text-brand-700 border-brand-200 hover:bg-brand-100'
                                    }`}
                                  >
                                    {allApplicableGranted ? 'Revoke All' : 'Allow All'}
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
          </div>
        </>
      )}

      {/* TAB 3: Cross-Role Matrix Comparison View */}
      {activeTab === 'matrix' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                Cross-Role Permission Matrix
              </h3>
              <p className="text-[11px] text-slate-500">
                Quick side-by-side comparison across Super Admin, Admin, Sales Manager, Employee, and Accounts
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 min-w-[220px]">Module / Settings Section</th>
                  {roles.map((r) => (
                    <th key={r.role} className="py-3 px-3 text-center min-w-[155px]">
                      {r.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {groupedModules.map((group) => (
                  <React.Fragment key={group.group}>
                    <tr className={group.group === 'SYSTEM_CONFIGURATION_BACKUP' ? 'bg-navy-900 text-white' : 'bg-slate-100/80 text-slate-700'}>
                      <td colSpan={roles.length + 1} className="py-2 px-4 text-[10px] font-extrabold uppercase tracking-wider">
                        {group.groupLabel}
                      </td>
                    </tr>
                    {group.items.map((mod) => (
                      <tr key={mod.key} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{mod.label}</p>
                          <p className="text-[10px] text-slate-400">{mod.routePath}</p>
                        </td>
                        {roles.map((r) => {
                          const perms = matrix[r.role]?.[mod.key];
                          const locked = !isActualSuperAdmin || r.role === 'SUPER_ADMIN' || Boolean(mod.isLocked);
                          return (
                            <td key={r.role} className="py-2.5 px-2 text-center">
                              <div className="flex flex-wrap items-center justify-center gap-1">
                                {ACTION_COLUMNS.map((col) => {
                                  const act = col.key;
                                  const active = Boolean(perms?.[act]);
                                  return (
                                    <button
                                      key={act}
                                      type="button"
                                      disabled={locked}
                                      onClick={() => togglePermission(r.role, mod.key, act)}
                                      title={getPermissionTooltip(
                                        `${r.label} — ${mod.label}`,
                                        act,
                                        isActualSuperAdmin,
                                        r.role === 'SUPER_ADMIN' || Boolean(mod.isLocked)
                                      )}
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border transition inline-flex items-center gap-0.5 ${
                                        active
                                          ? locked
                                            ? 'bg-emerald-600 text-white border-emerald-600 opacity-85 cursor-not-allowed'
                                            : 'bg-brand-600 text-white border-brand-600 hover:bg-emerald-600 hover:border-emerald-600'
                                          : locked
                                          ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                          : 'bg-white text-slate-400 border-slate-200 hover:border-brand-300'
                                      }`}
                                    >
                                      {!isActualSuperAdmin && <Lock className="w-2.5 h-2.5" />}
                                      <span>{act === 'manage' ? 'MGR' : act.slice(0, 1).toUpperCase()}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  {resetTarget === 'ALL'
                    ? 'Reset All Role Policies to Default Settings?'
                    : `Reset ${resetTarget.replace(/_/g, ' ')} Permissions?`}
                </h4>
                <p className="text-xs text-slate-600 mt-1">
                  {resetTarget === 'ALL'
                    ? 'This will restore default permissions for Admin, Sales Manager, Employee, and Accounts. Super Admin remains unrestricted.'
                    : `This will restore default module and settings permissions for ${resetTarget.replace(/_/g, ' ')}.`}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                disabled={resetting}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                disabled={resetting}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl disabled:opacity-50"
              >
                {resetting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                <span>{resetting ? 'Resetting...' : 'Confirm Reset'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
};
