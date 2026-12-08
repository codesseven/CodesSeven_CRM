import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Client } from '../types';
import { downloadEntityExport } from '../utils/exportUtils';
import {
  ViewClientModal,
  EditClientModal,
  DeleteClientDialog,
  ClientRecord
} from '../components/clients/ClientModals';
import { Toast } from '../components/leads/LeadModals';
import { ClientSearchBar, ClientSuggestion } from '../components/clients/ClientSearchBar';
import { CreateClientModal } from '../components/clients/CreateClientModal';
import {
  Plus,
  Download,
  Key,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  Pencil,
  Trash2,
  RefreshCw,
  AlertCircle
} from 'lucide-react';

export const ClientsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const canDelete = hasRole('SUPER_ADMIN', 'ADMIN');
  const canManagePortal = hasRole('SUPER_ADMIN');
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  // Modals State
  const [viewClient, setViewClient] = useState<ClientRecord | null>(null);
  const [editClient, setEditClient] = useState<ClientRecord | null>(null);
  const [deleteClient, setDeleteClient] = useState<ClientRecord | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Portal Account Modal
  const [portalModalClient, setPortalModalClient] = useState<Client | null>(null);
  const [portalModalMode, setPortalModalMode] = useState<'create' | 'manage'>('create');
  const [portalEmail, setPortalEmail] = useState('');
  const [portalPassword, setPortalPassword] = useState('');
  const [showPortalPassword, setShowPortalPassword] = useState(false);
  const [portalSubmitting, setPortalSubmitting] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);

  // Create Client Modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const fetchClients = async (searchOverride?: string, pageOverride?: number) => {
    setLoading(true);
    try {
      const activeQuery = searchOverride !== undefined ? searchOverride : appliedSearch;
      const activePage = pageOverride !== undefined ? pageOverride : page;
      const params = new URLSearchParams();
      params.append('page', String(activePage));
      params.append('limit', '15');
      if (activeQuery.trim()) {
        params.append('search', activeQuery.trim());
      }

      const res = await api.get(`/clients?${params.toString()}`);
      setClients(res.data.data);
      setTotalCount(res.data.pagination.total);
      setTotalPages(res.data.pagination.totalPages);
    } catch (err) {
      console.error('Failed to fetch clients:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClients(appliedSearch, page);
  }, [page, appliedSearch]);

  const handleSubmitSearch = (query: string) => {
    setAppliedSearch(query.trim());
    setPage(1);
    if (page === 1 && appliedSearch === query.trim()) {
      fetchClients(query.trim(), 1);
    }
  };

  const handleSelectSuggestion = (client: ClientSuggestion) => {
    setSearch(client.clientId);
    setAppliedSearch(client.clientId);
    setPage(1);
    if (page === 1 && appliedSearch === client.clientId) {
      fetchClients(client.clientId, 1);
    }
  };

  const handleClearSearch = () => {
    setSearch('');
    setAppliedSearch('');
    setPage(1);
    if (page === 1 && appliedSearch === '') {
      fetchClients('', 1);
    }
  };

  const openPortalCreateModal = (client: Client) => {
    setPortalModalClient(client);
    setPortalModalMode('create');
    setPortalEmail((client.email || '').trim().toLowerCase());
    setPortalPassword('');
    setShowPortalPassword(false);
    setPortalError(null);
  };

  const openPortalManageModal = (client: Client) => {
    setPortalModalClient(client);
    setPortalModalMode('manage');
    setPortalEmail((client.user?.email || client.email || '').trim().toLowerCase());
    setPortalPassword('');
    setShowPortalPassword(false);
    setPortalError(null);
  };

  const closePortalModal = () => {
    setPortalModalClient(null);
    setPortalPassword('');
    setShowPortalPassword(false);
    setPortalError(null);
  };

  const generateStrongPassword = () => {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnopqrstuvwxyz';
    const digits = '23456789';
    const symbols = '@#$!%*';
    const all = upper + lower + digits + symbols;
    const array = new Uint32Array(12);
    window.crypto.getRandomValues(array);
    const chars = [
      upper[array[0] % upper.length],
      lower[array[1] % lower.length],
      digits[array[2] % digits.length],
      symbols[array[3] % symbols.length],
      ...Array.from(array.slice(4), (v) => all[v % all.length]),
    ];
    for (let i = chars.length - 1; i > 0; i--) {
      const j = array[i % array.length] % (i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    setPortalPassword(chars.join(''));
    setShowPortalPassword(true);
    setPortalError(null);
  };

  const extractApiError = (err: any, fallback: string): string => {
    const serverMessage = err?.response?.data?.message || err?.response?.data?.error;
    if (typeof serverMessage === 'string' && serverMessage.trim()) {
      return serverMessage;
    }
    const status = err?.response?.status;
    if (status === 404) {
      return 'Portal endpoint not found (404). Please verify the backend server is running the latest build.';
    }
    if (status === 401) {
      return 'Your session has expired. Please sign in again.';
    }
    if (status === 403) {
      return 'Forbidden: Only Super Admin users can perform Client Portal actions.';
    }
    if (status) {
      return `Request failed (${status})${err?.response?.statusText ? `: ${err.response.statusText}` : ''}`;
    }
    return err?.message || fallback;
  };

  const handleProvisionPortal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalModalClient || portalSubmitting) return;

    const normalizedEmail = portalEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setPortalError('Please enter a valid login email address.');
      return;
    }

    if (portalPassword.trim().length < 8) {
      setPortalError('Password must be at least 8 characters long.');
      return;
    }

    setPortalSubmitting(true);
    setPortalError(null);
    try {
      await api.post(`/clients/${portalModalClient.id}/create-portal-account`, {
        email: normalizedEmail,
        password: portalPassword,
      });
      setToast({
        message: `Client Portal credentials provisioned for ${normalizedEmail}`,
        type: 'success',
      });
      closePortalModal();
      fetchClients();
    } catch (err: any) {
      setPortalError(extractApiError(err, 'Failed to provision portal account'));
    } finally {
      setPortalSubmitting(false);
    }
  };

  const handleResetPortalPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalModalClient || portalSubmitting) return;

    if (portalPassword.trim().length < 8) {
      setPortalError('New password must be at least 8 characters long.');
      return;
    }

    setPortalSubmitting(true);
    setPortalError(null);
    try {
      const res = await api.post(`/clients/${portalModalClient.id}/reset-portal-password`, {
        password: portalPassword,
      });
      if (!res.data?.success) {
        setPortalError(res.data?.message || 'Password reset did not complete');
        return;
      }
      setToast({
        message: `Client Portal password updated for ${res.data?.data?.email || portalEmail}`,
        type: 'success',
      });
      closePortalModal();
      fetchClients();
    } catch (err: any) {
      setPortalError(extractApiError(err, 'Failed to reset portal password'));
    } finally {
      setPortalSubmitting(false);
    }
  };

  const handleTogglePortalStatus = async () => {
    if (!portalModalClient?.user || portalSubmitting) return;
    const nextState = !portalModalClient.user.isActive;
    setPortalSubmitting(true);
    setPortalError(null);
    try {
      const res = await api.patch(`/clients/${portalModalClient.id}/portal-status`, {
        isActive: nextState,
      });
      const updatedUser = res.data?.data;
      setPortalModalClient({
        ...portalModalClient,
        user: updatedUser || { ...portalModalClient.user, isActive: nextState },
      });
      setToast({
        message: `Portal login ${nextState ? 'activated' : 'deactivated'} for ${portalEmail}`,
        type: 'success',
      });
      fetchClients();
    } catch (err: any) {
      setPortalError(extractApiError(err, 'Failed to update portal status'));
    } finally {
      setPortalSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Client Accounts Directory</span>
            <span className="text-xs bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full font-bold border border-brand-200">
              {totalCount} Active Accounts
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Converted business accounts, billing profiles, and portal credentials
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => downloadEntityExport(appliedSearch ? `/clients/export?search=${encodeURIComponent(appliedSearch)}` : '/clients/export', `CodesSeven_Clients_${Date.now()}.xlsx`, 'xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
            title="Download Clients Excel file"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Export Excel</span>
          </button>

          <button
            onClick={() => downloadEntityExport(appliedSearch ? `/clients/export?search=${encodeURIComponent(appliedSearch)}` : '/clients/export', `CodesSeven_Clients_${Date.now()}.csv`, 'csv')}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
            title="Download Clients CSV file"
          >
            <span>CSV</span>
          </button>

          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>New Client Account</span>
          </button>
        </div>
      </div>

      {/* Search Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm relative z-30">
        <ClientSearchBar
          value={search}
          onChange={setSearch}
          onSubmitSearch={handleSubmitSearch}
          onSelectClient={handleSelectSuggestion}
          onOpenClient={(client) => setViewClient(client as unknown as ClientRecord)}
          onClear={handleClearSearch}
        />
      </div>

      {/* Clients Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs table-fixed">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-extrabold">
              <tr>
                <th className="py-2.5 px-2.5 w-[14%] min-w-[115px]">Client ID</th>
                <th className="py-2.5 px-2.5 w-[20%] min-w-[145px]">Company Name</th>
                <th className="py-2.5 px-2.5 w-[17%] min-w-[130px]">Contact Representative</th>
                <th className="py-2.5 px-2 w-[13%] min-w-[105px]">Phone / WhatsApp</th>
                <th className="py-2.5 px-2 w-[11%] min-w-[85px]">City / State</th>
                <th className="py-2.5 px-2 w-[11%] min-w-[95px]">GSTIN</th>
                <th className="py-2.5 px-2 w-[14%] min-w-[100px]">Portal Login</th>
                <th className="py-2.5 px-2.5 w-[12%] min-w-[100px] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <div className="inline-block w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
                    <p className="mt-2 text-xs">Loading client records...</p>
                  </td>
                </tr>
              ) : clients.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No client accounts found.
                  </td>
                </tr>
              ) : (
                clients.map((client) => (
                  <tr key={client.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setViewClient(client as unknown as ClientRecord)}
                        className="font-mono font-bold text-xs text-brand-700 hover:text-brand-900 hover:underline inline-flex items-center gap-1 cursor-pointer text-left transition group/id"
                        title={`Click to open full profile of ${client.clientId}`}
                      >
                        <span className="truncate">{client.clientId}</span>
                        <ExternalLink className="w-3 h-3 text-brand-500 opacity-60 group-hover/id:opacity-100 group-hover/id:translate-x-0.5 transition-all flex-shrink-0" />
                      </button>
                    </td>

                    <td className="py-2.5 px-2.5 font-bold text-slate-900">
                      <p className="truncate text-xs" title={client.companyName}>{client.companyName}</p>
                    </td>

                    <td className="py-2.5 px-2.5">
                      <p className="font-semibold text-slate-800 text-xs truncate" title={client.contactPerson}>{client.contactPerson}</p>
                      <p className="text-[10px] text-slate-400 truncate" title={client.email}>{client.email}</p>
                    </td>

                    <td className="py-2.5 px-2 font-mono text-slate-600 text-xs whitespace-nowrap">
                      {client.phone}
                    </td>

                    <td className="py-2.5 px-2 text-slate-600 text-xs truncate" title={client.city ? `${client.city}, ${client.state || 'MH'}` : '—'}>
                      {client.city ? `${client.city}, ${client.state || 'MH'}` : '—'}
                    </td>

                    <td className="py-2.5 px-2 font-mono text-[11px] text-slate-700 whitespace-nowrap truncate" title={client.gstin || 'Unregistered'}>
                      {client.gstin || 'Unregistered'}
                    </td>

                    <td className="py-2.5 px-2 whitespace-nowrap">
                      {client.user ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <ShieldCheck className="w-3 h-3 flex-shrink-0" />
                          <span>Active</span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400">Not provisioned</span>
                      )}
                    </td>

                    <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setViewClient(client as unknown as ClientRecord)}
                          title="View client profile"
                          className="p-1 text-slate-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg transition"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditClient(client as unknown as ClientRecord)}
                          title="Edit client account"
                          className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteClient(client as unknown as ClientRecord)}
                            title="Delete client account"
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!client.user ? (
                          canManagePortal ? (
                            <button
                              type="button"
                              onClick={() => openPortalCreateModal(client)}
                              className="p-1 px-1.5 text-brand-600 hover:bg-brand-50 rounded-md text-[10px] font-bold border border-brand-200 flex items-center gap-0.5"
                              title="Provision Client Portal login account"
                            >
                              <Key className="w-3 h-3" />
                              <span>Portal</span>
                            </button>
                          ) : (
                            <span className="text-[9px] font-semibold text-slate-400 px-1.5 py-0.5">
                              No Portal
                            </span>
                          )
                        ) : canManagePortal ? (
                          <button
                            type="button"
                            onClick={() => openPortalManageModal(client)}
                            title="Manage Client Portal credentials & access"
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md border transition flex items-center gap-1 ${
                              client.user.isActive && client.status !== 'INACTIVE'
                                ? 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                                : 'text-rose-700 bg-rose-50 border-rose-200 hover:bg-rose-100'
                            }`}
                          >
                            <Key className="w-2.5 h-2.5" />
                            <span>{client.user.isActive && client.status !== 'INACTIVE' ? 'Portal Active' : 'Portal Disabled'}</span>
                          </button>
                        ) : (
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md border ${
                              client.user.isActive && client.status !== 'INACTIVE'
                                ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                                : 'text-rose-700 bg-rose-50 border-rose-200'
                            }`}
                          >
                            {client.user.isActive && client.status !== 'INACTIVE' ? 'Active' : 'Disabled'}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            Page <strong>{page}</strong> of <strong>{totalPages || 1}</strong>
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page <= 1}
              className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setPage(Math.min(totalPages, page + 1))}
              disabled={page >= totalPages}
              className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Provision / Manage Portal Account Modal */}
      {portalModalClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {portalModalMode === 'create'
                    ? 'Provision Client Portal Account'
                    : 'Manage Client Portal Access'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {portalModalMode === 'create'
                    ? 'Create secure login credentials for '
                    : 'Control portal access or reset password for '}
                  <strong>{portalModalClient.companyName}</strong> ({portalModalClient.clientId}).
                </p>
              </div>
              {portalModalMode === 'manage' && portalModalClient.user && (
                <span
                  className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    portalModalClient.user.isActive && portalModalClient.status !== 'INACTIVE'
                      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                      : 'text-rose-700 bg-rose-50 border-rose-200'
                  }`}
                >
                  {portalModalClient.user.isActive && portalModalClient.status !== 'INACTIVE'
                    ? 'Active'
                    : 'Disabled'}
                </span>
              )}
            </div>

            {portalError && (
              <div className="mb-3 p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{portalError}</span>
              </div>
            )}

            <form
              onSubmit={
                portalModalMode === 'create' ? handleProvisionPortal : handleResetPortalPassword
              }
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Login Email
                </label>
                <input
                  type="email"
                  required
                  disabled={portalModalMode === 'manage'}
                  value={portalEmail}
                  onChange={(e) => setPortalEmail(e.target.value)}
                  placeholder="client@company.com"
                  className={`w-full p-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-brand-500 ${
                    portalModalMode === 'manage'
                      ? 'bg-slate-100 text-slate-600 cursor-not-allowed'
                      : 'bg-white text-slate-900'
                  }`}
                />
                {portalModalMode === 'create' && (
                  <p className="text-[10px] text-slate-400 mt-1">
                    Automatically normalized to lowercase for consistent sign-in.
                  </p>
                )}
              </div>

              {portalModalMode === 'manage' && portalModalClient.user && (
                <div className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div>
                    <div className="text-xs font-semibold text-slate-800">Portal Login Access</div>
                    <div className="text-[10px] text-slate-500">
                      {portalModalClient.user.isActive
                        ? 'Client can sign in to the portal.'
                        : 'Portal login is currently suspended.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={portalSubmitting}
                    onClick={handleTogglePortalStatus}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border transition ${
                      portalModalClient.user.isActive
                        ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    {portalModalClient.user.isActive ? 'Deactivate Login' : 'Activate Login'}
                  </button>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    {portalModalMode === 'create' ? 'Initial Password' : 'Reset Portal Password'}
                  </label>
                  <button
                    type="button"
                    onClick={generateStrongPassword}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-brand-600 hover:text-brand-700"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate Strong Password</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPortalPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={portalPassword}
                    onChange={(e) => setPortalPassword(e.target.value)}
                    placeholder="Enter at least 8 characters"
                    className="w-full p-2 pr-9 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-brand-500 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPortalPassword((prev) => !prev)}
                    aria-label={showPortalPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPortalPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={closePortalModal}
                  disabled={portalSubmitting}
                  className="px-3 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={portalSubmitting}
                  className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  {portalSubmitting
                    ? 'Saving...'
                    : portalModalMode === 'create'
                    ? 'Create Account'
                    : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Client Modal */}
      <CreateClientModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={(msg) => {
          setToast({ message: msg, type: 'success' });
          fetchClients();
        }}
      />
      {/* View Client Profile Modal */}
      {viewClient && (
        <ViewClientModal
          client={viewClient}
          onClose={() => setViewClient(null)}
          onEdit={(target) => {
            setViewClient(null);
            setEditClient(target);
          }}
        />
      )}

      {/* Edit Client Modal */}
      {editClient && (
        <EditClientModal
          client={editClient}
          onClose={() => setEditClient(null)}
          onSuccess={(msg) => {
            setEditClient(null);
            setToast({ message: msg, type: 'success' });
            fetchClients();
          }}
          onError={(msg) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {/* Delete Client Dialog */}
      {deleteClient && (
        <DeleteClientDialog
          client={deleteClient}
          onClose={() => setDeleteClient(null)}
          onSuccess={(msg) => {
            setDeleteClient(null);
            setToast({ message: msg, type: 'success' });
            fetchClients();
          }}
          onError={(msg) => setToast({ message: msg, type: 'error' })}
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
