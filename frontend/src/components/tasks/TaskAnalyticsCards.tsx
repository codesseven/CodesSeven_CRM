import React from 'react';
import {
  FolderGit2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Users,
  CheckSquare,
  ShieldCheck,
  TrendingUp,
  RotateCcw
} from 'lucide-react';

export interface EmployeePerformanceData {
  id: string;
  name: string;
  employeeId?: string;
  role: string;
  total: number;
  completed: number;
  pending: number;
  inProgress: number;
  review: number;
  overdue: number;
  completionRate: number;
}

export interface TaskAnalyticsData {
  isSuperAdmin: boolean;
  metrics: {
    totalProjects?: number;
    activeProjects?: number;
    totalTasks?: number;
    completedTasks?: number;
    pendingTasks?: number;
    inProgressTasks?: number;
    reviewTasks?: number;
    overdueTasks?: number;
    completionRate: number;
    // Employee Specific
    myAssignedTasks?: number;
    myActiveProjects?: number;
    myCompletedTasks?: number;
    myPendingTasks?: number;
    myInProgressTasks?: number;
    myReviewTasks?: number;
    myOverdueTasks?: number;
  };
  employeePerformance?: EmployeePerformanceData[];
  upcomingDeadlines?: any[];
}

interface TaskAnalyticsCardsProps {
  data: TaskAnalyticsData | null;
  loading: boolean;
  onFilterEmployee?: (empId: string) => void;
  selectedEmployeeId?: string;
}

export const TaskAnalyticsCards: React.FC<TaskAnalyticsCardsProps> = ({
  data,
  loading,
  onFilterEmployee,
  selectedEmployeeId,
}) => {
  const [showEmployeeModal, setShowEmployeeModal] = React.useState(false);

  if (loading || !data) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 animate-pulse">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-20 bg-white rounded-2xl border border-slate-200 p-4"></div>
        ))}
      </div>
    );
  }

  const { isSuperAdmin, metrics, employeePerformance } = data;

  return (
    <div className="space-y-3">
      {/* 5-Card Analytics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {/* Card 1: Total / Assigned */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-black uppercase tracking-wider">
              {isSuperAdmin ? 'Total Tasks' : 'My Tasks'}
            </span>
            <CheckSquare className="w-4 h-4 text-brand-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900">
              {isSuperAdmin ? metrics.totalTasks || 0 : metrics.myAssignedTasks || 0}
            </span>
            <span className="text-[10px] text-slate-400 font-bold">
              {isSuperAdmin ? `${metrics.totalProjects || 0} Projects` : `${metrics.myActiveProjects || 0} Projects`}
            </span>
          </div>
        </div>

        {/* Card 2: In Progress */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-black uppercase tracking-wider">In Progress</span>
            <Clock className="w-4 h-4 text-blue-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-blue-700">
              {isSuperAdmin ? metrics.inProgressTasks || 0 : metrics.myInProgressTasks || 0}
            </span>
            <span className="text-[10px] text-slate-400 font-semibold">Active execution</span>
          </div>
        </div>

        {/* Card 3: Under Review */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-black uppercase tracking-wider">Under Review</span>
            <ShieldCheck className="w-4 h-4 text-purple-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-purple-700">
              {isSuperAdmin ? metrics.reviewTasks || 0 : metrics.myReviewTasks || 0}
            </span>
            <span className="text-[10px] text-purple-500 font-bold">Admin verification</span>
          </div>
        </div>

        {/* Card 4: Completed Tasks & Rate */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-black uppercase tracking-wider">Completed</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-700">
              {isSuperAdmin ? metrics.completedTasks || 0 : metrics.myCompletedTasks || 0}
            </span>
            <span className="text-[10px] font-bold text-emerald-600">
              {metrics.completionRate}% Done
            </span>
          </div>
        </div>

        {/* Card 5: Overdue Tasks */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-black uppercase tracking-wider">Overdue</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-rose-700">
              {isSuperAdmin ? metrics.overdueTasks || 0 : metrics.myOverdueTasks || 0}
            </span>
            <span className="text-[10px] text-rose-500 font-bold">Past deadline</span>
          </div>
        </div>
      </div>

      {/* Super Admin Employee-wise performance quick preview */}
      {isSuperAdmin && employeePerformance && employeePerformance.length > 0 && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-brand-600" />
            <span className="text-xs font-bold text-slate-900">Team Workload Distribution:</span>
            <span className="text-xs text-slate-500">
              {employeePerformance.length} Active Staff Members Monitored
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => onFilterEmployee && onFilterEmployee('')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition border ${
                !selectedEmployeeId
                  ? 'bg-brand-600 text-white border-brand-600'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              All Employees
            </button>
            {employeePerformance.slice(0, 5).map((emp) => (
              <button
                key={emp.id}
                onClick={() => onFilterEmployee && onFilterEmployee(emp.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition border flex items-center gap-1.5 ${
                  selectedEmployeeId === emp.id
                    ? 'bg-brand-600 text-white border-brand-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
                title={`Completed: ${emp.completed}, In Progress: ${emp.inProgress}, Overdue: ${emp.overdue}`}
              >
                <span>{emp.name.split(' ')[0]}</span>
                <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-slate-200 text-slate-800">
                  {emp.total}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
