import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import {
  Users,
  Briefcase,
  CheckCircle,
  Clock,
  AlertTriangle,
  FileText,
  FileSpreadsheet,
  IndianRupee,
  TrendingUp,
  Percent,
  Calendar,
  Building2,
  PhoneCall,
  ArrowRight
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { Link } from 'react-router-dom';

export const DashboardPage: React.FC = () => {
  const { user, isEmployee } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    setLoading(true);
    const endpoint = isEmployee ? '/dashboard/employee' : '/dashboard/admin';
    api.get(endpoint)
      .then((res) => setData(res.data.data))
      .catch((err) => console.error('Failed to load dashboard:', err))
      .finally(() => setLoading(false));
  }, [isEmployee]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs text-slate-500 font-semibold">Loading CodesSeven Workspace...</p>
        </div>
      </div>
    );
  }

  const m = data?.metrics || {};

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
              Welcome back, {user?.name}
            </h1>
            <span className="text-[11px] font-semibold bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full border border-brand-200">
              {user?.role.replace('_', ' ')}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            CodesSeven CRM • Real-time Business Pipeline & Operational Metrics
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/leads"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
          >
            <Users className="w-4 h-4" />
            <span>Manage Leads</span>
          </Link>
          <Link
            to="/proposals"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
          >
            <FileText className="w-4 h-4" />
            <span>New Proposal</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {isEmployee ? (
          <>
            <StatCard title="My Active Leads" value={m.myLeadsCount ?? 0} icon={Users} color="blue" />
            <StatCard title="Won Clients" value={m.myWonLeadsCount ?? 0} icon={CheckCircle} color="emerald" />
            <StatCard title="Due Follow-ups" value={m.pendingFollowupsCount ?? 0} icon={Clock} color="amber" />
            <StatCard title="Overdue Follow-ups" value={m.overdueFollowupsCount ?? 0} icon={AlertTriangle} color="rose" />
            <StatCard title="My Proposals" value={m.myProposalsCount ?? 0} icon={FileText} color="purple" />
            <StatCard title="My Quotations" value={m.myQuotationsCount ?? 0} icon={FileSpreadsheet} color="indigo" />
            <StatCard title="Conversion Rate" value={m.conversionRate ?? '0%'} icon={Percent} color="cyan" />
            <StatCard title="Today's Tasks" value={m.todayTasksCount ?? 0} icon={Calendar} color="slate" />
          </>
        ) : (
          <>
            <StatCard title="Total Leads" value={m.totalLeads ?? 0} icon={Users} color="blue" />
            <StatCard title="Won Clients" value={m.wonLeads ?? 0} icon={CheckCircle} color="emerald" />
            <StatCard title="Conversion Rate" value={m.conversionRate ?? '0%'} icon={Percent} color="cyan" />
            <StatCard title="Active Projects" value={m.activeProjects ?? 0} icon={Briefcase} color="purple" />
            <StatCard
              title="Total Revenue Collected"
              value={`₹${Number(m.totalRevenue ?? 0).toLocaleString('en-IN')}`}
              icon={IndianRupee}
              color="emerald"
            />
            <StatCard
              title="Outstanding Balance"
              value={`₹${Number(m.outstandingPayments ?? 0).toLocaleString('en-IN')}`}
              icon={TrendingUp}
              color="rose"
            />
            <StatCard title="Proposals Generated" value={m.proposalsCount ?? 0} icon={FileText} color="indigo" />
            <StatCard title="Overdue Follow-ups" value={m.overdueFollowUps ?? 0} icon={AlertTriangle} color="rose" />
          </>
        )}
      </div>

      {/* Analytics Chart & Breakdown */}
      {!isEmployee && data?.industryDistribution && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Leads by Industry Sector</h3>
                <p className="text-[11px] text-slate-500">Distribution across business categories (Hotel, School, IT, etc.)</p>
              </div>
              <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-1 rounded-md font-semibold">
                Live Data
              </span>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.industryDistribution} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="industry" tick={{ fontSize: 10, fill: '#64748b' }} interval={0} angle={-25} textAnchor="end" />
                  <YAxis tick={{ fontSize: 10, fill: '#64748b' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderRadius: '8px', color: '#fff', fontSize: '11px' }}
                    itemStyle={{ color: '#00d2ff' }}
                  />
                  <Bar dataKey="count" fill="#1575f7" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Team Performance Table */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-1">Sales Team Performance</h3>
            <p className="text-[11px] text-slate-500 mb-4">Active leads and conversion load by representative</p>

            <div className="space-y-3">
              {data?.employeePerformance?.map((emp: any) => (
                <div key={emp.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-800">{emp.name}</p>
                    <p className="text-[10px] text-slate-500">{emp.employeeId}</p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-extrabold text-brand-600">{emp.totalLeads}</span>
                    <span className="text-[10px] text-slate-400 block">Assigned Leads</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Recent Leads Activity */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Recent Leads & Inquiries</h3>
            <p className="text-[11px] text-slate-500">Newly recorded prospective opportunities in the pipeline</p>
          </div>
          <Link to="/leads" className="text-xs font-bold text-brand-600 hover:text-brand-700 flex items-center gap-1">
            <span>View All Leads</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-semibold">
                <th className="pb-3">Lead ID</th>
                <th className="pb-3">Company / Prospect</th>
                <th className="pb-3">Industry</th>
                <th className="pb-3">Phone</th>
                <th className="pb-3">Budget</th>
                <th className="pb-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data?.recentLeads?.map((lead: any) => (
                <tr key={lead.id} className="hover:bg-slate-50/80 transition">
                  <td className="py-3 font-mono font-bold text-brand-700">{lead.leadId}</td>
                  <td className="py-3">
                    <p className="font-bold text-slate-900">{lead.companyName}</p>
                    <p className="text-[10px] text-slate-400">{lead.contactPerson}</p>
                  </td>
                  <td className="py-3">
                    <span className="px-2 py-0.5 bg-slate-100 text-slate-700 font-medium rounded-full text-[10px]">
                      {lead.industryName || 'Other'}
                    </span>
                  </td>
                  <td className="py-3 text-slate-600 font-mono text-[11px]">{lead.phone}</td>
                  <td className="py-3 font-semibold text-slate-800">
                    {lead.budget ? `₹${Number(lead.budget).toLocaleString('en-IN')}` : 'Flexible'}
                  </td>
                  <td className="py-3">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      lead.status === 'WON' ? 'bg-emerald-100 text-emerald-800' :
                      lead.status === 'NEW' ? 'bg-blue-100 text-blue-800' :
                      lead.status === 'LOST' ? 'bg-rose-100 text-rose-800' :
                      'bg-amber-100 text-amber-800'
                    }`}>
                      {lead.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

interface StatCardProps {
  title: string;
  value: string | number;
  icon: any;
  color: 'blue' | 'emerald' | 'amber' | 'rose' | 'purple' | 'indigo' | 'cyan' | 'slate';
}

const StatCard: React.FC<StatCardProps> = ({ title, value, icon: Icon, color }) => {
  const colorMap = {
    blue: 'text-brand-600 bg-brand-50 border-brand-100',
    emerald: 'text-emerald-600 bg-emerald-50 border-emerald-100',
    amber: 'text-amber-600 bg-amber-50 border-amber-100',
    rose: 'text-rose-600 bg-rose-50 border-rose-100',
    purple: 'text-purple-600 bg-purple-50 border-purple-100',
    indigo: 'text-indigo-600 bg-indigo-50 border-indigo-100',
    cyan: 'text-cyan-600 bg-cyan-50 border-cyan-100',
    slate: 'text-slate-600 bg-slate-50 border-slate-100',
  };

  return (
    <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
      <div>
        <p className="text-[11px] font-semibold text-slate-500 mb-1">{title}</p>
        <p className="text-xl font-extrabold text-slate-900 tracking-tight">{value}</p>
      </div>
      <div className={`p-2.5 rounded-xl border ${colorMap[color]}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
};
