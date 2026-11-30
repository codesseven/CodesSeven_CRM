import React, { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  TrendingUp,
  Users,
  ChevronDown,
  ChevronUp,
  PhoneCall,
  MessageSquare,
  Mail,
  UserCheck
} from 'lucide-react';

export interface FollowUpAnalyticsData {
  total: number;
  completed: number;
  pending: number;
  overdue: number;
  todayDue: number;
  rescheduled: number;
  completionPercentage: number;
  typeBreakdown: Record<string, number>;
  priorityBreakdown: Record<string, number>;
  employeePerformance: Array<{
    id: string;
    name: string;
    employeeId: string;
    email: string;
    role: string;
    total: number;
    completed: number;
    pending: number;
    overdue: number;
    completionRate: number;
  }>;
}

interface FollowUpAnalyticsProps {
  analytics: FollowUpAnalyticsData | null;
  loading: boolean;
  onFilterEmployee?: (employeeId: string) => void;
  selectedEmployeeId?: string;
}

export const FollowUpAnalytics: React.FC<FollowUpAnalyticsProps> = ({
  analytics,
  loading,
  onFilterEmployee,
  selectedEmployeeId,
}) => {
  const [showEmployeeDetails, setShowEmployeeDetails] = useState(false);

  if (loading || !analytics) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 animate-pulse">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-24 bg-white rounded-2xl border border-slate-200 p-4"></div>
        ))}
      </div>
    );
  }

  const {
    total,
    completed,
    pending,
    overdue,
    completionPercentage,
    typeBreakdown,
    priorityBreakdown,
    employeePerformance,
  } = analytics;

  return (
    <div className="space-y-3">
      {/* 5 Key Metric KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {/* Total Follow-ups */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-brand-300 transition">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Actions</span>
            <div className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900">{total}</span>
            <span className="text-[10px] text-slate-400 font-semibold">Scheduled</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-500 font-medium">
            <span>High priority:</span>
            <span className="font-bold text-rose-600">{priorityBreakdown.HIGH || 0}</span>
          </div>
        </div>

        {/* Completed Follow-ups */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-emerald-300 transition">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Completed</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-700">{completed}</span>
            <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.2 rounded-full border border-emerald-200">
              {completionPercentage}%
            </span>
          </div>
          <div className="mt-2 text-[10px] text-slate-500 font-medium">
            Outcome recorded & closed
          </div>
        </div>

        {/* Pending Follow-ups */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-blue-300 transition">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Pending</span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-blue-700">{pending}</span>
            <span className="text-[10px] text-slate-400 font-semibold">Active queue</span>
          </div>
          <div className="mt-2 text-[10px] text-blue-600 font-medium">
            Today due: {analytics.todayDue}
          </div>
        </div>

        {/* Overdue Follow-ups */}
        <div className={`p-4 rounded-2xl border shadow-sm relative overflow-hidden transition ${
          overdue > 0 ? 'bg-rose-50/40 border-rose-200 hover:border-rose-300' : 'bg-white border-slate-200'
        }`}>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider">Overdue Alerts</span>
            <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-rose-700">{overdue}</span>
            {overdue > 0 && (
              <span className="text-[10px] font-extrabold text-rose-700 bg-rose-100 px-1.5 py-0.2 rounded-full animate-pulse">
                Action Req.
              </span>
            )}
          </div>
          <div className="mt-2 text-[10px] text-rose-600 font-medium">
            Past scheduled deadline
          </div>
        </div>

        {/* Completion Rate / Performance */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Closure Rate</span>
            <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-black text-slate-900">{completionPercentage}%</span>
            <span className="text-[10px] text-slate-400 font-medium">of total</span>
          </div>
          {/* Progress Bar */}
          <div className="mt-2.5 w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                completionPercentage >= 75
                  ? 'bg-emerald-500'
                  : completionPercentage >= 50
                  ? 'bg-amber-500'
                  : 'bg-brand-500'
              }`}
              style={{ width: `${Math.min(100, completionPercentage)}%` }}
            ></div>
          </div>
        </div>
      </div>

      {/* Expandable Employee Performance Table */}
      {employeePerformance && employeePerformance.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden transition">
          <button
            type="button"
            onClick={() => setShowEmployeeDetails(!showEmployeeDetails)}
            className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-50/70 transition text-left"
          >
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
                <Users className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-bold text-slate-800">
                Team & Employee-Wise Performance Breakdown ({employeePerformance.length} Officers)
              </span>
              <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
                Live Data
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-600">
              <span>{showEmployeeDetails ? 'Hide Details' : 'View Performance'}</span>
              {showEmployeeDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </div>
          </button>

          {showEmployeeDetails && (
            <div className="p-4 border-t border-slate-100 overflow-x-auto animate-fadeIn">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 text-[10px] font-extrabold uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Officer Name</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3 text-center">Total Assigned</th>
                    <th className="py-2.5 px-3 text-center">Completed</th>
                    <th className="py-2.5 px-3 text-center">Pending</th>
                    <th className="py-2.5 px-3 text-center">Overdue</th>
                    <th className="py-2.5 px-3 text-right">Completion Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {employeePerformance.map((emp) => {
                    const isSelected = selectedEmployeeId === emp.id;
                    return (
                      <tr
                        key={emp.id}
                        onClick={() => onFilterEmployee && onFilterEmployee(isSelected ? '' : emp.id)}
                        className={`hover:bg-brand-50/40 cursor-pointer transition ${
                          isSelected ? 'bg-brand-50/80 font-semibold' : ''
                        }`}
                        title="Click to filter follow-ups by this officer"
                      >
                        <td className="py-2.5 px-3">
                          <p className="font-bold text-slate-900">{emp.name}</p>
                          <p className="text-[10px] text-slate-400 font-mono">{emp.employeeId}</p>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                            {emp.role.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-slate-800">
                          {emp.total}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-emerald-700">
                          {emp.completed}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-blue-700">
                          {emp.pending}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-rose-700">
                          {emp.overdue}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <span className="font-mono font-bold text-slate-800">{emp.completionRate}%</span>
                            <div className="w-16 bg-slate-100 rounded-full h-1.5 overflow-hidden hidden sm:block">
                              <div
                                className={`h-full rounded-full ${
                                  emp.completionRate >= 75
                                    ? 'bg-emerald-500'
                                    : emp.completionRate >= 50
                                    ? 'bg-amber-500'
                                    : 'bg-rose-500'
                                }`}
                                style={{ width: `${Math.min(100, emp.completionRate)}%` }}
                              ></div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
