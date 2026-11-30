import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Lead, Industry } from '../types';
import { downloadEntityExport } from '../utils/exportUtils';
import {
  ViewLeadModal,
  EditLeadModal,
  DeleteConfirmDialog,
  Toast,
  DashboardLead
} from '../components/leads/LeadModals';
import {
  Search,
  Filter,
  Plus,
  Download,
  Building2,
  Phone,
  Mail,
  UserCheck,
  CheckCircle2,
  Clock,
  ArrowUpDown,
  X,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Trash2
} from 'lucide-react';

export const LeadsPage: React.FC = () => {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Filters State
  const [search, setSearch] = useState('');
  const [selectedIndustry, setSelectedIndustry] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedPriority, setSelectedPriority] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // Modal State
  const { hasRole } = useAuth();
  const canDelete = hasRole('SUPER_ADMIN', 'ADMIN', 'SALES_MANAGER');
  const [viewLead, setViewLead] = useState<DashboardLead | null>(null);
  const [editLead, setEditLead] = useState<DashboardLead | null>(null);
  const [deleteLead, setDeleteLead] = useState<DashboardLead | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [convertModalLead, setConvertModalLead] = useState<Lead | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    companyName: '',
    contactPerson: '',
    phone: '',
    whatsappNumber: '',
    email: '',
    website: '',
    address: '',
    city: '',
    state: 'Maharashtra',
    industryName: 'Hotel',
    serviceRequirement: 'Hotel Management Software',
    leadSource: 'Website',
    sourceUrl: '',
    budget: '',
    priority: 'HIGH',
    status: 'NEW',
    nextFollowUpDate: '',
    notes: '',
  });

  const [convertForm, setConvertForm] = useState({
    billingAddress: '',
    gstin: '',
    panNumber: '',
  });

  const fetchLeads = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('page', String(page));
      params.append('limit', '15');
      if (search) params.append('search', search);
      if (selectedIndustry) params.append('industry', selectedIndustry);
      if (selectedStatus) params.append('status', selectedStatus);
      if (selectedPriority) params.append('priority', selectedPriority);
      if (selectedCity) params.append('city', selectedCity);

      const res = await api.get(`/leads?${params.toString()}`);
      setLeads(res.data.data);
      setTotalCount(res.data.pagination.total);
      setTotalPages(res.data.pagination.totalPages);
    } catch (err) {
      console.error('Failed to fetch leads:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Fetch master industries list
    api.get('/catalog/industries')
      .then((res) => setIndustries(res.data.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchLeads();
  }, [page, selectedIndustry, selectedStatus, selectedPriority, selectedCity]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchLeads();
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/leads', {
        ...formData,
        budget: formData.budget ? Number(formData.budget) : 0,
      });
      setIsCreateModalOpen(false);
      setFormData({
        companyName: '',
        contactPerson: '',
        phone: '',
        whatsappNumber: '',
        email: '',
        website: '',
        address: '',
        city: '',
        state: 'Maharashtra',
        industryName: 'Hotel',
        serviceRequirement: 'Hotel Management Software',
        leadSource: 'Website',
        sourceUrl: '',
        budget: '',
        priority: 'HIGH',
        status: 'NEW',
        nextFollowUpDate: '',
        notes: '',
      });
      fetchLeads();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to create lead');
    }
  };

  const handleConvertLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertModalLead) return;

    try {
      await api.post(`/leads/${convertModalLead.id}/convert`, convertForm);
      setConvertModalLead(null);
      fetchLeads();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to convert lead');
    }
  };

  const [isExporting, setIsExporting] = useState(false);

  const handleExportLeads = async (format: 'xlsx' | 'csv' = 'xlsx') => {
    setIsExporting(true);
    try {
      await downloadEntityExport('/leads/export', `CodesSeven_Leads_${Date.now()}.${format}`, format);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Lead Management</span>
            <span className="text-xs bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full font-bold border border-brand-200">
              {totalCount} Total
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Capture, qualify, filter by industry, and convert enterprise prospects
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => handleExportLeads('xlsx')}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition disabled:opacity-50"
            title="Download Leads Excel spreadsheet"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>{isExporting ? 'Exporting...' : 'Export Excel'}</span>
          </button>

          <button
            onClick={() => handleExportLeads('csv')}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition disabled:opacity-50"
            title="Download Leads CSV file"
          >
            <span>CSV</span>
          </button>

          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Create Lead</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar & Search */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row items-center gap-3">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by company name, contact, phone, email, lead ID..."
              className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
          </form>

          {/* Industry Quick Filter Dropdown */}
          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-56">
              <select
                value={selectedIndustry}
                onChange={(e) => {
                  setSelectedIndustry(e.target.value);
                  setPage(1);
                }}
                className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 text-slate-700 font-medium"
              >
                <option value="">All Industries (All 43+)</option>
                {industries.map((ind) => (
                  <option key={ind.id} value={ind.name}>
                    {ind.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => setIsFilterOpen(!isFilterOpen)}
              className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition ${
                isFilterOpen || selectedStatus || selectedPriority || selectedCity
                  ? 'bg-brand-50 text-brand-700 border-brand-300'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Filter className="w-4 h-4" />
              <span>Filters</span>
            </button>

            {(selectedIndustry || selectedStatus || selectedPriority || selectedCity || search) && (
              <button
                onClick={() => {
                  setSelectedIndustry('');
                  setSelectedStatus('');
                  setSelectedPriority('');
                  setSelectedCity('');
                  setSearch('');
                  setPage(1);
                }}
                className="p-2 text-slate-400 hover:text-rose-600 text-xs flex items-center gap-1"
                title="Clear all filters"
              >
                <X className="w-4 h-4" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Advanced Filters Drawer */}
        {isFilterOpen && (
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3 animate-fadeIn">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Lead Status</label>
              <select
                value={selectedStatus}
                onChange={(e) => { setSelectedStatus(e.target.value); setPage(1); }}
                className="w-full py-1.5 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-500"
              >
                <option value="">All Statuses</option>
                <option value="NEW">New</option>
                <option value="CONTACTED">Contacted</option>
                <option value="INTERESTED">Interested</option>
                <option value="FOLLOW_UP">Follow Up</option>
                <option value="PROPOSAL_SENT">Proposal Sent</option>
                <option value="NEGOTIATION">Negotiation</option>
                <option value="WON">Won</option>
                <option value="LOST">Lost</option>
                <option value="ON_HOLD">On Hold</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Priority</label>
              <select
                value={selectedPriority}
                onChange={(e) => { setSelectedPriority(e.target.value); setPage(1); }}
                className="w-full py-1.5 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-500"
              >
                <option value="">All Priorities</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">City</label>
              <input
                type="text"
                placeholder="Filter city (e.g. Pune, Mumbai)..."
                value={selectedCity}
                onChange={(e) => { setSelectedCity(e.target.value); setPage(1); }}
                className="w-full py-1.5 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>
        )}
      </div>

      {/* Leads Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs table-fixed">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-extrabold">
              <tr>
                <th className="py-2.5 px-2.5 w-[14%] min-w-[120px]">Lead ID</th>
                <th className="py-2.5 px-2.5 w-[19%] min-w-[145px]">Company & Contact</th>
                <th className="py-2.5 px-2 w-[11%] min-w-[85px]">Industry</th>
                <th className="py-2.5 px-2 w-[18%] min-w-[130px]">Service Required</th>
                <th className="py-2.5 px-2 w-[9%] min-w-[75px]">Budget</th>
                <th className="py-2.5 px-2 w-[8%] min-w-[65px] text-center">Priority</th>
                <th className="py-2.5 px-2 w-[8%] min-w-[70px] text-center">Status</th>
                <th className="py-2.5 px-2 w-[8%] min-w-[70px]">Follow-up</th>
                <th className="py-2.5 px-2.5 w-[15%] min-w-[110px] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <div className="inline-block w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
                    <p className="mt-2 text-xs">Loading leads...</p>
                  </td>
                </tr>
              ) : leads.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    No leads found matching your criteria.
                  </td>
                </tr>
              ) : (
                leads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50/80 transition group">
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setViewLead(lead as unknown as DashboardLead)}
                        className="font-mono font-bold text-xs text-brand-700 hover:text-brand-900 hover:underline inline-flex items-center gap-1 cursor-pointer text-left transition group/id"
                        title={`Click to open full profile of ${lead.leadId}`}
                      >
                        <span className="truncate">{lead.leadId}</span>
                        <ExternalLink className="w-3 h-3 text-brand-500 opacity-60 group-hover/id:opacity-100 group-hover/id:translate-x-0.5 transition-all flex-shrink-0" />
                      </button>
                    </td>

                    <td className="py-2.5 px-2.5">
                      <p className="font-bold text-slate-900 text-xs truncate" title={lead.companyName}>{lead.companyName}</p>
                      <div className="flex items-center gap-1.5 mt-0.5 text-slate-500 text-[10px] truncate">
                        <span className="truncate">{lead.contactPerson}</span>
                        <span>•</span>
                        <span className="font-mono flex-shrink-0">{lead.phone}</span>
                      </div>
                    </td>

                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-700 font-semibold rounded-lg text-[10px] border border-slate-200 truncate inline-block max-w-full" title={lead.industryName || 'Other'}>
                        {lead.industryName || 'Other'}
                      </span>
                    </td>

                    <td className="py-2.5 px-2">
                      <p className="text-slate-700 font-medium text-[11px] truncate" title={lead.serviceRequirement || 'Custom Development'}>
                        {lead.serviceRequirement || 'Custom Development'}
                      </p>
                    </td>

                    <td className="py-2.5 px-2 font-semibold text-slate-800 whitespace-nowrap text-[11px]">
                      {lead.budget ? `₹${Number(lead.budget).toLocaleString('en-IN')}` : 'Flexible'}
                    </td>

                    <td className="py-2.5 px-2 whitespace-nowrap text-center">
                      <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold inline-block ${
                        lead.priority === 'HIGH' || lead.priority === 'URGENT'
                          ? 'bg-rose-100 text-rose-700'
                          : lead.priority === 'MEDIUM'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}>
                        {lead.priority}
                      </span>
                    </td>

                    <td className="py-2.5 px-2 whitespace-nowrap text-center">
                      <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold inline-block ${
                        lead.status === 'WON'
                          ? 'bg-emerald-100 text-emerald-800'
                          : lead.status === 'NEW'
                          ? 'bg-blue-100 text-blue-800'
                          : lead.status === 'LOST'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {lead.status}
                      </span>
                    </td>

                    <td className="py-2.5 px-2 whitespace-nowrap text-slate-500 text-[10px]">
                      {lead.nextFollowUpDate ? (
                        <div className="flex items-center gap-1 text-slate-700 font-medium" title={new Date(lead.nextFollowUpDate).toLocaleDateString()}>
                          <Clock className="w-3 h-3 text-brand-600 flex-shrink-0" />
                          <span>{new Date(lead.nextFollowUpDate).toLocaleDateString()}</span>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setViewLead(lead as unknown as DashboardLead)}
                          title="View lead profile"
                          className="p-1 text-slate-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg transition"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditLead(lead as unknown as DashboardLead)}
                          title="Edit lead"
                          className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteLead(lead as unknown as DashboardLead)}
                            title="Delete lead"
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!lead.isConverted ? (
                          <button
                            type="button"
                            onClick={() => {
                              setConvertModalLead(lead);
                              setConvertForm({
                                billingAddress: lead.address || '',
                                gstin: '',
                                panNumber: '',
                              });
                            }}
                            className="p-1 px-1.5 text-emerald-600 hover:bg-emerald-50 rounded-md text-[10px] font-bold flex items-center gap-0.5 border border-emerald-200 transition"
                            title="Convert into permanent Client"
                          >
                            <UserCheck className="w-3 h-3" />
                            <span>Convert</span>
                          </button>
                        ) : (
                          <span
                            className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-200 whitespace-nowrap flex items-center gap-0.5"
                            title="Converted Client"
                          >
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Client</span>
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

        {/* Pagination Controls */}
        <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing Page <strong>{page}</strong> of <strong>{totalPages || 1}</strong> ({totalCount} leads total)
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page <= 1}
              className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setPage(Math.min(totalPages, page + 1))}
              disabled={page >= totalPages}
              className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Create Lead Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Create New Business Lead</h3>
                <p className="text-xs text-slate-400">ID will be allocated atomically (CS-LD-2026-XXXXXX)</p>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateLead} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Company / Business Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.companyName}
                    onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                    placeholder="e.g. Hotel Grand Residency"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Person Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.contactPerson}
                    onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                    placeholder="e.g. Sunil Jagtap"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number *</label>
                  <input
                    type="text"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+91 98220 12345"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp Number</label>
                  <input
                    type="text"
                    value={formData.whatsappNumber}
                    onChange={(e) => setFormData({ ...formData, whatsappNumber: e.target.value })}
                    placeholder="Defaults to phone"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="contact@company.com"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Industry Sector *</label>
                  <select
                    value={formData.industryName}
                    onChange={(e) => setFormData({ ...formData, industryName: e.target.value })}
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  >
                    {industries.map((ind) => (
                      <option key={ind.id} value={ind.name}>{ind.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Service Requirement</label>
                  <input
                    type="text"
                    value={formData.serviceRequirement}
                    onChange={(e) => setFormData({ ...formData, serviceRequirement: e.target.value })}
                    placeholder="e.g. Hotel Management Software"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
                  <input
                    type="text"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    placeholder="e.g. Pune"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Estimated Budget (₹)</label>
                  <input
                    type="number"
                    value={formData.budget}
                    onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
                    placeholder="e.g. 75000"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Next Follow-up Date</label>
                  <input
                    type="datetime-local"
                    value={formData.nextFollowUpDate}
                    onChange={(e) => setFormData({ ...formData, nextFollowUpDate: e.target.value })}
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Requirement Notes & Discussion</label>
                <textarea
                  rows={3}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Customer requirements, rooms count, features requested..."
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Save Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Convert Lead to Client Modal */}
      {convertModalLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-extrabold text-slate-900 mb-1">Convert Lead to Client Account</h3>
            <p className="text-xs text-slate-500 mb-4">
              Converting <strong>{convertModalLead.companyName}</strong> ({convertModalLead.leadId}) into a permanent Client.
            </p>

            <form onSubmit={handleConvertLead} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Billing / Office Address</label>
                <input
                  type="text"
                  value={convertForm.billingAddress}
                  onChange={(e) => setConvertForm({ ...convertForm, billingAddress: e.target.value })}
                  placeholder="Street address, City, Pincode"
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Client GSTIN (Tax ID)</label>
                <input
                  type="text"
                  value={convertForm.gstin}
                  onChange={(e) => setConvertForm({ ...convertForm, gstin: e.target.value })}
                  placeholder="e.g. 27AAAAA0000A1Z5"
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Client PAN Number</label>
                <input
                  type="text"
                  value={convertForm.panNumber}
                  onChange={(e) => setConvertForm({ ...convertForm, panNumber: e.target.value })}
                  placeholder="e.g. ABCDE1234F"
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={() => setConvertModalLead(null)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Confirm & Convert
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* View Lead Profile Modal */}
      {viewLead && (
        <ViewLeadModal
          lead={viewLead}
          onClose={() => setViewLead(null)}
          onEdit={(target) => {
            setViewLead(null);
            setEditLead(target);
          }}
        />
      )}

      {/* Edit Lead Modal */}
      {editLead && (
        <EditLeadModal
          lead={editLead}
          onClose={() => setEditLead(null)}
          onSuccess={(msg) => {
            setEditLead(null);
            setToast({ message: msg, type: 'success' });
            fetchLeads();
          }}
          onError={(msg) => setToast({ message: msg, type: 'error' })}
        />
      )}

      {/* Delete Lead Modal */}
      {deleteLead && (
        <DeleteConfirmDialog
          lead={deleteLead}
          onClose={() => setDeleteLead(null)}
          onSuccess={(msg) => {
            setDeleteLead(null);
            setToast({ message: msg, type: 'success' });
            fetchLeads();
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
