import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../../services/api';
import { notifyRbacPolicyUpdated } from '../../utils/rbacRoutes';
import {
  ClientAccessProfile,
  ClientModuleKey,
  ClientModuleOverrideState,
  ClientOverrideDecision,
  ClientPermissionDecision,
  ClientPolicyMatrix,
  ClientPortalModuleDefinition,
  ClientRbacListItem,
} from '../../types';
import {
  ShieldCheck,
  Save,
  RotateCcw,
  Lock,
  Check,
  X,
  Search,
  Loader2,
  AlertTriangle,
  Users,
  UserCheck,
  Clock,
  SlidersHorizontal,
} from 'lucide-react';

interface ClientPortalPermissionsTabProps {
  isSuperAdmin: boolean;
  searchQuery: string;
  onAuditChanged: () => void;
  onToast: (message: string, type: 'success' | 'error') => void;
  onDirtyChange?: (dirty: boolean) => void;
}

const DECISION_BADGE: Record<
  ClientPermissionDecision,
  { label: string; activeClass: string }
> = {
  ALLOW: {
    label: 'Allow',
    activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-xs',
  },
  REQUIRE_ADMIN_APPROVAL: {
    label: 'Require Admin Approval',
    activeClass: 'bg-amber-600 text-white border-amber-600 shadow-xs',
  },
  DENY: {
    label: 'Deny',
    activeClass: 'bg-rose-600 text-white border-rose-600 shadow-xs',
  },
};

