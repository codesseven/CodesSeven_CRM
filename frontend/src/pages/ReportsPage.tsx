import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { BarChart3, TrendingUp, Users, CheckCircle2, IndianRupee, Download } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

export const ReportsPage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/dashboard/admin')
      .then((res) => setData(res.data.data))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const m = data?.metrics || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Executive Reports & Operations Analytics</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">Real-time database aggregated financial metrics and conversion benchmarks</p>
        </div>

        <button
          onClick={() => window.open('/api/leads/export', '_blank')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
        >
          <Download className="w-4 h-4 text-emerald-600" />
          <span>Export Master CSV / Excel</span>
        </button>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 font-semibold">Overall Lead Conversion</p>
          <p className="text-2xl font-black text-brand-600 mt-1 font-mono">{m.conversionRate || '0%'}</p>
          <p className="text-[10px] text-slate-400 mt-0.5">{m.wonLeads || 0} won out of {m.totalLeads || 0} leads</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 font-semibold">Total Revenue Invoiced</p>
          <p className="text-2xl font-black text-slate-900 mt-1 font-mono">₹{Number(m.totalBilled || 0).toLocaleString('en-IN')}</p>
          <p className="text-[10px] text-slate-400 mt-0.5">Under IT Software SAC 998313</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 font-semibold">Collections Received</p>
          <p className="text-2xl font-black text-emerald-600 mt-1 font-mono">₹{Number(m.totalRevenue || 0).toLocaleString('en-IN')}</p>
          <p className="text-[10px] text-emerald-700 mt-0.5 font-semibold">Verified Bank Settlements</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 font-semibold">Outstanding Collections</p>
          <p className="text-2xl font-black text-rose-600 mt-1 font-mono">₹{Number(m.outstandingPayments || 0).toLocaleString('en-IN')}</p>
          <p className="text-[10px] text-rose-700 mt-0.5 font-semibold">Pending Client Balance</p>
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
