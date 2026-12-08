import React, { useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import {
  BarChart3,
  TrendingUp,
  Users,
  CheckCircle2,
  IndianRupee,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Database,
  Layers,
  Sparkles,
  Loader2,
  AlertCircle,
  Building,
  Briefcase,
  FileCheck,
  Calendar,
  Filter,
  RotateCcw,
  Tag,
  ArrowRight,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { downloadMasterFile, downloadEntityExport } from '../utils/exportUtils';

export const ReportsPage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [industries, setIndustries] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(false);

  // Filter States
  const [activePreset, setActivePreset] = useState<string>('ALL_TIME');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [selectedModule, setSelectedModule] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedIndustry, setSelectedIndustry] = useState<string>('ALL');

  // Export Progress State
  const [exportingFormat, setExportingFormat] = useState<'excel' | 'csv' | 'pdf' | null>(null);
  const [exportingEntity, setExportingEntity] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Fetch initial dashboard data & available industries
  useEffect(() => {
    Promise.all([
      api.get('/dashboard/admin').then((res) => setData(res.data.data)).catch(() => null),
      api.get('/catalog/industries').then((res) => {
        if (Array.isArray(res.data.data)) {
          setIndustries(res.data.data.map((i: any) => i.name));
        }
      }).catch(() => null),
    ])
      .catch((err) => console.error('Error fetching dashboard/catalog:', err))
      .finally(() => setLoading(false));
  }, []);

  // Fetch dynamic filtered stats whenever filters change
  const fetchFilteredStats = useCallback(() => {
    setStatsLoading(true);
    const params: Record<string, any> = {};
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    if (selectedModule && selectedModule !== 'all') params.module = selectedModule;
    if (selectedStatus && selectedStatus !== 'ALL') params.status = selectedStatus;
    if (selectedIndustry && selectedIndustry !== 'ALL') params.industry = selectedIndustry;

    api.get('/reports/master-export/stats', { params })
      .then((res) => setStats(res.data.data))
      .catch((err) => console.error('Error fetching filtered stats:', err))
      .finally(() => setStatsLoading(false));
  }, [startDate, endDate, selectedModule, selectedStatus, selectedIndustry]);

  useEffect(() => {
    fetchFilteredStats();
  }, [fetchFilteredStats]);

  // Handle Quick Date Presets
  const handlePresetSelect = (preset: string) => {
    setActivePreset(preset);
    const now = new Date();
    let start = '';
    let end = '';

    if (preset === 'TODAY') {
      start = now.toISOString().split('T')[0];
      end = start;
    } else if (preset === 'THIS_WEEK') {
      const weekAgo = new Date(now);
      weekAgo.setDate(now.getDate() - 7);
      start = weekAgo.toISOString().split('T')[0];
      end = now.toISOString().split('T')[0];
    } else if (preset === 'THIS_MONTH') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      start = firstDay.toISOString().split('T')[0];
      end = now.toISOString().split('T')[0];
    } else if (preset === 'LAST_30_DAYS') {
      const monthAgo = new Date(now);
      monthAgo.setDate(now.getDate() - 30);
      start = monthAgo.toISOString().split('T')[0];
      end = now.toISOString().split('T')[0];
    } else if (preset === 'THIS_FY') {
      const currentYear = now.getFullYear();
      const fyStartYear = now.getMonth() >= 3 ? currentYear : currentYear - 1;
      start = `${fyStartYear}-04-01`;
      end = `${fyStartYear + 1}-03-31`;
    } else if (preset === 'ALL_TIME') {
      start = '';
      end = '';
    }

    setStartDate(start);
    setEndDate(end);
  };

  const handleResetFilters = () => {
    setActivePreset('ALL_TIME');
    setStartDate('');
    setEndDate('');
    setSelectedModule('all');
    setSelectedStatus('ALL');
    setSelectedIndustry('ALL');
  };

  const isFilterActive =
    startDate !== '' ||
    endDate !== '' ||
    selectedModule !== 'all' ||
    selectedStatus !== 'ALL' ||
    selectedIndustry !== 'ALL';

  const getCurrentFilterParams = () => {
    const params: Record<string, any> = {};
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    if (selectedModule && selectedModule !== 'all') params.module = selectedModule;
    if (selectedStatus && selectedStatus !== 'ALL') params.status = selectedStatus;
    if (selectedIndustry && selectedIndustry !== 'ALL') params.industry = selectedIndustry;
    return params;
  };

  const handleMasterDownload = async (format: 'excel' | 'csv' | 'pdf') => {
    setExportingFormat(format);
    setSuccessMessage(null);
    setErrorMessage(null);
    try {
      const filters = getCurrentFilterParams();
      await downloadMasterFile(format, filters);

      const filterDesc = isFilterActive ? ' (Filtered Records)' : ' (All Records)';
      const formatLabels = {
        excel: `Master Excel Workbook (.xlsx)${filterDesc}`,
        csv: `Master CSV Dataset (.csv)${filterDesc}`,
        pdf: `Executive Master PDF Report (.pdf)${filterDesc}`,
      };
      setSuccessMessage(`${formatLabels[format]} downloaded successfully!`);
      setTimeout(() => setSuccessMessage(null), 6000);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || `Failed to export Master ${format.toUpperCase()}`);
      setTimeout(() => setErrorMessage(null), 6000);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleEntityCSVDownload = async (entity: 'leads' | 'clients' | 'invoices') => {
    setExportingEntity(entity);
    setSuccessMessage(null);
    setErrorMessage(null);
    try {
      const filters = getCurrentFilterParams();
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      await downloadEntityExport(
        `/reports/master-export/csv?entity=${entity}`,
        `CodesSeven_${entity.charAt(0).toUpperCase() + entity.slice(1)}_${timestamp}.csv`,
        'csv',
        filters
      );
      setSuccessMessage(`${entity.toUpperCase()} CSV dataset downloaded successfully!`);
      setTimeout(() => setSuccessMessage(null), 6000);
    } catch (err: any) {
      setErrorMessage(`Failed to export ${entity} CSV`);
      setTimeout(() => setErrorMessage(null), 6000);
    } finally {
      setExportingEntity(null);
    }
  };

  const m = stats?.metrics || data?.metrics || {};
  const s = stats?.summary || {};
  const totalFilteredCount = s.totalRecords ?? 105;

  return (
    <div className="space-y-6">
      {/* Top Banner / Actions Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Executive Reports & Operations Analytics</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Real-time database aggregated financial metrics, conversion benchmarks & date/filter master data export
          </p>
        </div>

        {/* Master Export Direct Quick Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleMasterDownload('excel')}
            disabled={exportingFormat !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-xl transition disabled:opacity-50"
            title="Download Master Excel Workbook"
          >
            {exportingFormat === 'excel' ? (
              <Loader2 className="w-4 h-4 text-emerald-600 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            )}
            <span>Master Excel ({totalFilteredCount})</span>
          </button>

          <button
            onClick={() => handleMasterDownload('csv')}
            disabled={exportingFormat !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold rounded-xl transition disabled:opacity-50"
            title="Download Consolidated Master CSV"
          >
            {exportingFormat === 'csv' ? (
              <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
            ) : (
              <FileText className="w-4 h-4 text-blue-600" />
            )}
            <span>Master CSV ({totalFilteredCount})</span>
          </button>

          <button
            onClick={() => handleMasterDownload('pdf')}
            disabled={exportingFormat !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition shadow-sm disabled:opacity-50"
            title="Download Executive Master PDF Audit Report"
          >
            {exportingFormat === 'pdf' ? (
              <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />
            ) : (
              <Printer className="w-4 h-4 text-cyan-400" />
            )}
            <span>Master PDF</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {successMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between shadow-sm animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button
            onClick={() => setSuccessMessage(null)}
            className="text-emerald-600 hover:text-emerald-900 font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between shadow-sm animate-fadeIn">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={() => setErrorMessage(null)}
            className="text-rose-600 hover:text-rose-900 font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {/* 🔍 DATE & CUSTOM FILTER CONTROL PANEL */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Date & Advanced Filters</h2>
              <p className="text-[11px] text-slate-500">
                Filter and export CRM data by specific date range, business module, industry or operational status
              </p>
            </div>
          </div>

          {isFilterActive && (
            <button
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        {/* Quick Date Presets Strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-500 mr-1 flex items-center gap-1">
            <Tag className="w-3.5 h-3.5" />
            <span>Period Preset:</span>
          </span>

          {[
            { id: 'ALL_TIME', label: 'All Time' },
            { id: 'TODAY', label: 'Today' },
            { id: 'THIS_WEEK', label: 'This Week' },
            { id: 'THIS_MONTH', label: 'This Month' },
            { id: 'LAST_30_DAYS', label: 'Last 30 Days' },
            { id: 'THIS_FY', label: 'FY 2026-27' },
          ].map((preset) => (
            <button
              key={preset.id}
              onClick={() => handlePresetSelect(preset.id)}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl transition ${
                activePreset === preset.id
                  ? 'bg-brand-600 text-white shadow-2xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Filter Input Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
          {/* From Date */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Start Date (From)</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setActivePreset('CUSTOM');
              }}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none transition"
            />
          </div>

          {/* To Date */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">End Date (To)</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setActivePreset('CUSTOM');
              }}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none transition"
            />
          </div>

          {/* Module Selection */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Module Scope</label>
            <select
              value={selectedModule}
              onChange={(e) => setSelectedModule(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none transition"
            >
              <option value="all">All Modules (Consolidated Master)</option>
              <option value="leads">🎯 Leads Only</option>
              <option value="clients">🏢 Clients Only</option>
              <option value="invoices">💰 Invoices & Billing Only</option>
              <option value="quotations">📜 Quotations Only</option>
              <option value="proposals">💼 Proposals Only</option>
              <option value="projects">🚀 Projects Only</option>
            </select>
          </div>

          {/* Industry Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Industry Vertical</label>
            <select
              value={selectedIndustry}
              onChange={(e) => setSelectedIndustry(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none transition"
            >
              <option value="ALL">All Industries</option>
              {industries.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Status Filter</label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-brand-500 focus:ring-1 focus:ring-brand-500 outline-none transition"
            >
              <option value="ALL">All Statuses</option>
              <option value="WON">WON (Converted Deals)</option>
              <option value="ACTIVE">ACTIVE (Active Accounts)</option>
              <option value="PAID">PAID (Settled Invoices)</option>
              <option value="NEW">NEW (Fresh Leads)</option>
              <option value="INTERESTED">INTERESTED</option>
              <option value="PROPOSAL_SENT">PROPOSAL SENT</option>
              <option value="ISSUED">ISSUED (Pending Invoices)</option>
              <option value="IN_PROGRESS">IN PROGRESS (Projects)</option>
            </select>
          </div>
        </div>

        {/* Live Filter Indicator Bar */}
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            {statsLoading ? (
              <Loader2 className="w-4 h-4 text-brand-600 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            )}
            <span>
              {isFilterActive ? (
                <>
                  Matching Records Found: <strong className="text-brand-600 font-mono text-sm">{totalFilteredCount}</strong> records matching criteria
                  {startDate && endDate && ` (${startDate} to ${endDate})`}
                </>
              ) : (
                <>
                  Total Database Records: <strong className="text-brand-600 font-mono text-sm">{totalFilteredCount}</strong> All Historical Records
                </>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-600">
            <span className="bg-white px-2 py-0.5 rounded-md border border-slate-200">
              🎯 {s.leads ?? m.totalLeads ?? 0} Leads
            </span>
            <span className="bg-white px-2 py-0.5 rounded-md border border-slate-200">
              🏢 {s.clients ?? 0} Clients
            </span>
            <span className="bg-white px-2 py-0.5 rounded-md border border-slate-200">
              💰 {s.invoices ?? 0} Invoices
            </span>
            <span className="bg-white px-2 py-0.5 rounded-md border border-slate-200">
              📜 {s.quotations ?? 0} Quotes
            </span>
            <span className="bg-white px-2 py-0.5 rounded-md border border-slate-200">
              💼 {s.proposals ?? 0} Proposals
            </span>
            <span className="bg-white px-2 py-0.5 rounded-md border border-slate-200">
              🚀 {s.projects ?? 0} Projects
            </span>
          </div>
        </div>
      </div>

      {/* Summary KPI Strip (Dynamically Reflects Filtered Financials) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 font-semibold">Lead Conversion {isFilterActive && '(Filtered)'}</p>
          <p className="text-2xl font-black text-brand-600 mt-1 font-mono">{m.conversionRate || '0%'}</p>
          <p className="text-[10px] text-slate-400 mt-0.5">{m.wonLeads || 0} won out of {m.totalLeads || 0} leads</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 font-semibold">Total Revenue Invoiced {isFilterActive && '(Filtered)'}</p>
          <p className="text-2xl font-black text-slate-900 mt-1 font-mono">₹{Number(m.totalBilled || 0).toLocaleString('en-IN')}</p>
          <p className="text-[10px] text-slate-400 mt-0.5">Under IT Software SAC 998313</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 font-semibold">Collections Received {isFilterActive && '(Filtered)'}</p>
          <p className="text-2xl font-black text-emerald-600 mt-1 font-mono">₹{Number(m.totalRevenue || 0).toLocaleString('en-IN')}</p>
          <p className="text-[10px] text-emerald-700 mt-0.5 font-semibold">Verified Bank Settlements</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 font-semibold">Outstanding Collections {isFilterActive && '(Filtered)'}</p>
          <p className="text-2xl font-black text-rose-600 mt-1 font-mono">₹{Number(m.outstandingPayments || 0).toLocaleString('en-IN')}</p>
          <p className="text-[10px] text-rose-700 mt-0.5 font-semibold">Pending Client Balance</p>
        </div>
      </div>

      {/* 📦 Master CRM Data Export Hub */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Database className="w-5 h-5 text-brand-600" />
              <span>Master CRM Data Export Hub</span>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 bg-brand-100 text-brand-800 rounded-full">
                {isFilterActive ? 'Filtered Export Mode' : 'All Data Included'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isFilterActive
                ? `Exporting ${totalFilteredCount} matching records based on your active date and filter parameters.`
                : 'Download complete, unfiltered relational database records across all modules in CSV, Excel or PDF format.'}
            </p>
          </div>
        </div>

        {/* 3 Master Export Cards */}
        <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Card 1: Master Excel (.xlsx) */}
          <div className="flex flex-col justify-between p-5 rounded-xl border border-emerald-200 bg-emerald-50/30 hover:border-emerald-300 transition group">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full uppercase tracking-wider">
                  Multi-Sheet (.xlsx)
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition">
                Master Excel Workbook
              </h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Comprehensive spreadsheet with <strong>9 dedicated tabs</strong> (Summary, Leads, Clients, Invoices, Quotations, Proposals, Projects, Tasks, Payments) formatted with headers, filter metadata, and financial summaries.
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-emerald-100">
              <button
                onClick={() => handleMasterDownload('excel')}
                disabled={exportingFormat !== null}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50 cursor-pointer"
              >
                {exportingFormat === 'excel' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generating Excel Workbook...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Download Master Excel ({totalFilteredCount})</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Card 2: Master CSV (.csv) */}
          <div className="flex flex-col justify-between p-5 rounded-xl border border-blue-200 bg-blue-50/30 hover:border-blue-300 transition group">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                  <FileText className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold text-blue-700 bg-blue-100/80 px-2 py-0.5 rounded-full uppercase tracking-wider">
                  UTF-8 CSV (.csv)
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 group-hover:text-blue-700 transition">
                Master CSV Universal Dataset
              </h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Consolidated dataset of filtered database records across CRM modules in standardized unified columns. Optimized for BI tools, Python pandas, and instant spreadsheet imports.
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-blue-100 space-y-2">
              <button
                onClick={() => handleMasterDownload('csv')}
                disabled={exportingFormat !== null}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50 cursor-pointer"
              >
                {exportingFormat === 'csv' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Compiling Master CSV...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Download Master CSV ({totalFilteredCount})</span>
                  </>
                )}
              </button>

              {/* Module-level CSV quick downloads */}
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium px-1">
                <span>Filtered Single CSVs:</span>
                <div className="flex items-center gap-2 font-bold text-blue-600">
                  <button
                    onClick={() => handleEntityCSVDownload('leads')}
                    disabled={exportingEntity !== null}
                    className="hover:underline disabled:opacity-50"
                  >
                    {exportingEntity === 'leads' ? 'Exporting...' : `Leads (${s.leads ?? m.totalLeads ?? 0})`}
                  </button>
                  <span>•</span>
                  <button
                    onClick={() => handleEntityCSVDownload('clients')}
                    disabled={exportingEntity !== null}
                    className="hover:underline disabled:opacity-50"
                  >
                    {exportingEntity === 'clients' ? 'Exporting...' : `Clients (${s.clients ?? 0})`}
                  </button>
                  <span>•</span>
                  <button
                    onClick={() => handleEntityCSVDownload('invoices')}
                    disabled={exportingEntity !== null}
                    className="hover:underline disabled:opacity-50"
                  >
                    {exportingEntity === 'invoices' ? 'Exporting...' : `Invoices (${s.invoices ?? 0})`}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Card 3: Master PDF (.pdf) */}
          <div className="flex flex-col justify-between p-5 rounded-xl border border-slate-300 bg-slate-50 hover:border-slate-400 transition group">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-cyan-400 flex items-center justify-center font-bold">
                  <Printer className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold text-slate-700 bg-slate-200/80 px-2 py-0.5 rounded-full uppercase tracking-wider">
                  Print Document (.pdf)
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 group-hover:text-brand-600 transition">
                Executive Audit Report
              </h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Official executive report featuring CodesSeven Technologies branding, active filter scope banner, KPI summary cards, financial billing ledger, corporate clients, project deliveries, and digital verification seal.
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200">
              <button
                onClick={() => handleMasterDownload('pdf')}
                disabled={exportingFormat !== null}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50 cursor-pointer"
              >
                {exportingFormat === 'pdf' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
                    <span>Rendering Executive PDF...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4 text-cyan-400" />
                    <span>Download Master PDF ({totalFilteredCount})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Industry Chart */}
      {data?.industryDistribution && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Industry Distribution Analysis</h3>
          <p className="text-[11px] text-slate-500 mb-4">Lead volume concentration by vertical market segment</p>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.industryDistribution} margin={{ top: 10, right: 10, left: 0, bottom: 25 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="industry" tick={{ fontSize: 10, fill: '#64748b' }} interval={0} angle={-25} textAnchor="end" />
                <YAxis tick={{ fontSize: 10, fill: '#64748b' }} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderRadius: '8px', color: '#fff', fontSize: '11px' }} />
                <Bar dataKey="count" fill="#1575f7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};
