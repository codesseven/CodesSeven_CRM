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
import {
  Briefcase,
  Search,
  Plus,
  Download,
  Key,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  X,
  Eye,
  Pencil,
  Trash2
} from 'lucide-react';

export const ClientsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const canDelete = hasRole('SUPER_ADMIN', 'ADMIN');
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');

  // Modals State
  const [viewClient, setViewClient] = useState<ClientRecord | null>(null);
  const [editClient, setEditClient] = useState<ClientRecord | null>(null);
  const [deleteClient, setDeleteClient] = useState<ClientRecord | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Portal Account Modal
  const [portalModalClient, setPortalModalClient] = useState<Client | null>(null);
  const [portalPassword, setPortalPassword] = useState('CodesSeven@2026');

  // Create Client Modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    companyName: '',
    contactPerson: '',
    phone: '',
    whatsappNumber: '',
    email: '',
    website: '',
    billingAddress: '',
    city: 'Pune',
    state: 'Maharashtra',
    gstin: '',
  });

  const fetchClients = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/clients?page=${page}&limit=15&search=${search}`);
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
    fetchClients();
  }, [page]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchClients();
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/clients', createForm);
      setIsCreateModalOpen(false);
      fetchClients();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to create client');
    }
  };

  const handleProvisionPortal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalModalClient) return;

    try {
      await api.post(`/clients/${portalModalClient.id}/create-portal-account`, {
        password: portalPassword,
      });
      alert(`Client Portal credentials provisioned for ${portalModalClient.email}! Password: ${portalPassword}`);
      setPortalModalClient(null);
      fetchClients();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to provision portal account');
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
            onClick={() => downloadEntityExport('/clients/export', `CodesSeven_Clients_${Date.now()}.xlsx`, 'xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
            title="Download Clients Excel file"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Export Excel</span>
          </button>

          <button
            onClick={() => downloadEntityExport('/clients/export', `CodesSeven_Clients_${Date.now()}.csv`, 'csv')}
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
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
        <form onSubmit={handleSearch} className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by company, client ID, contact person, phone, email, GSTIN..."
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
        </form>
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
                          <button
                            type="button"
                            onClick={() => setPortalModalClient(client)}
                            className="p-1 px-1.5 text-brand-600 hover:bg-brand-50 rounded-md text-[10px] font-bold border border-brand-200 flex items-center gap-0.5"
                            title="Provision Client Portal login account"
                          >
                            <Key className="w-3 h-3" />
                            <span>Portal</span>
                          </button>
                        ) : (
                          <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-200">
                            Active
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

      {/* Provision Portal Account Modal */}
      {portalModalClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-extrabold text-slate-900 mb-1">Provision Client Portal Account</h3>
            <p className="text-xs text-slate-500 mb-4">
              Create secure client login credentials for <strong>{portalModalClient.companyName}</strong>.
            </p>

            <form onSubmit={handleProvisionPortal} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Login Email</label>
                <input
                  type="email"
                  disabled
                  value={portalModalClient.email}
                  className="w-full p-2 text-xs bg-slate-100 border border-slate-200 rounded-lg text-slate-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Password</label>
                <input
                  type="text"
                  required
                  value={portalPassword}
                  onChange={(e) => setPortalPassword(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={() => setPortalModalClient(null)}
                  className="px-3 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Client Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-extrabold text-slate-900">Add New Client Account</h3>
              <button onClick={() => setIsCreateModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateClient} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name *</label>
                  <input
                    type="text"
                    required
                    value={createForm.companyName}
                    onChange={(e) => setCreateForm({ ...createForm, companyName: e.target.value })}
                    placeholder="e.g. Akshay Palace Banquets"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Person *</label>
                  <input
                    type="text"
                    required
                    value={createForm.contactPerson}
                    onChange={(e) => setCreateForm({ ...createForm, contactPerson: e.target.value })}
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number *</label>
                  <input
                    type="text"
                    required
                    value={createForm.phone}
                    onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN</label>
                  <input
                    type="text"
                    value={createForm.gstin}
                    onChange={(e) => setCreateForm({ ...createForm, gstin: e.target.value })}
                    placeholder="27AAAAA0000A1Z5"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Billing Address</label>
                <input
                  type="text"
                  value={createForm.billingAddress}
                  onChange={(e) => setCreateForm({ ...createForm, billingAddress: e.target.value })}
                  placeholder="Street, City, State"
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-3 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Save Client
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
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
