import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../../services/api';
import { notifyRbacPolicyUpdated } from '../../utils/rbacRoutes';
import {
  ActionOverrideFlags,
  EmployeeAccessProfile,
  EmployeeRbacListItem,
  ModuleKey,
  OverrideState,
  PermissionAction,
  RbacModuleDefinition,
  Role,
} from '../../types';
import {
  Search,
  Users,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Check,
  X,
  RotateCcw,
  Copy,
  Save,
  Loader2,
  SlidersHorizontal,
  Settings,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Ban,
} from 'lucide-react';

interface EmployeePermissionsTabProps {
  modules: RbacModuleDefinition[];
  currentUserId?: string;
  isSuperAdmin?: boolean;
  searchQuery: string;
  selectedGroup: string;
  onAuditChanged: () => void;
  onToast: (message: string, type: 'success' | 'error') => void;
  onDirtyChange?: (dirty: boolean) => void;
}

const ACTION_COLUMNS: Array<{ key: PermissionAction; label: string; shortLabel: string }> = [
  { key: 'view', label: 'View', shortLabel: 'View' },
  { key: 'create', label: 'Create', shortLabel: 'Create' },
  { key: 'edit', label: 'Edit', shortLabel: 'Edit' },
  { key: 'delete', label: 'Delete', shortLabel: 'Delete' },
  { key: 'export', label: 'Export', shortLabel: 'Export' },
  { key: 'manage', label: 'Manage Configuration', shortLabel: 'Manage Config' },
];

const ROLE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'ALL', label: 'All Staff Roles' },
  { value: 'ADMIN', label: 'Admin' },
  { value: 'SALES_MANAGER', label: 'Sales Manager' },
  { value: 'EMPLOYEE', label: 'Employee' },
  { value: 'ACCOUNTS', label: 'Accounts' },
  { value: 'SUPER_ADMIN', label: 'Super Admin' },
];

const EMPTY_INHERIT: ActionOverrideFlags = {
  view: 'INHERIT',
  create: 'INHERIT',
  edit: 'INHERIT',
  delete: 'INHERIT',
  export: 'INHERIT',
  manage: 'INHERIT',
};

function resolveEffectiveLocal(
  mod: RbacModuleDefinition,
  roleDef: Record<PermissionAction, boolean>,
  ov: ActionOverrideFlags,
  isImmutable: boolean
): Record<PermissionAction, boolean> {
  if (isImmutable) {
    return {
      view: true,
      create: mod.applicableActions.includes('create'),
      edit: mod.applicableActions.includes('edit'),
      delete: mod.applicableActions.includes('delete'),
      export: mod.applicableActions.includes('export'),
      manage: mod.applicableActions.includes('manage'),
    };
  }
  if (mod.isLocked) {
    return { view: false, create: false, edit: false, delete: false, export: false, manage: false };
  }
  const resolveAct = (a: PermissionAction) => {
    if (!mod.applicableActions.includes(a)) return false;
    const state = ov[a] || 'INHERIT';
    if (state === 'ALLOW') return true;
    if (state === 'DENY') return false;
    return Boolean(roleDef[a]);
  };
  const view = resolveAct('view');
  if (!view) {
    return { view: false, create: false, edit: false, delete: false, export: false, manage: false };
  }
  return {
    view: true,
    create: resolveAct('create'),
    edit: resolveAct('edit'),
    delete: resolveAct('delete'),
    export: resolveAct('export'),
    manage: resolveAct('manage'),
  };
}

