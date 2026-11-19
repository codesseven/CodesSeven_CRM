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
  ArrowRight,
  ShieldCheck,
  Eye,
  Activity,
  UserCheck,
  Radio,
  Search
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { Link } from 'react-router-dom';

export const DashboardPage: React.FC = () => {
  const { user, isEmployee } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'SURVEILLANCE' | 'STAFF'>('OVERVIEW');
  const [surveillanceSearch, setSurveillanceSearch] = useState('');

  const fetchDashboard = () => {
    setLoading(true);
    const endpoint = isEmployee ? '/dashboard/employee' : '/dashboard/admin';
    api.get(endpoint)
      .then((res) => setData(res.data.data))
      .catch((err) => console.error('Failed to load dashboard:', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDashboard();
  }, [isEmployee]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">Syncing CodesSeven Command Center...</p>
        </div>
      </div>
    );
  }

  const m = data?.metrics || {};
  const teamLogs = data?.recentTeamActivity || [];
  const staffList = data?.employeePerformance || [];

  const filteredLogs = surveillanceSearch
    ? teamLogs.filter((l: any) =>
        l.action?.toLowerCase().includes(surveillanceSearch.toLowerCase()) ||
        l.entity?.toLowerCase().includes(surveillanceSearch.toLowerCase()) ||
        l.user?.name?.toLowerCase().includes(surveillanceSearch.toLowerCase()) ||
        l.ipAddress?.includes(surveillanceSearch)
      )
    : teamLogs;

  return (
    <div className="space-y-6">
      {/* Top Banner & Control Strip */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-[#0a1224] p-6 rounded-2xl border border-slate-800 shadow-xl text-white relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-gradient-to-l from-brand-600/10 to-transparent pointer-events-none"></div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-1.5">
              <span className="flex h-2.5 w-2.5 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <span className="text-[11px] font-bold text-accent-cyan uppercase tracking-wider font-mono">
                CodesSeven Systems Online
              </span>
              <span className="text-slate-500 text-xs">•</span>
              <span className="text-[11px] text-slate-300 font-mono">
                {new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' })}
              </span>
            </div>
            <h1 className="text-2xl font-black tracking-tight text-white flex items-center gap-2">
              <span>{isEmployee ? `Workspace: ${user?.name}` : 'Enterprise Command Center'}</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-brand-500/20 text-brand-300 border border-brand-500/30 font-bold uppercase tracking-wide">
                {user?.role.replace('_', ' ')}
              </span>
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              "We Engineer Scalable Software, Cloud & AI Systems." • Operational Pipeline & Team Governance
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/leads"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-brand-600 to-accent-blue hover:opacity-90 text-white text-xs font-bold rounded-xl shadow-lg shadow-brand-500/20 transition"
            >
              <Users className="w-4 h-4" />
              <span>Pipeline Leads</span>
            </Link>
            {!isEmployee && (
              <Link
                to="/audit-logs"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold rounded-xl transition"
              >
                <Eye className="w-4 h-4 text-accent-cyan" />
                <span>Audit Logs</span>
              </Link>
            )}
          </div>
        </div>

        {/* Admin Navigation Tabs */}
        {!isEmployee && (
          <div className="flex items-center gap-4 mt-6 pt-4 border-t border-slate-800 text-xs font-bold">
            <button
              onClick={() => setActiveTab('OVERVIEW')}
              className={`pb-2 transition flex items-center gap-2 ${
                activeTab === 'OVERVIEW'
                  ? 'text-accent-cyan border-b-2 border-accent-cyan'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>Command Center Overview</span>
            </button>
            <button
              onClick={() => setActiveTab('SURVEILLANCE')}
              className={`pb-2 transition flex items-center gap-2 ${
                activeTab === 'SURVEILLANCE'
                  ? 'text-accent-cyan border-b-2 border-accent-cyan'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Eye className="w-4 h-4 text-emerald-400" />
              <span>Live Team Surveillance ({teamLogs.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('STAFF')}
              className={`pb-2 transition flex items-center gap-2 ${
                activeTab === 'STAFF'
                  ? 'text-accent-cyan border-b-2 border-accent-cyan'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserCheck className="w-4 h-4 text-amber-400" />
              <span>Staff Productivity Matrix ({staffList.length})</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: EXECUTIVE OVERVIEW */}
      {(isEmployee || activeTab === 'OVERVIEW') && (
        <div className="space-y-6">
          {/* KPI Cards Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {isEmployee ? (
              <>
                <StatCard title="My Active Prospects" value={m.myLeadsCount ?? 0} icon={Users} color="blue" />
                <StatCard title="Deals Won" value={m.myWonLeadsCount ?? 0} icon={CheckCircle} color="emerald" />
                <StatCard title="Due Follow-ups" value={m.pendingFollowupsCount ?? 0} icon={Clock} color="amber" />
                <StatCard title="Overdue Follow-ups" value={m.overdueFollowupsCount ?? 0} icon={AlertTriangle} color="rose" />
                <StatCard title="Proposals Prepared" value={m.myProposalsCount ?? 0} icon={FileText} color="purple" />
                <StatCard title="Commercial Quotes" value={m.myQuotationsCount ?? 0} icon={FileSpreadsheet} color="indigo" />
                <StatCard title="Win Conversion Rate" value={m.conversionRate ?? '0%'} icon={Percent} color="cyan" />
                <StatCard title="Tasks Assigned" value={m.todayTasksCount ?? 0} icon={Calendar} color="slate" />
              </>
            ) : (
              <>
                <StatCard title="Total Pipeline Leads" value={m.totalLeads ?? 0} icon={Users} color="blue" />
                <StatCard title="Clients Converted" value={m.wonLeads ?? 0} icon={CheckCircle} color="emerald" />
                <StatCard title="Win Conversion Rate" value={m.conversionRate ?? '0%'} icon={Percent} color="cyan" />
                <StatCard title="Live Software Projects" value={m.activeProjects ?? 0} icon={Briefcase} color="purple" />
                <StatCard
                  title="Revenue Collected"
                  value={`₹${Number(m.totalRevenue ?? 0).toLocaleString('en-IN')}`}
                  icon={IndianRupee}
                  color="emerald"
                />
                <StatCard
                  title="Outstanding Due"
                  value={`₹${Number(m.outstandingPayments ?? 0).toLocaleString('en-IN')}`}
                  icon={TrendingUp}
                  color="rose"
                />
                <StatCard title="Total Proposals" value={m.proposalsCount ?? 0} icon={FileText} color="indigo" />
                <StatCard title="Overdue Reminders" value={m.overdueFollowUps ?? 0} icon={AlertTriangle} color="rose" />
              </>
            )}
          </div>

          {/* Charts & Lead Breakdown */}
          {!isEmployee && data?.industryDistribution && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Industry Bar Chart */}
              <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 tracking-tight">Enterprise Pipeline by Sector</h3>
                    <p className="text-[11px] text-slate-500">Distribution across 43 industry domains (Hotels, Hospitals, IT, etc.)</p>
                  </div>
                  <span className="text-[10px] bg-brand-50 text-brand-700 font-bold px-2.5 py-1 rounded-full border border-brand-200">
                    Live Telemetry
                  </span>
                </div>

                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.industryDistribution} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="industry" tick={{ fontSize: 10, fill: '#64748b' }} interval={0} angle={-25} textAnchor="end" />
                      <YAxis tick={{ fontSize: 10, fill: '#64748b' }} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#070b14', borderRadius: '12px', border: '1px solid #1e293b', color: '#fff', fontSize: '11px' }}
                        itemStyle={{ color: '#00d2ff' }}
                      />
                      <Bar dataKey="count" fill="#1575f7" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Quick Team Snapshot */}
              <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-black text-slate-900 tracking-tight">Team Overview</h3>
                  <button onClick={() => setActiveTab('STAFF')} className="text-[11px] font-bold text-brand-600 hover:underline">
                    View All
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mb-4">Active staff members and pipeline allocation</p>

                <div className="space-y-2.5">
                  {staffList.slice(0, 5).map((emp: any) => (
                    <div key={emp.id} className="p-3 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200/60 flex items-center justify-between transition">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-brand-500/10 text-brand-700 flex items-center justify-center font-bold text-xs border border-brand-200">
                          {emp.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2)}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-900">{emp.name}</p>
                          <p className="text-[10px] text-slate-500">{emp.designation}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-black text-brand-600">{emp.totalLeads}</span>
                        <span className="text-[9px] text-slate-400 block font-semibold">Leads</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Recent Leads Pipeline */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-black text-slate-900 tracking-tight">Recently Sourced Opportunities</h3>
                <p className="text-[11px] text-slate-500">Latest business inquiries recorded across Maharashtra & India</p>
              </div>
              <Link to="/leads" className="text-xs font-bold text-brand-600 hover:text-brand-700 flex items-center gap-1">
                <span>Open Full Leads Table</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase text-[10px]">
                    <th className="pb-3">Lead ID</th>
                    <th className="pb-3">Company / Client</th>
                    <th className="pb-3">Industry Vertical</th>
                    <th className="pb-3">Contact Person & Phone</th>
                    <th className="pb-3">Estimated Budget</th>
                    <th className="pb-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data?.recentLeads?.map((lead: any) => (
                    <tr key={lead.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 font-mono font-bold text-brand-700">{lead.leadId}</td>
                      <td className="py-3 font-bold text-slate-900">{lead.companyName}</td>
                      <td className="py-3">
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-700 font-semibold rounded-full text-[10px]">
                          {lead.industryName || 'Other'}
                        </span>
                      </td>
                      <td className="py-3">
                        <p className="font-semibold text-slate-800">{lead.contactPerson}</p>
                        <p className="text-[10px] text-slate-500 font-mono">{lead.phone}</p>
                      </td>
                      <td className="py-3 font-bold text-slate-900">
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
      )}

      {/* TAB 2: LIVE TEAM SURVEILLANCE ("admin all team vr laksh theu shakto koni ky kel te") */}
      {!isEmployee && activeTab === 'SURVEILLANCE' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <h3 className="text-base font-black text-slate-900 tracking-tight">Real-Time Team Surveillance & Audit Stream</h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Live chronological feed of employee logins, lead conversions, quotations generated, and database modifications
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={surveillanceSearch}
                onChange={(e) => setSurveillanceSearch(e.target.value)}
                placeholder="Filter by employee or action..."
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-extrabold">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Operator / Staff</th>
                  <th className="py-3 px-4">Action Performed</th>
                  <th className="py-3 px-4">Module / Entity</th>
                  <th className="py-3 px-4">IP Address</th>
                  <th className="py-3 px-4">Event Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 font-sans">
                      No team activities matching criteria.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log: any) => (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })} • {new Date(log.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 font-sans font-bold text-slate-900 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-brand-500"></span>
                          <span>{log.user ? `${log.user.name}` : 'System'}</span>
                          {log.user && (
                            <span className="text-[10px] font-normal text-slate-400">({log.user.role})</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          log.action?.includes('CREATE') || log.action?.includes('CONVERT') ? 'bg-emerald-100 text-emerald-800' :
                          log.action?.includes('APPROVE') ? 'bg-purple-100 text-purple-800' :
                          log.action?.includes('LOGIN') ? 'bg-blue-100 text-blue-800' :
                          log.action?.includes('DELETE') ? 'bg-rose-100 text-rose-800' :
                          'bg-slate-100 text-slate-700'
                        }`}>
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-800 whitespace-nowrap">
                        {log.entity}
                      </td>
                      <td className="py-3 px-4 text-slate-500 text-[10px]">
                        {log.ipAddress || '127.0.0.1'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 font-sans text-[11px] max-w-sm truncate">
                        {log.newValues ? (
                          <span title={log.newValues}>{log.newValues.slice(0, 80)}...</span>
                        ) : 'Standard transaction logged'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: STAFF PRODUCTIVITY MATRIX */}
      {!isEmployee && activeTab === 'STAFF' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
          <div className="border-b border-slate-100 pb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-black text-slate-900 tracking-tight">Staff Productivity & Active Surveillance Matrix</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time tracking of team members: active workload, tasks, conversions, and last seen action
              </p>
            </div>
            <Link
              to="/employees"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl transition"
            >
              <span>+ Add New Employee</span>
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-extrabold">
                <tr>
                  <th className="py-3 px-4">Employee ID</th>
                  <th className="py-3 px-4">Staff Member</th>
                  <th className="py-3 px-4">Role & Department</th>
                  <th className="py-3 px-4 text-center">Assigned Leads</th>
                  <th className="py-3 px-4 text-center">Active Clients</th>
                  <th className="py-3 px-4 text-center">Follow-ups Logged</th>
                  <th className="py-3 px-4 text-center">Assigned Tasks</th>
                  <th className="py-3 px-4">Last Active Operation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staffList.map((emp: any) => (
                  <tr key={emp.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4 font-mono font-bold text-brand-700">{emp.employeeId}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                        <div>
                          <p className="font-bold text-slate-900">{emp.name}</p>
                          <p className="text-[10px] text-slate-400">{emp.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 bg-brand-50 text-brand-700 rounded-md font-bold text-[10px] border border-brand-200 block w-fit mb-0.5">
                        {emp.role}
                      </span>
                      <span className="text-[10px] text-slate-500">{emp.designation}</span>
                    </td>
                    <td className="py-3 px-4 text-center font-bold text-slate-900">{emp.totalLeads}</td>
                    <td className="py-3 px-4 text-center font-bold text-emerald-600">{emp.totalClients}</td>
                    <td className="py-3 px-4 text-center font-bold text-indigo-600">{emp.totalFollowUps}</td>
                    <td className="py-3 px-4 text-center font-bold text-slate-700">{emp.totalTasks}</td>
                    <td className="py-3 px-4">
                      {emp.lastActivity ? (
                        <div>
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded font-mono text-[10px] font-bold">
                            {emp.lastActivity.action} ({emp.lastActivity.entity})
                          </span>
                          <span className="text-[10px] text-slate-400 block mt-0.5">
                            {new Date(emp.lastActivity.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400 text-[10px]">No recent audit event</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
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
    <div className="bg-white p-4.5 rounded-2xl border border-slate-200/90 shadow-sm flex items-center justify-between hover:shadow-md transition">
      <div>
        <p className="text-[11px] font-semibold text-slate-500 mb-1">{title}</p>
        <p className="text-xl font-black text-slate-900 tracking-tight">{value}</p>
      </div>
      <div className={`p-3 rounded-xl border ${colorMap[color]}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
};
