import React, { useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { Industry, ServiceItem } from '../types';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Layers,
} from 'lucide-react';
import { Toast } from '../components/leads/LeadModals';

export const CatalogPage: React.FC = () => {
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [activeTab, setActiveTab] = useState<'INDUSTRIES' | 'SERVICES'>('INDUSTRIES');
  const [loading, setLoading] = useState(true);

  // Filters
  const [industrySearch, setIndustrySearch] = useState('');
  const [industryStatusFilter, setIndustryStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [serviceSearch, setServiceSearch] = useState('');
  const [serviceIndustryFilter, setServiceIndustryFilter] = useState('ALL');
  const [serviceStatusFilter, setServiceStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  // Create / Edit Industry Modal
  const [isIndustryModalOpen, setIsIndustryModalOpen] = useState(false);
  const [editingIndustry, setEditingIndustry] = useState<Industry | null>(null);
  const [industryForm, setIndustryForm] = useState({
    name: '',
    code: '',
    description: '',
    isActive: true,
  });

  // Create / Edit Service Modal
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceItem | null>(null);
  const [serviceForm, setServiceForm] = useState({
    name: '',
    industryId: '',
    category: '',
    description: '',
    basePrice: '',
    gstPercent: '18',
    deliveryTime: '',
    isActive: true,
  });

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'INDUSTRY' | 'SERVICE';
    id: string;
    name: string;
    leadsCount: number;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const indParams = new URLSearchParams();
      if (industrySearch.trim()) indParams.append('search', industrySearch.trim());
      if (industryStatusFilter !== 'ALL') indParams.append('status', industryStatusFilter);

      const srvParams = new URLSearchParams();
      if (serviceSearch.trim()) srvParams.append('search', serviceSearch.trim());
      if (serviceIndustryFilter !== 'ALL') srvParams.append('industryId', serviceIndustryFilter);
      if (serviceStatusFilter !== 'ALL') srvParams.append('status', serviceStatusFilter);

      const [indRes, srvRes] = await Promise.all([
        api.get(`/catalog/industries?${indParams.toString()}`),
        api.get(`/catalog/services?${srvParams.toString()}`),
      ]);
      setIndustries(indRes.data.data || []);
      setServices(srvRes.data.data || []);
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.message || 'Failed to load catalog configuration',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [industrySearch, industryStatusFilter, serviceSearch, serviceIndustryFilter, serviceStatusFilter]);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  // All industries for service dropdown (even when industry tab filter is active)
  const [allIndustriesForDropdown, setAllIndustriesForDropdown] = useState<Industry[]>([]);
  useEffect(() => {
    api
      .get('/catalog/industries')
      .then((res) => setAllIndustriesForDropdown(res.data.data || []))
      .catch(() => {});
  }, [industries.length]);

  const openIndustryModal = (ind?: Industry) => {
    if (ind) {
      setEditingIndustry(ind);
      setIndustryForm({
        name: ind.name,
        code: ind.code || '',
        description: ind.description || '',
        isActive: ind.isActive !== false,
      });
    } else {
      setEditingIndustry(null);
      setIndustryForm({ name: '', code: '', description: '', isActive: true });
    }
    setIsIndustryModalOpen(true);
  };

  const handleSaveIndustry = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingIndustry) {
        const res = await api.put(`/catalog/industries/${editingIndustry.id}`, industryForm);
        setToast({ message: res.data.message || 'Industry updated', type: 'success' });
      } else {
        const res = await api.post('/catalog/industries', industryForm);
        setToast({ message: res.data.message || 'Industry created', type: 'success' });
      }
      setIsIndustryModalOpen(false);
      fetchCatalog();
    } catch (err: any) {
      setToast({ message: err?.response?.data?.message || 'Failed to save industry', type: 'error' });
    }
  };

  const handleToggleIndustryStatus = async (ind: Industry) => {
    try {
      const res = await api.patch(`/catalog/industries/${ind.id}/status`, {
        isActive: ind.isActive === false,
      });
      setToast({ message: res.data.message || 'Industry status updated', type: 'success' });
      fetchCatalog();
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.message || 'Failed to toggle industry status',
        type: 'error',
      });
    }
  };

  const openServiceModal = (srv?: ServiceItem) => {
    if (srv) {
      setEditingService(srv);
      setServiceForm({
        name: srv.name,
        industryId: srv.industryId || '',
        category: srv.category || '',
        description: srv.description || '',
        basePrice: String(srv.basePrice ?? 0),
        gstPercent: String(srv.gstPercent ?? 18),
        deliveryTime: srv.deliveryTime || '',
        isActive: srv.isActive !== false,
      });
    } else {
      setEditingService(null);
      const defaultInd = allIndustriesForDropdown[0];
      setServiceForm({
        name: '',
        industryId: defaultInd?.id || '',
        category: defaultInd?.name || 'Software & Cloud',
        description: '',
        basePrice: '',
        gstPercent: '18',
        deliveryTime: '2-4 Weeks',
        isActive: true,
      });
    }
    setIsServiceModalOpen(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: serviceForm.name.trim(),
        industryId: serviceForm.industryId || null,
        category: serviceForm.category.trim() || undefined,
        description: serviceForm.description.trim() || null,
        basePrice: Number(serviceForm.basePrice) || 0,
        gstPercent: Number(serviceForm.gstPercent) || 0,
        deliveryTime: serviceForm.deliveryTime.trim() || null,
        isActive: serviceForm.isActive,
      };

      if (editingService) {
        const res = await api.put(`/catalog/services/${editingService.id}`, payload);
        setToast({ message: res.data.message || 'Service updated', type: 'success' });
      } else {
        const res = await api.post('/catalog/services', payload);
        setToast({ message: res.data.message || 'Service created', type: 'success' });
      }
      setIsServiceModalOpen(false);
      fetchCatalog();
    } catch (err: any) {
      setToast({ message: err?.response?.data?.message || 'Failed to save service', type: 'error' });
    }
  };

  const handleToggleServiceStatus = async (srv: ServiceItem) => {
    try {
      const res = await api.patch(`/catalog/services/${srv.id}/status`, {
        isActive: srv.isActive === false,
      });
      setToast({ message: res.data.message || 'Service status updated', type: 'success' });
      fetchCatalog();
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.message || 'Failed to toggle service status',
        type: 'error',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const endpoint =
        deleteTarget.kind === 'INDUSTRY'
          ? `/catalog/industries/${deleteTarget.id}`
          : `/catalog/services/${deleteTarget.id}`;
      const res = await api.delete(endpoint);
      setToast({ message: res.data.message || 'Deleted successfully', type: 'success' });
      setDeleteTarget(null);
      fetchCatalog();
    } catch (err: any) {
      setToast({
        message: err?.response?.data?.message || 'Cannot delete item due to linked CRM records',
        type: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Industries & Service Catalog Configuration</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Dynamic dropdown management for business industries, service offerings and baseline rates
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'INDUSTRIES' ? (
            <button
              onClick={() => openIndustryModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              <span>Add Industry</span>
            </button>
          ) : (
            <button
              onClick={() => openServiceModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              <span>Add Service</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-6 text-xs font-bold text-slate-500">
        <button
          onClick={() => setActiveTab('INDUSTRIES')}
          className={`pb-3 border-b-2 transition ${
            activeTab === 'INDUSTRIES' ? 'border-brand-600 text-brand-600' : 'border-transparent hover:text-slate-800'
          }`}
        >
          Industries Master ({industries.length})
        </button>
        <button
          onClick={() => setActiveTab('SERVICES')}
          className={`pb-3 border-b-2 transition ${
            activeTab === 'SERVICES' ? 'border-brand-600 text-brand-600' : 'border-transparent hover:text-slate-800'
          }`}
        >
          Service Catalog & Pricing ({services.length})
        </button>
      </div>

      {activeTab === 'INDUSTRIES' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          {/* Search & Status Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <input
                  type="text"
                  value={industrySearch}
                  onChange={(e) => setIndustrySearch(e.target.value)}
                  placeholder="Search industry name or code..."
                  className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
              <select
                value={industryStatusFilter}
                onChange={(e) => setIndustryStatusFilter(e.target.value as any)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 font-semibold"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active Only</option>
                <option value="INACTIVE">Inactive Only</option>
              </select>
            </div>
            <p className="text-xs text-slate-400">
              {industries.length} categories configured across leads & services
            </p>
          </div>

          {loading ? (
            <p className="text-xs text-slate-400 py-8 text-center">Loading industries...</p>
          ) : industries.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No matching industries found.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {industries.map((ind) => {
                const isActive = ind.isActive !== false;
                const leadsCount = ind._count?.leads ?? 0;
                return (
                  <div
                    key={ind.id}
                    className={`p-3.5 rounded-xl border transition flex items-start justify-between gap-3 ${
                      isActive
                        ? 'bg-slate-50 hover:bg-brand-50/40 border-slate-200/80'
                        : 'bg-slate-100/60 border-slate-200 opacity-75'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900">{ind.name}</span>
                        {ind.code && (
                          <span className="text-[10px] font-mono text-slate-400">{ind.code}</span>
                        )}
                      </div>
                      {ind.description && (
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{ind.description}</p>
                      )}
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-[10px] font-semibold text-slate-600 bg-white px-2 py-0.5 rounded-full border border-slate-200">
                          {leadsCount} lead{leadsCount === 1 ? '' : 's'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleIndustryStatus(ind)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border transition ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-200 text-slate-600 border-slate-300 hover:bg-slate-300'
                          }`}
                          title="Click to toggle Active/Inactive"
                        >
                          {isActive ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                          <span>{isActive ? 'Active' : 'Inactive'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openIndustryModal(ind)}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-brand-700 hover:bg-brand-50 transition"
                        title="Edit Industry"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            kind: 'INDUSTRY',
                            id: ind.id,
                            name: ind.name,
                            leadsCount,
                          })
                        }
                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition"
                        title="Delete Industry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Services Filter Bar */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <input
                  type="text"
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  placeholder="Search service name, category, or description..."
                  className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              </div>

              <select
                value={serviceIndustryFilter}
                onChange={(e) => setServiceIndustryFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 font-semibold"
              >
                <option value="ALL">All Industries</option>
                {allIndustriesForDropdown.map((ind) => (
                  <option key={ind.id} value={ind.id}>
                    {ind.name}
                  </option>
                ))}
              </select>

              <select
                value={serviceStatusFilter}
                onChange={(e) => setServiceStatusFilter(e.target.value as any)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white text-slate-700 font-semibold"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active Only</option>
                <option value="INACTIVE">Inactive Only</option>
              </select>
            </div>
          </div>

          {/* Services Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-extrabold">
                  <tr>
                    <th className="py-3 px-4">Service Offering</th>
                    <th className="py-3 px-4">Industry Category</th>
                    <th className="py-3 px-4">Base Price (INR)</th>
                    <th className="py-3 px-4">GST %</th>
                    <th className="py-3 px-4">Est. Delivery Time</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Loading services...
                      </td>
                    </tr>
                  ) : services.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        No services matching criteria.
                      </td>
                    </tr>
                  ) : (
                    services.map((srv) => {
                      const isActive = srv.isActive !== false;
                      return (
                        <tr key={srv.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-slate-900">{srv.name}</p>
                            {srv.description && (
                              <p className="text-[11px] text-slate-500 line-clamp-1 max-w-md">
                                {srv.description}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                              {srv.industry?.name || srv.category}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                            ₹{Number(srv.basePrice).toLocaleString('en-IN')}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                            {srv.gstPercent ?? 18}%
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                            {srv.deliveryTime ? (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3 text-slate-400" /> {srv.deliveryTime}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleToggleServiceStatus(srv)}
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition ${
                                isActive
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                              }`}
                            >
                              {isActive ? 'Active' : 'Inactive'}
                            </button>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openServiceModal(srv)}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-brand-700 hover:bg-brand-50 transition"
                                title="Edit Service"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    kind: 'SERVICE',
                                    id: srv.id,
                                    name: srv.name,
                                    leadsCount: srv._count?.leads ?? 0,
                                  })
                                }
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition"
                                title="Delete Service"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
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
        </div>
      )}

      {/* Create / Edit Industry Modal */}
      {isIndustryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {editingIndustry ? 'Edit Industry' : 'Add New Industry'}
                </h3>
                <p className="text-xs text-slate-500">Syncs automatically across Lead Management & Catalog</p>
              </div>
              <button type="button" onClick={() => setIsIndustryModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSaveIndustry} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Industry Name *</label>
                <input
                  type="text"
                  required
                  value={industryForm.name}
                  onChange={(e) => setIndustryForm({ ...industryForm, name: e.target.value })}
                  placeholder="e.g. Solar & Renewable Energy"
                  className="w-full p-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Short Code</label>
                <input
                  type="text"
                  value={industryForm.code}
                  onChange={(e) => setIndustryForm({ ...industryForm, code: e.target.value.toUpperCase() })}
                  placeholder="e.g. SOLAR"
                  className="w-full p-2 text-xs border border-slate-200 rounded-xl font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={industryForm.description}
                  onChange={(e) => setIndustryForm({ ...industryForm, description: e.target.value })}
                  placeholder="Optional industry scope description"
                  className="w-full p-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={industryForm.isActive}
                  onChange={(e) => setIndustryForm({ ...industryForm, isActive: e.target.checked })}
                />
                <span>Active (Visible in Lead & Service dropdowns)</span>
              </label>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={() => setIsIndustryModalOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm"
                >
                  {editingIndustry ? 'Update Industry' : 'Save Industry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Service Modal */}
      {isServiceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {editingService ? 'Edit Service Offering' : 'Add Service Offering'}
                </h3>
                <p className="text-xs text-slate-500">
                  Powers baseline rates, GST %, and line items in Quotation Generator
                </p>
              </div>
              <button type="button" onClick={() => setIsServiceModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Service Name *</label>
                <input
                  type="text"
                  required
                  value={serviceForm.name}
                  onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })}
                  placeholder="e.g. AI Workflow Automation"
                  className="w-full p-2 text-xs border border-slate-200 rounded-xl focus:border-brand-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Industry Category *
                  </label>
                  <select
                    value={serviceForm.industryId}
                    onChange={(e) => {
                      const ind = allIndustriesForDropdown.find((i) => i.id === e.target.value);
                      setServiceForm({
                        ...serviceForm,
                        industryId: e.target.value,
                        category: ind ? ind.name : serviceForm.category,
                      });
                    }}
                    className="w-full p-2 text-xs border border-slate-200 rounded-xl bg-white font-semibold"
                  >
                    <option value="">General / Custom Category</option>
                    {allIndustriesForDropdown.map((ind) => (
                      <option key={ind.id} value={ind.id}>
                        {ind.name} {ind.isActive === false ? '(Inactive)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Estimated Delivery Time
                  </label>
                  <input
                    type="text"
                    value={serviceForm.deliveryTime}
                    onChange={(e) => setServiceForm({ ...serviceForm, deliveryTime: e.target.value })}
                    placeholder="e.g. 2-4 Weeks"
                    className="w-full p-2 text-xs border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Base Price (₹ INR) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={serviceForm.basePrice}
                    onChange={(e) => setServiceForm({ ...serviceForm, basePrice: e.target.value })}
                    placeholder="45000"
                    className="w-full p-2 text-xs border border-slate-200 rounded-xl font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">GST Percentage (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    required
                    value={serviceForm.gstPercent}
                    onChange={(e) => setServiceForm({ ...serviceForm, gstPercent: e.target.value })}
                    className="w-full p-2 text-xs border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Service Description</label>
                <textarea
                  rows={2}
                  value={serviceForm.description}
                  onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })}
                  placeholder="Scope, key deliverables, and technology inclusions..."
                  className="w-full p-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={serviceForm.isActive}
                  onChange={(e) => setServiceForm({ ...serviceForm, isActive: e.target.checked })}
                />
                <span>Active (Available in Leads & Quotation Generator)</span>
              </label>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={() => setIsServiceModalOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm"
                >
                  {editingService ? 'Update Service' : 'Save Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Confirm {deleteTarget.kind === 'INDUSTRY' ? 'Industry' : 'Service'} Deletion
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Are you sure you want to delete{' '}
                  <span className="font-bold text-slate-900">{deleteTarget.name}</span>?
                </p>
                {deleteTarget.leadsCount > 0 && (
                  <p className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 mt-2">
                    Note: This item currently references {deleteTarget.leadsCount} lead(s). Deletion is
                    blocked by backend protection; deactivate it instead to preserve historical data.
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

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