export const EmployeePermissionsTab: React.FC<EmployeePermissionsTabProps> = ({
  modules,
  currentUserId,
  isSuperAdmin = false,
  searchQuery,
  selectedGroup,
  onAuditChanged,
  onToast,
  onDirtyChange,
}) => {
  const [employees, setEmployees] = useState<EmployeeRbacListItem[]>([]);
  const [empSearch, setEmpSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [profile, setProfile] = useState<EmployeeAccessProfile | null>(null);
  const [draftOverrides, setDraftOverrides] = useState<Record<string, ActionOverrideFlags>>({});
  const [initialOverrides, setInitialOverrides] = useState<Record<string, ActionOverrideFlags>>({});
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [copySourceId, setCopySourceId] = useState('');
  const [copying, setCopying] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [showModuleBreakdown, setShowModuleBreakdown] = useState(false);

  const fetchEmployees = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const res = await api.get('/rbac/employees');
      const list: EmployeeRbacListItem[] = res.data?.data?.employees || [];
      setEmployees(list);
      setSelectedEmployeeId((prev) => {
        if (prev && list.some((e) => e.id === prev)) return prev;
        const firstEditable = list.find((e) => !e.isImmutable && e.id !== currentUserId);
        return firstEditable?.id || list[0]?.id || null;
      });
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to load staff directory';
      setListError(msg);
      onToast(msg, 'error');
    } finally {
      setLoadingList(false);
    }
  }, [currentUserId, onToast]);

  const fetchEmployeeProfile = useCallback(
    async (userId: string) => {
      setLoadingProfile(true);
      setProfileError(null);
      try {
        const res = await api.get(`/rbac/employees/${userId}`);
        const data: EmployeeAccessProfile = res.data?.data;
        if (!data || !data.employee) {
          throw new Error('Employee permission profile could not be resolved');
        }
        setProfile(data);
        setDraftOverrides(JSON.parse(JSON.stringify(data.overrides || {})));
        setInitialOverrides(JSON.parse(JSON.stringify(data.overrides || {})));
      } catch (err: any) {
        const msg = err?.response?.data?.message || err?.message || 'Failed to load employee permissions';
        setProfileError(msg);
        setProfile(null);
        onToast(msg, 'error');
      } finally {
        setLoadingProfile(false);
      }
    },
    [onToast]
  );

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  useEffect(() => {
    if (selectedEmployeeId) {
      fetchEmployeeProfile(selectedEmployeeId);
    } else {
      setProfile(null);
    }
  }, [selectedEmployeeId, fetchEmployeeProfile]);

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (roleFilter !== 'ALL' && e.role !== roleFilter) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        (e.department || '').toLowerCase().includes(q) ||
        (e.employeeCode || '').toLowerCase().includes(q)
      );
    });
  }, [employees, empSearch, roleFilter]);

  const changedOverridesCount = useMemo(() => {
    let count = 0;
    for (const mod of modules) {
      const cur = draftOverrides[mod.key] || EMPTY_INHERIT;
      const orig = initialOverrides[mod.key] || EMPTY_INHERIT;
      for (const act of mod.applicableActions) {
        if (cur[act] !== orig[act]) count++;
      }
    }
    return count;
  }, [modules, draftOverrides, initialOverrides]);

  useEffect(() => {
    onDirtyChange?.(changedOverridesCount > 0);
  }, [changedOverridesCount, onDirtyChange]);

  const isSelectedReadOnly = Boolean(
    !isSuperAdmin || !profile || profile.employee.isImmutable || profile.employee.id === currentUserId
  );

  const liveSummary = useMemo(() => {
    if (!profile) {
      return {
        totalModules: modules.length,
        grantedModules: 0,
        restrictedModules: 0,
        customizedActionsCount: 0,
        enabledLabels: [] as string[],
        disabledLabels: [] as string[],
      };
    }
    let granted = 0;
    let restricted = 0;
    let customActions = 0;
    const enabledLabels: string[] = [];
    const disabledLabels: string[] = [];

    for (const mod of modules) {
      const roleDef = profile.roleDefaults[mod.key] || {
        view: false,
        create: false,
        edit: false,
        delete: false,
        export: false,
        manage: false,
      };
      const ov = draftOverrides[mod.key] || EMPTY_INHERIT;
      const eff = resolveEffectiveLocal(mod, roleDef, ov, profile.employee.isImmutable);
      if (eff.view) {
        granted++;
        enabledLabels.push(mod.label);
      } else {
        restricted++;
        disabledLabels.push(mod.label);
      }
      for (const a of mod.applicableActions) {
        if (ov[a] !== 'INHERIT') customActions++;
      }
    }

    return {
      totalModules: modules.length,
      grantedModules: granted,
      restrictedModules: restricted,
      customizedActionsCount: customActions,
      enabledLabels,
      disabledLabels,
    };
  }, [profile, modules, draftOverrides]);

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return modules.filter((m) => {
      if (selectedGroup !== 'ALL' && m.group !== selectedGroup) return false;
      if (!q) return true;
      return (
        m.label.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.groupLabel.toLowerCase().includes(q)
      );
    });
  }, [modules, searchQuery, selectedGroup]);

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

  const cycleActionOverride = (mod: RbacModuleDefinition, action: PermissionAction) => {
    if (isSelectedReadOnly || mod.isLocked || !mod.applicableActions.includes(action) || !profile) return;

    const cur = draftOverrides[mod.key] || { ...EMPTY_INHERIT };
    const roleDefault = Boolean(profile.roleDefaults[mod.key]?.[action]);
    const currentState: OverrideState = cur[action] || 'INHERIT';

    // Cycle smartly: INHERIT -> opposite of role default -> third state -> INHERIT
    let nextState: OverrideState;
    if (currentState === 'INHERIT') {
      nextState = roleDefault ? 'DENY' : 'ALLOW';
    } else if (
      (roleDefault && currentState === 'DENY') ||
      (!roleDefault && currentState === 'ALLOW')
    ) {
      nextState = roleDefault ? 'ALLOW' : 'DENY';
    } else {
      nextState = 'INHERIT';
    }

    const updated: ActionOverrideFlags = { ...cur, [action]: nextState };

    // If explicitly allowing a non-view action when view would otherwise be false, ensure view is allowed
    if (action !== 'view' && nextState === 'ALLOW') {
      const viewState = updated.view;
      const roleView = Boolean(profile.roleDefaults[mod.key]?.view);
      const effView = viewState === 'ALLOW' ? true : viewState === 'DENY' ? false : roleView;
      if (!effView) {
        updated.view = 'ALLOW';
      }
    }

    setDraftOverrides((prev) => ({
      ...prev,
      [mod.key]: updated,
    }));
  };

  const setModuleOverrideMode = (
    mod: RbacModuleDefinition,
    mode: 'INHERIT_ALL' | 'ALLOW_ALL' | 'DENY_ALL'
  ) => {
    if (isSelectedReadOnly || mod.isLocked) return;
    const next: ActionOverrideFlags = { ...EMPTY_INHERIT };
    for (const a of mod.applicableActions) {
      if (mode === 'INHERIT_ALL') next[a] = 'INHERIT';
      else if (mode === 'ALLOW_ALL') next[a] = 'ALLOW';
      else next[a] = 'DENY';
    }
    setDraftOverrides((prev) => ({
      ...prev,
      [mod.key]: next,
    }));
  };

  const handleSaveEmployee = async () => {
    if (!profile || isSelectedReadOnly) return;
    setSaving(true);
    try {
      const res = await api.put(`/rbac/employees/${profile.employee.id}`, {
        overrides: draftOverrides,
      });
      onToast(res.data.message || 'Employee permissions saved', 'success');
      await fetchEmployeeProfile(profile.employee.id);
      await fetchEmployees();
      onAuditChanged();
      notifyRbacPolicyUpdated();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to save employee permissions', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!profile || isSelectedReadOnly) return;
    setResetting(true);
    try {
      const res = await api.post(`/rbac/employees/${profile.employee.id}/reset`);
      onToast(res.data.message || 'Employee reset to role defaults', 'success');
      setShowResetModal(false);
      await fetchEmployeeProfile(profile.employee.id);
      await fetchEmployees();
      onAuditChanged();
      notifyRbacPolicyUpdated();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to reset employee permissions', 'error');
    } finally {
      setResetting(false);
    }
  };

  const handleConfirmCopy = async () => {
    if (!profile || !copySourceId || isSelectedReadOnly) return;
    setCopying(true);
    try {
      const res = await api.post(`/rbac/employees/${profile.employee.id}/copy-from`, {
        sourceUserId: copySourceId,
      });
      onToast(res.data.message || 'Permissions copied successfully', 'success');
      setShowCopyModal(false);
      setCopySourceId('');
      await fetchEmployeeProfile(profile.employee.id);
      await fetchEmployees();
      onAuditChanged();
      notifyRbacPolicyUpdated();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to copy employee permissions', 'error');
    } finally {
      setCopying(false);
    }
  };

  const handleSelectEmployee = (id: string) => {
    if (changedOverridesCount > 0) {
      const proceed = window.confirm(
        `You have ${changedOverridesCount} unsaved override change(s) for ${profile?.employee.name}. Switch employee and discard changes?`
      );
      if (!proceed) return;
    }
    setSelectedEmployeeId(id);
  };

  return (
    <div className="space-y-5">
      {/* Top Section: Employee Search, Filter & Selector */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-brand-600" />
              <span>Employee Selection &amp; Individual Access Directory</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select any employee to customize their individual module &amp; action permissions without affecting other staff in the same role.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[230px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                placeholder="Search employee by name or email..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter employees by role"
              className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loadingList ? (
          <div className="py-6 text-center text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin inline-block mr-2 text-brand-600" />
            Loading internal staff directory...
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            No employees match the current search and role filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 max-h-72 overflow-y-auto pr-1">
            {filteredEmployees.map((emp) => {
              const selected = emp.id === selectedEmployeeId;
              const isSelf = emp.id === currentUserId;
              const hasCustom = emp.summary.customizedActionsCount > 0;

              return (
                <div
                  key={emp.id}
                  onClick={() => handleSelectEmployee(emp.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') handleSelectEmployee(emp.id);
                  }}
                  className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between gap-2.5 ${
                    selected
                      ? 'bg-brand-50/70 border-brand-500 ring-2 ring-brand-500/15 shadow-xs'
                      : 'bg-white border-slate-200 hover:border-brand-300 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-xs font-extrabold text-slate-900 truncate">{emp.name}</p>
                        {isSelf && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                            You
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">{emp.email}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                        {emp.department || 'General'}
                        {emp.designation ? ` • ${emp.designation}` : ''}
                      </p>
                    </div>

                    <span
                      className={`text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                        emp.isImmutable
                          ? 'bg-slate-900 text-accent-cyan border-slate-800'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {emp.role.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-1.5 text-[10px]">
                      <span className="font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                        {emp.summary.grantedModules}/{emp.summary.totalModules} modules
                      </span>
                      {hasCustom ? (
                        <span className="font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                          <Sparkles className="w-2.5 h-2.5" />
                          {emp.summary.customizedActionsCount} Custom
                        </span>
                      ) : (
                        <span className="text-slate-400">Role Default</span>
                      )}
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2 py-1 rounded-lg inline-flex items-center gap-1 ${
                        selected
                          ? 'bg-brand-600 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>{selected ? 'Managing' : 'Manage Access'}</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Employee Profile, Summary & Action Controls */}
      {listError ? (
        <div className="bg-white rounded-2xl border border-rose-200 p-6 text-center space-y-2">
          <AlertTriangle className="w-6 h-6 text-rose-500 mx-auto" />
          <p className="text-xs font-semibold text-rose-700">{listError}</p>
          <button
            type="button"
            onClick={fetchEmployees}
            className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-bold"
          >
            Retry
          </button>
        </div>
      ) : loadingProfile ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <Loader2 className="w-5 h-5 animate-spin text-brand-600 mx-auto mb-2" />
          <p className="text-xs text-slate-500">Loading employee PostgreSQL permission profile...</p>
        </div>
      ) : profileError ? (
        <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-2">
          <AlertTriangle className="w-6 h-6 text-rose-500 mx-auto" />
          <p className="text-xs font-semibold text-rose-700">{profileError}</p>
        </div>
      ) : profile ? (
        <>
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center font-extrabold text-sm shrink-0 ${
                    profile.employee.isImmutable
                      ? 'bg-navy-900 text-accent-cyan'
                      : 'bg-brand-600 text-white'
                  }`}
                >
                  {profile.employee.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-extrabold text-slate-900">
                      {profile.employee.name}
                    </h3>
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200">
                      Role: {profile.employee.role.replace(/_/g, ' ')}
                    </span>
                    {!profile.employee.isActive && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                        Inactive Account
                      </span>
                    )}
                    {profile.employee.isImmutable && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900 text-accent-cyan inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" /> Unrestricted Super Admin
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {profile.employee.email} • Department:{' '}
                    <span className="font-semibold text-slate-700">
                      {profile.employee.department || 'Unassigned'}
                    </span>
                    {profile.employee.employeeCode ? ` • ID: ${profile.employee.employeeCode}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isSelectedReadOnly}
                  onClick={() => {
                    setCopySourceId('');
                    setShowCopyModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition disabled:opacity-45"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Permissions From Another Employee</span>
                </button>

                <button
                  type="button"
                  disabled={isSelectedReadOnly || liveSummary.customizedActionsCount === 0}
                  onClick={() => setShowResetModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl transition disabled:opacity-45"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset to Role Defaults</span>
                </button>

                <button
                  type="button"
                  disabled={isSelectedReadOnly || saving || changedOverridesCount === 0}
                  onClick={handleSaveEmployee}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-45"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>{saving ? 'Saving...' : 'Save Employee Permissions'}</span>
                </button>
              </div>
            </div>

            {/* 4 Access Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Modules</p>
                <p className="text-lg font-extrabold text-slate-900 mt-0.5">{liveSummary.totalModules}</p>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Granted Modules</p>
                <p className="text-lg font-extrabold text-emerald-800 mt-0.5">{liveSummary.grantedModules}</p>
              </div>
              <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200">
                <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700">Restricted Modules</p>
                <p className="text-lg font-extrabold text-rose-800 mt-0.5">{liveSummary.restrictedModules}</p>
              </div>
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Customized Overrides</p>
                <p className="text-lg font-extrabold text-amber-800 mt-0.5">{liveSummary.customizedActionsCount}</p>
              </div>
            </div>

            {/* Enabled vs Disabled Modules Pills */}
            <div className="border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowModuleBreakdown(!showModuleBreakdown)}
                className="text-[11px] font-bold text-brand-700 hover:text-brand-800 flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {showModuleBreakdown ? 'Hide' : 'Show'} Enabled ({liveSummary.enabledLabels.length}) &amp; Restricted ({liveSummary.disabledLabels.length}) Modules Breakdown
                </span>
              </button>

              {showModuleBreakdown && (
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                  <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200/70 space-y-1.5">
                    <p className="font-bold text-emerald-800">Enabled Modules ({liveSummary.enabledLabels.length})</p>
                    <div className="flex flex-wrap gap-1.5">
                      {liveSummary.enabledLabels.map((lbl) => (
                        <span key={lbl} className="px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-emerald-800 font-medium">
                          {lbl}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50/50 border border-rose-200/70 space-y-1.5">
                    <p className="font-bold text-rose-800">Restricted Modules ({liveSummary.disabledLabels.length})</p>
                    <div className="flex flex-wrap gap-1.5">
                      {liveSummary.disabledLabels.length === 0 ? (
                        <span className="text-slate-400">None — all modules accessible</span>
                      ) : (
                        liveSummary.disabledLabels.map((lbl) => (
                          <span key={lbl} className="px-2 py-0.5 rounded-md bg-white border border-rose-200 text-rose-800 font-medium">
                            {lbl}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {isSelectedReadOnly && (
              <div className="p-3 rounded-xl bg-slate-900 text-slate-200 text-xs flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-accent-cyan shrink-0" />
                <span>
                  {profile.employee.id === currentUserId
                    ? 'Self-modification guard active: You cannot alter your own individual permission overrides.'
                    : 'Super Admin accounts retain unrestricted access across all modules and cannot be restricted.'}
                </span>
              </div>
            )}

            {changedOverridesCount > 0 && !isSelectedReadOnly && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    <strong>{changedOverridesCount} unsaved override change(s)</strong> for{' '}
                    <strong>{profile.employee.name}</strong>. Click <strong>Save Employee Permissions</strong> to enforce immediately.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDraftOverrides(JSON.parse(JSON.stringify(initialOverrides)))}
                  className="px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100 rounded-lg"
                >
                  Discard Changes
                </button>
              </div>
            )}

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200">
              <span className="font-bold text-slate-700">Override Legend (click cell to cycle):</span>
              <span className="inline-flex items-center gap-1">
                <span className="w-4 h-4 rounded bg-white border border-slate-300 inline-flex items-center justify-center text-emerald-600 font-bold">✓</span>
                Inherit (Allowed by Role)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-4 h-4 rounded bg-slate-100 border border-slate-200 inline-flex items-center justify-center text-slate-400">
                  <X className="w-2.5 h-2.5" />
                </span>
                Inherit (Denied by Role)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-4 h-4 rounded bg-emerald-600 text-white inline-flex items-center justify-center font-bold">+</span>
                Explicit ALLOW Override
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-4 h-4 rounded bg-rose-600 text-white inline-flex items-center justify-center font-bold">✕</span>
                Explicit DENY Override
              </span>
            </div>
          </div>

          {/* Per-Employee 3-State Module Matrix */}
          <div className="space-y-5">
            {groupedModules.map((group) => {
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
                          isSystemConfigGroup
                            ? 'bg-cyan-950 text-accent-cyan border border-cyan-800/50'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {group.items.length} {isSystemConfigGroup ? 'Sections' : 'Modules'}
                      </span>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/60 text-[10px] uppercase tracking-wider text-slate-500">
                          <th className="py-2.5 px-4 min-w-[230px]">Module / Section</th>
                          {ACTION_COLUMNS.map((col) => (
                            <th key={col.key} className="py-2.5 px-3 text-center whitespace-nowrap">
                              {col.shortLabel}
                            </th>
                          ))}
                          {!isSelectedReadOnly && <th className="py-2.5 px-4 text-right">Quick Override</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {group.items.map((mod) => {
                          const roleDef = profile.roleDefaults[mod.key] || {
                            view: false,
                            create: false,
                            edit: false,
                            delete: false,
                            export: false,
                            manage: false,
                          };
                          const ov = draftOverrides[mod.key] || { ...EMPTY_INHERIT };
                          const eff = resolveEffectiveLocal(mod, roleDef, ov, profile.employee.isImmutable);
                          const hasCustomInRow = mod.applicableActions.some((a) => ov[a] !== 'INHERIT');

                          return (
                            <tr
                              key={mod.key}
                              className={`hover:bg-slate-50/80 transition ${
                                hasCustomInRow ? 'bg-amber-50/20' : ''
                              }`}
                            >
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="font-bold text-slate-900">{mod.label}</p>
                                  {mod.isLocked && (
                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-900 text-accent-cyan inline-flex items-center gap-1">
                                      <Lock className="w-2.5 h-2.5" /> Super Admin Only
                                    </span>
                                  )}
                                  {hasCustomInRow && (
                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                                      Customized
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500">{mod.description}</p>
                              </td>

                              {ACTION_COLUMNS.map((col) => {
                                const state: OverrideState = ov[col.key] || 'INHERIT';
                                const inheritedVal = Boolean(roleDef[col.key]);
                                const effectiveVal = Boolean(eff[col.key]);
                                const cellLocked = isSelectedReadOnly || Boolean(mod.isLocked);

                                return (
                                  <td key={col.key} className="py-3 px-3 text-center">
                                    <button
                                      type="button"
                                      disabled={cellLocked}
                                      onClick={() => cycleActionOverride(mod, col.key)}
                                      title={`${mod.label} — ${col.label}: State=${state}, RoleDefault=${inheritedVal ? 'ALLOW' : 'DENY'}, Effective=${effectiveVal ? 'ALLOWED' : 'DENIED'}`}
                                      className={`w-8 h-8 rounded-lg inline-flex flex-col items-center justify-center border transition relative ${
                                        state === 'ALLOW'
                                          ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs hover:bg-emerald-700'
                                          : state === 'DENY'
                                          ? 'bg-rose-600 border-rose-700 text-white shadow-xs hover:bg-rose-700'
                                          : effectiveVal
                                          ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:border-brand-400'
                                          : 'bg-slate-100 border-slate-200 text-slate-400 hover:border-brand-400'
                                      } ${cellLocked ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'}`}
                                    >
                                      {state === 'ALLOW' ? (
                                        <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
                                      ) : state === 'DENY' ? (
                                        <Ban className="w-3.5 h-3.5 stroke-[2.5]" />
                                      ) : effectiveVal ? (
                                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                      ) : (
                                        <X className="w-3 h-3 opacity-60" />
                                      )}
                                    </button>
                                  </td>
                                );
                              })}

                              {!isSelectedReadOnly && (
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  {mod.isLocked ? (
                                    <span className="text-[10px] text-slate-400 font-semibold">Locked</span>
                                  ) : (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => setModuleOverrideMode(mod, 'ALLOW_ALL')}
                                        className="px-2 py-1 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                                      >
                                        Allow
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setModuleOverrideMode(mod, 'DENY_ALL')}
                                        className="px-2 py-1 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                                      >
                                        Deny
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setModuleOverrideMode(mod, 'INHERIT_ALL')}
                                        className="px-2 py-1 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200"
                                      >
                                        Inherit
                                      </button>
                                    </div>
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
      ) : null}

      {/* Copy Permissions From Another Employee Modal */}
      {showCopyModal && profile && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center shrink-0">
                <Copy className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  Copy Permissions to {profile.employee.name}
                </h4>
                <p className="text-xs text-slate-600 mt-1">
                  Select a source employee. {profile.employee.name} will receive the exact same effective module permissions (stored as clean individual overrides relative to their {profile.employee.role.replace(/_/g, ' ')} role).
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Source Employee</label>
              <select
                value={copySourceId}
                onChange={(e) => setCopySourceId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              >
                <option value="">-- Choose an employee to copy from --</option>
                {employees
                  .filter((e) => e.id !== profile.employee.id && e.role !== ('CLIENT' as Role))
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.role.replace(/_/g, ' ')}) — {e.email}
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCopyModal(false)}
                disabled={copying}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCopy}
                disabled={copying || !copySourceId}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl disabled:opacity-50"
              >
                {copying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copying ? 'Copying...' : 'Copy & Apply'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Employee Overrides Modal */}
      {showResetModal && profile && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  Reset {profile.employee.name} to Role Defaults?
                </h4>
                <p className="text-xs text-slate-600 mt-1">
                  This clears all custom overrides for {profile.employee.name} so they strictly inherit the{' '}
                  <strong>{profile.employee.role.replace(/_/g, ' ')}</strong> role policy.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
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
                <span>{resetting ? 'Resetting...' : 'Reset to Role Defaults'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