export const ClientPortalPermissionsTab: React.FC<ClientPortalPermissionsTabProps> = ({
  isSuperAdmin,
  searchQuery,
  onAuditChanged,
  onToast,
  onDirtyChange,
}) => {
  const [subMode, setSubMode] = useState<'role' | 'accounts'>('role');

  // Role Defaults state
  const [modules, setModules] = useState<ClientPortalModuleDefinition[]>([]);
  const [policies, setPolicies] = useState<Partial<ClientPolicyMatrix>>({});
  const [initialPolicies, setInitialPolicies] = useState<Partial<ClientPolicyMatrix>>({});
  const [loading, setLoading] = useState(true);
  const [savingPolicies, setSavingPolicies] = useState(false);
  const [resettingPolicies, setResettingPolicies] = useState(false);
  const [showResetPoliciesModal, setShowResetPoliciesModal] = useState(false);

  // Per-client Account Overrides state
  const [clients, setClients] = useState<ClientRbacListItem[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [loadingClients, setLoadingClients] = useState(false);
  const [selectedClientUserId, setSelectedClientUserId] = useState<string | null>(null);
  const [clientProfile, setClientProfile] = useState<ClientAccessProfile | null>(null);
  const [draftOverrides, setDraftOverrides] = useState<
    Record<string, { enabledOverride: ClientModuleOverrideState; actionOverrides: Record<string, ClientOverrideDecision> }>
  >({});
  const [initialOverrides, setInitialOverrides] = useState<
    Record<string, { enabledOverride: ClientModuleOverrideState; actionOverrides: Record<string, ClientOverrideDecision> }>
  >({});
  const [loadingClientProfile, setLoadingClientProfile] = useState(false);
  const [savingOverrides, setSavingOverrides] = useState(false);
  const [resettingOverrides, setResettingOverrides] = useState(false);

  const fetchClientPolicies = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/rbac/client-policies');
      const d = res.data?.data;
      setModules(Array.isArray(d?.modules) ? d.modules : []);
      const safePolicies = d?.policies || {};
      setPolicies(safePolicies);
      setInitialPolicies(JSON.parse(JSON.stringify(safePolicies)));
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to load Client Portal policies', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  const fetchClients = useCallback(async () => {
    setLoadingClients(true);
    try {
      const res = await api.get('/rbac/clients');
      const list: ClientRbacListItem[] = res.data?.data?.clients || [];
      setClients(list);
      setSelectedClientUserId((prev) => {
        if (prev && list.some((c) => c.id === prev)) return prev;
        return list[0]?.id || null;
      });
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to load Client Portal accounts', 'error');
    } finally {
      setLoadingClients(false);
    }
  }, [onToast]);

  const fetchClientAccountProfile = useCallback(
    async (userId: string) => {
      setLoadingClientProfile(true);
      try {
        const res = await api.get(`/rbac/clients/${userId}`);
        const d: ClientAccessProfile = res.data?.data;
        setClientProfile(d);
        setDraftOverrides(JSON.parse(JSON.stringify(d.overrides || {})));
        setInitialOverrides(JSON.parse(JSON.stringify(d.overrides || {})));
      } catch (err: any) {
        onToast(err?.response?.data?.message || 'Failed to load client account profile', 'error');
        setClientProfile(null);
      } finally {
        setLoadingClientProfile(false);
      }
    },
    [onToast]
  );

  useEffect(() => {
    fetchClientPolicies();
  }, [fetchClientPolicies]);

  useEffect(() => {
    if (subMode === 'accounts' && clients.length === 0) {
      fetchClients();
    }
  }, [subMode, clients.length, fetchClients]);

  useEffect(() => {
    if (subMode === 'accounts' && selectedClientUserId) {
      fetchClientAccountProfile(selectedClientUserId);
    }
  }, [subMode, selectedClientUserId, fetchClientAccountProfile]);

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return modules;
    return modules.filter(
      (m) =>
        m.label.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.actions.some((a) => a.label.toLowerCase().includes(q))
    );
  }, [modules, searchQuery]);

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.clientProfile?.companyName || '').toLowerCase().includes(q) ||
        (c.clientProfile?.clientId || '').toLowerCase().includes(q)
    );
  }, [clients, clientSearch]);

  const changedRolePolicyCount = useMemo(() => {
    let count = 0;
    for (const mod of modules) {
      const cur = policies[mod.key];
      const orig = initialPolicies[mod.key];
      if (!cur || !orig) continue;
      if (cur.enabled !== orig.enabled) count++;
      for (const act of mod.actions) {
        if (cur.permissions?.[act.key] !== orig.permissions?.[act.key]) count++;
      }
    }
    return count;
  }, [modules, policies, initialPolicies]);

  const changedOverrideCount = useMemo(() => {
    let count = 0;
    for (const mod of modules) {
      const cur = draftOverrides[mod.key];
      const orig = initialOverrides[mod.key];
      if (!cur || !orig) continue;
      if (cur.enabledOverride !== orig.enabledOverride) count++;
      for (const act of mod.actions) {
        if (cur.actionOverrides?.[act.key] !== orig.actionOverrides?.[act.key]) count++;
      }
    }
    return count;
  }, [modules, draftOverrides, initialOverrides]);

  useEffect(() => {
    onDirtyChange?.(changedRolePolicyCount > 0 || changedOverrideCount > 0);
  }, [changedRolePolicyCount, changedOverrideCount, onDirtyChange]);

  const roleSummary = useMemo(() => {
    let enabledMods = 0;
    let disabledMods = 0;
    let allowedActions = 0;
    let approvalActions = 0;

    for (const mod of modules) {
      const p = policies[mod.key];
      if (p?.enabled) enabledMods++;
      else disabledMods++;
      for (const act of mod.actions) {
        const d = p?.enabled ? p?.permissions?.[act.key] : 'DENY';
        if (d === 'ALLOW') allowedActions++;
        else if (d === 'REQUIRE_ADMIN_APPROVAL') approvalActions++;
      }
    }

    return {
      totalModules: modules.length,
      enabledMods,
      disabledMods,
      allowedActions,
      approvalActions,
    };
  }, [modules, policies]);

  const toggleModuleEnabled = (moduleKey: ClientModuleKey) => {
    if (!isSuperAdmin) return;
    setPolicies((prev) => {
      const cur = prev[moduleKey] || { enabled: true, permissions: {} };
      return {
        ...prev,
        [moduleKey]: {
          ...cur,
          enabled: !cur.enabled,
        },
      };
    });
  };

  const setModuleActionDecision = (
    moduleKey: ClientModuleKey,
    actionKey: string,
    decision: ClientPermissionDecision
  ) => {
    if (!isSuperAdmin) return;
    setPolicies((prev) => {
      const cur = prev[moduleKey] || { enabled: true, permissions: {} };
      return {
        ...prev,
        [moduleKey]: {
          ...cur,
          enabled: decision !== 'DENY' ? true : cur.enabled,
          permissions: {
            ...(cur.permissions || {}),
            [actionKey]: decision,
          },
        },
      };
    });
  };

  const handleSavePolicies = async () => {
    if (!isSuperAdmin) return;
    setSavingPolicies(true);
    try {
      const res = await api.put('/rbac/client-policies', { policies });
      onToast(res.data?.message || 'Client Portal policies saved', 'success');
      await fetchClientPolicies();
      if (selectedClientUserId) {
        await fetchClientAccountProfile(selectedClientUserId);
      }
      onAuditChanged();
      notifyRbacPolicyUpdated();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to save Client Portal policies', 'error');
    } finally {
      setSavingPolicies(false);
    }
  };

  const handleResetPolicies = async () => {
    if (!isSuperAdmin) return;
    setResettingPolicies(true);
    try {
      const res = await api.post('/rbac/client-policies/reset', {});
      onToast(res.data?.message || 'Client Portal permissions reset to defaults', 'success');
      setShowResetPoliciesModal(false);
      await fetchClientPolicies();
      if (selectedClientUserId) {
        await fetchClientAccountProfile(selectedClientUserId);
      }
      onAuditChanged();
      notifyRbacPolicyUpdated();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to reset Client Portal policies', 'error');
    } finally {
      setResettingPolicies(false);
    }
  };

  const setOverrideModuleState = (
    moduleKey: ClientModuleKey,
    enabledOverride: ClientModuleOverrideState
  ) => {
    if (!isSuperAdmin) return;
    setDraftOverrides((prev) => {
      const cur = prev[moduleKey] || { enabledOverride: 'INHERIT', actionOverrides: {} };
      return {
        ...prev,
        [moduleKey]: {
          ...cur,
          enabledOverride,
        },
      };
    });
  };

  const setOverrideActionState = (
    moduleKey: ClientModuleKey,
    actionKey: string,
    decision: ClientOverrideDecision
  ) => {
    if (!isSuperAdmin) return;
    setDraftOverrides((prev) => {
      const cur = prev[moduleKey] || { enabledOverride: 'INHERIT', actionOverrides: {} };
      return {
        ...prev,
        [moduleKey]: {
          ...cur,
          actionOverrides: {
            ...(cur.actionOverrides || {}),
            [actionKey]: decision,
          },
        },
      };
    });
  };

  const handleSaveOverrides = async () => {
    if (!isSuperAdmin || !selectedClientUserId) return;
    setSavingOverrides(true);
    try {
      const res = await api.put(`/rbac/clients/${selectedClientUserId}`, {
        overrides: draftOverrides,
      });
      onToast(res.data?.message || 'Client account permissions saved', 'success');
      await Promise.all([
        fetchClientAccountProfile(selectedClientUserId),
        fetchClients(),
      ]);
      onAuditChanged();
      notifyRbacPolicyUpdated();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to save client account overrides', 'error');
    } finally {
      setSavingOverrides(false);
    }
  };

  const handleResetOverrides = async () => {
    if (!isSuperAdmin || !selectedClientUserId) return;
    setResettingOverrides(true);
    try {
      const res = await api.post(`/rbac/clients/${selectedClientUserId}/reset`, {});
      onToast(res.data?.message || 'Client account reset to role defaults', 'success');
      await Promise.all([
        fetchClientAccountProfile(selectedClientUserId),
        fetchClients(),
      ]);
      onAuditChanged();
      notifyRbacPolicyUpdated();
    } catch (err: any) {
      onToast(err?.response?.data?.message || 'Failed to reset client account overrides', 'error');
    } finally {
      setResettingOverrides(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
        <Loader2 className="w-7 h-7 animate-spin text-brand-600 mx-auto mb-3" />
        <p className="text-xs text-slate-600 font-semibold">
          Loading Client Portal Permission Configuration...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Sub-mode Switcher + Banner */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubMode('role')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition border ${
              subMode === 'role'
                ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>CLIENT Role Default Policy</span>
          </button>

          <button
            type="button"
            onClick={() => setSubMode('accounts')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition border ${
              subMode === 'accounts'
                ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Individual Client Accounts</span>
          </button>

          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-cyan-50 text-cyan-800 border border-cyan-200">
            Isolated from Employee Roles
          </span>
        </div>

        {subMode === 'role' && isSuperAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowResetPoliciesModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Client Defaults</span>
            </button>

            {changedRolePolicyCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPolicies(JSON.parse(JSON.stringify(initialPolicies)));
                  onToast('Discarded unsaved Client Portal policy edits', 'success');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
              >
                <X className="w-3.5 h-3.5" />
                <span>Discard ({changedRolePolicyCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSavePolicies}
              disabled={savingPolicies || changedRolePolicyCount === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50"
            >
              {savingPolicies ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{savingPolicies ? 'Saving...' : 'Save Client Permissions'}</span>
            </button>
          </div>
        )}
      </div>

      {/* MODE 1: CLIENT ROLE DEFAULT POLICY */}
      {subMode === 'role' && (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Portal Modules
              </p>
              <p className="text-lg font-extrabold text-slate-900 mt-0.5">{roleSummary.totalModules}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                Enabled Modules
              </p>
              <p className="text-lg font-extrabold text-emerald-800 mt-0.5">{roleSummary.enabledMods}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200">
              <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                Disabled Modules
              </p>
              <p className="text-lg font-extrabold text-rose-800 mt-0.5">{roleSummary.disabledMods}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-brand-50/70 border border-brand-200">
              <p className="text-[10px] font-bold uppercase tracking-wider text-brand-700">
                Allowed / Approval Actions
              </p>
              <p className="text-lg font-extrabold text-brand-800 mt-0.5">
                {roleSummary.allowedActions} Allow • {roleSummary.approvalActions} Approval
              </p>
            </div>
          </div>

          {changedRolePolicyCount > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-2 text-xs text-amber-900">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  You have <strong>{changedRolePolicyCount} unsaved Client Portal permission change(s)</strong>. Click{' '}
                  <strong>Save Client Permissions</strong> to apply immediately.
                </span>
              </div>
            </div>
          )}

          {/* 11 Client Portal Modules */}
          <div className="space-y-4">
            {filteredModules.map((mod) => {
              const policy = policies[mod.key] || { enabled: true, permissions: {} };
              return (
                <div
                  key={mod.key}
                  className={`bg-white rounded-2xl border shadow-xs overflow-hidden transition ${
                    policy.enabled ? 'border-slate-200' : 'border-rose-200 bg-rose-50/20'
                  }`}
                >
                  <div className="px-5 py-3.5 bg-slate-50/90 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-navy-900 text-accent-cyan">
                          #{mod.order}
                        </span>
                        <h3 className="text-sm font-extrabold text-slate-900">{mod.label}</h3>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            policy.enabled
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-100 text-rose-700 border-rose-200'
                          }`}
                        >
                          {policy.enabled ? 'Module Enabled' : 'Module Disabled'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{mod.description}</p>
                    </div>

                    <button
                      type="button"
                      disabled={!isSuperAdmin}
                      onClick={() => toggleModuleEnabled(mod.key)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition shrink-0 ${
                        policy.enabled
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                          : 'bg-slate-200 hover:bg-slate-300 text-slate-700 border-slate-300'
                      } disabled:opacity-60`}
                    >
                      {policy.enabled ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                      <span>{policy.enabled ? 'Enabled' : 'Disabled'}</span>
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {mod.actions.map((act) => {
                      const currentDecision: ClientPermissionDecision =
                        policy.permissions?.[act.key] || act.defaultValue;
                      return (
                        <div
                          key={act.key}
                          className={`px-5 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                            !policy.enabled ? 'opacity-55' : ''
                          }`}
                        >
                          <div>
                            <p className="text-xs font-bold text-slate-800">{act.label}</p>
                            <p className="text-[11px] text-slate-500">{act.description}</p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {act.allowedDecisions.map((dec) => {
                              const isSelected = currentDecision === dec;
                              const meta = DECISION_BADGE[dec];
                              return (
                                <button
                                  key={dec}
                                  type="button"
                                  disabled={!isSuperAdmin || !policy.enabled}
                                  onClick={() => setModuleActionDecision(mod.key, act.key, dec)}
                                  className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition inline-flex items-center gap-1 ${
                                    isSelected
                                      ? meta.activeClass
                                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                                  } disabled:opacity-50`}
                                >
                                  {dec === 'REQUIRE_ADMIN_APPROVAL' && <Clock className="w-3 h-3" />}
                                  <span>{meta.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* MODE 2: INDIVIDUAL CLIENT ACCOUNTS */}
      {subMode === 'accounts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Client List */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col max-h-[750px]">
            <div className="p-4 border-b border-slate-200 space-y-2.5 bg-slate-50/70">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                  Client Portal Accounts ({filteredClients.length})
                </h3>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder="Search company, client ID, email..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {loadingClients ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-brand-600" />
                  Loading Client Accounts...
                </div>
              ) : filteredClients.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No Client Portal accounts found.
                </div>
              ) : (
                filteredClients.map((c) => {
                  const active = selectedClientUserId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedClientUserId(c.id)}
                      className={`w-full text-left p-3.5 transition ${
                        active
                          ? 'bg-brand-50/90 border-l-4 border-brand-600'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-slate-900 truncate">
                            {c.clientProfile?.companyName || c.name}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">{c.email}</p>
                        </div>
                        {c.clientProfile?.clientId && (
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                            {c.clientProfile.clientId}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-2 text-[10px] font-bold">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {c.summary.enabledModules}/{c.summary.totalModules} Enabled
                        </span>
                        {c.summary.customizedActionsCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                            {c.summary.customizedActionsCount} Override(s)
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Client Account Permission Editor */}
          <div className="lg:col-span-8 space-y-4">
            {loadingClientProfile ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs">
                <Loader2 className="w-6 h-6 animate-spin text-brand-600 mx-auto mb-2" />
                <p className="text-xs text-slate-500">Loading client permission profile...</p>
              </div>
            ) : !clientProfile ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-10 text-center text-xs text-slate-400">
                Select a Client Portal account to configure per-client module and permission overrides.
              </div>
            ) : (
              <>
                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-brand-600" />
                      <h3 className="text-sm font-extrabold text-slate-900">
                        {clientProfile.clientUser.clientProfile?.companyName || clientProfile.clientUser.name}
                      </h3>
                      {clientProfile.clientUser.clientProfile?.clientId && (
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-brand-50 text-brand-700 border border-brand-200">
                          {clientProfile.clientUser.clientProfile.clientId}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {clientProfile.clientUser.email} • Overrides layer on top of default CLIENT role permissions
                    </p>
                  </div>

                  {isSuperAdmin && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleResetOverrides}
                        disabled={resettingOverrides}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset to Role Default</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveOverrides}
                        disabled={savingOverrides || changedOverrideCount === 0}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs disabled:opacity-50"
                      >
                        {savingOverrides ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        <span>Save Client Overrides</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  {filteredModules.map((mod) => {
                    const roleDef = clientProfile.roleDefaults[mod.key];
                    const ov = draftOverrides[mod.key] || {
                      enabledOverride: 'INHERIT',
                      actionOverrides: {},
                    };
                    const effEnabled =
                      ov.enabledOverride === 'ALLOW'
                        ? true
                        : ov.enabledOverride === 'DENY'
                        ? false
                        : Boolean(roleDef?.enabled);

                    return (
                      <div
                        key={mod.key}
                        className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
                      >
                        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <SlidersHorizontal className="w-3.5 h-3.5 text-brand-600" />
                            <span className="text-xs font-extrabold text-slate-900">{mod.label}</span>
                            <span className="text-[10px] text-slate-500">
                              (Default: {roleDef?.enabled ? 'Enabled' : 'Disabled'})
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            {(['INHERIT', 'ALLOW', 'DENY'] as ClientModuleOverrideState[]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                disabled={!isSuperAdmin}
                                onClick={() => setOverrideModuleState(mod.key, st)}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition ${
                                  ov.enabledOverride === st
                                    ? st === 'ALLOW'
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : st === 'DENY'
                                      ? 'bg-rose-600 text-white border-rose-600'
                                      : 'bg-navy-900 text-white border-navy-900'
                                    : 'bg-white text-slate-600 border-slate-200'
                                }`}
                              >
                                {st === 'INHERIT' ? 'Inherit' : st === 'ALLOW' ? 'Force Enable' : 'Force Disable'}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="divide-y divide-slate-100">
                          {mod.actions.map((act) => {
                            const roleDefaultDecision = roleDef?.permissions?.[act.key] || act.defaultValue;
                            const curOv = ov.actionOverrides?.[act.key] || 'INHERIT';
                            const effDecision = !effEnabled
                              ? 'DENY'
                              : curOv === 'INHERIT'
                              ? roleDefaultDecision
                              : curOv;

                            return (
                              <div
                                key={act.key}
                                className={`px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                                  !effEnabled ? 'opacity-50' : ''
                                }`}
                              >
                                <div>
                                  <span className="font-bold text-slate-800">{act.label}</span>
                                  <span className="ml-2 text-[10px] text-slate-500">
                                    Effective: <strong>{effDecision}</strong>
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-1">
                                  {(['INHERIT', ...act.allowedDecisions] as ClientOverrideDecision[]).map(
                                    (opt) => (
                                      <button
                                        key={opt}
                                        type="button"
                                        disabled={!isSuperAdmin || !effEnabled}
                                        onClick={() => setOverrideActionState(mod.key, act.key, opt)}
                                        className={`px-2 py-0.5 rounded text-[10px] font-bold border transition ${
                                          curOv === opt
                                            ? opt === 'INHERIT'
                                              ? 'bg-slate-800 text-white border-slate-800'
                                              : opt === 'ALLOW'
                                              ? 'bg-emerald-600 text-white border-emerald-600'
                                              : opt === 'REQUIRE_ADMIN_APPROVAL'
                                              ? 'bg-amber-600 text-white border-amber-600'
                                              : 'bg-rose-600 text-white border-rose-600'
                                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                                        }`}
                                      >
                                        {opt === 'INHERIT'
                                          ? `Inherit (${DECISION_BADGE[roleDefaultDecision].label})`
                                          : DECISION_BADGE[opt].label}
                                      </button>
                                    )
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {showResetPoliciesModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  Reset Client Portal Permissions to Default?
                </h4>
                <p className="text-xs text-slate-600 mt-1">
                  This restores all 11 Client Portal modules and default CLIENT role permissions (including Require Admin Approval for GST/Legal changes and Deny for delete/internal edits).
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowResetPoliciesModal(false)}
                disabled={resettingPolicies}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetPolicies}
                disabled={resettingPolicies}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl disabled:opacity-50"
              >
                {resettingPolicies ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                )}
                <span>{resettingPolicies ? 'Resetting...' : 'Confirm Reset'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
