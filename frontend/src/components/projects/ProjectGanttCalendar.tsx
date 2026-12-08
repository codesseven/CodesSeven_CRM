import React, { useMemo, useState } from 'react';
import { Calendar, Clock, AlertTriangle, CheckCircle2, Link2, Flag, Layers } from 'lucide-react';
import { Project, ProjectMilestone, Task } from '../../types';

interface ProjectGanttCalendarProps {
  project: Project;
}

type ViewScale = 'WEEKLY' | 'MONTHLY';

interface TimelineRow {
  id: string;
  kind: 'MILESTONE' | 'TASK';
  code?: string;
  title: string;
  status: string;
  progress: number;
  start: Date;
  end: Date;
  isOverdue: boolean;
  dependencyLabel?: string;
  assigneeNames: string[];
}

const MS_DAY = 24 * 60 * 60 * 1000;

function toValidDate(val?: string | null, fallback?: Date): Date {
  if (val) {
    const d = new Date(val);
    if (!isNaN(d.getTime())) return d;
  }
  return fallback ? new Date(fallback) : new Date();
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export const ProjectGanttCalendar: React.FC<ProjectGanttCalendarProps> = ({ project }) => {
  const [scale, setScale] = useState<ViewScale>('WEEKLY');
  const [showMode, setShowMode] = useState<'GANTT' | 'CALENDAR'>('GANTT');

  const milestones: ProjectMilestone[] = project.milestones || [];
  const tasks: Task[] = project.tasks || [];

  const { rows, rangeStart, totalDays, columns, calendarDays } = useMemo(() => {
    const projectStart = startOfDay(toValidDate(project.startDate || project.createdAt));
    const fallbackEnd = new Date(projectStart.getTime() + 30 * MS_DAY);
    const projectEnd = startOfDay(toValidDate(project.targetEndDate, fallbackEnd));

    const milestoneMap = new Map(milestones.map((m) => [m.id, m.title]));
    const taskMap = new Map(tasks.map((t) => [t.id, `${t.taskId}: ${t.title}`]));

    const items: TimelineRow[] = [];

    milestones.forEach((m) => {
      const mEnd = startOfDay(toValidDate(m.dueDate, projectEnd));
      const defaultMStart = new Date(Math.max(projectStart.getTime(), mEnd.getTime() - 7 * MS_DAY));
      const mStart = startOfDay(toValidDate(m.startDate, defaultMStart));
      const safeStart = mStart <= mEnd ? mStart : mEnd;

      items.push({
        id: `ms-${m.id}`,
        kind: 'MILESTONE',
        title: m.title,
        status: m.status,
        progress: m.status === 'COMPLETED' ? 100 : Number(m.progressPercent || 0),
        start: safeStart,
        end: mEnd,
        isOverdue: Boolean(m.isOverdue),
        dependencyLabel: m.dependsOnMilestoneId ? milestoneMap.get(m.dependsOnMilestoneId) : undefined,
        assigneeNames: (m.assignees || []).map((a) => a.user?.name).filter(Boolean) as string[],
      });
    });

    tasks.forEach((t) => {
      const tEnd = startOfDay(toValidDate(t.dueDate, projectEnd));
      const defaultTStart = startOfDay(toValidDate(t.startDate || t.createdAt, projectStart));
      const safeStart = defaultTStart <= tEnd ? defaultTStart : tEnd;
      const assigneeNames =
        t.assignments && t.assignments.length > 0
          ? t.assignments.map((a) => a.user?.name).filter(Boolean)
          : t.assignedTo?.name
          ? [t.assignedTo.name]
          : [];

      items.push({
        id: `tsk-${t.id}`,
        kind: 'TASK',
        code: t.taskId,
        title: t.title,
        status: t.status,
        progress: t.status === 'COMPLETED' ? 100 : Number(t.progressPercent || 0),
        start: safeStart,
        end: tEnd,
        isOverdue: Boolean(t.isOverdue),
        dependencyLabel: t.dependsOnTaskId
          ? taskMap.get(t.dependsOnTaskId)
          : t.milestone?.title
          ? `Milestone: ${t.milestone.title}`
          : undefined,
        assigneeNames,
      });
    });

    const allDates = [projectStart, projectEnd, ...items.flatMap((i) => [i.start, i.end])];
    const minMs = Math.min(...allDates.map((d) => d.getTime())) - 2 * MS_DAY;
    const maxMs = Math.max(...allDates.map((d) => d.getTime())) + 4 * MS_DAY;
    const rStart = startOfDay(new Date(minMs));
    const rEnd = startOfDay(new Date(maxMs));
    const spanDays = Math.max(scale === 'WEEKLY' ? 14 : 30, Math.ceil((rEnd.getTime() - rStart.getTime()) / MS_DAY) + 1);

    const cols: { label: string; subLabel: string; leftPct: number; widthPct: number }[] = [];
    const stepDays = scale === 'WEEKLY' ? 7 : 30;
    for (let offset = 0; offset < spanDays; offset += stepDays) {
      const colDate = new Date(rStart.getTime() + offset * MS_DAY);
      const widthDays = Math.min(stepDays, spanDays - offset);
      cols.push({
        label:
          scale === 'WEEKLY'
            ? `Wk ${colDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`
            : colDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
        subLabel: `${widthDays}d`,
        leftPct: (offset / spanDays) * 100,
        widthPct: (widthDays / spanDays) * 100,
      });
    }

    // Build chronological calendar date agenda grouped by due dates
    const byDateMap = new Map<string, TimelineRow[]>();
    items.forEach((item) => {
      const key = item.end.toISOString().split('T')[0];
      const existing = byDateMap.get(key) || [];
      existing.push(item);
      byDateMap.set(key, existing);
    });
    const sortedAgenda = Array.from(byDateMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateKey, entries]) => ({
        dateKey,
        dateObj: new Date(dateKey),
        entries,
      }));

    return {
      rows: items,
      rangeStart: rStart,
      totalDays: spanDays,
      columns: cols,
      calendarDays: sortedAgenda,
    };
  }, [project, milestones, tasks, scale]);

  const today = startOfDay(new Date());
  const todayOffsetDays = (today.getTime() - rangeStart.getTime()) / MS_DAY;
  const todayPct = (todayOffsetDays / totalDays) * 100;
  const overallProgress = project.metrics?.overallProgress ?? project.progressPercent ?? 0;

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-brand-100 text-brand-700">
            <Calendar className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-900">
              Project Timeline & Delivery Schedule ({overallProgress}% Complete)
            </h4>
            <p className="text-[11px] text-slate-500">
              {project.startDate ? new Date(project.startDate).toLocaleDateString('en-IN') : 'Start N/A'} →{' '}
              {project.targetEndDate ? new Date(project.targetEndDate).toLocaleDateString('en-IN') : 'Target N/A'} •{' '}
              {milestones.length} Milestone(s), {tasks.length} Task(s)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setShowMode('GANTT')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition ${
                showMode === 'GANTT' ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Gantt Chart
            </button>
            <button
              type="button"
              onClick={() => setShowMode('CALENDAR')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition ${
                showMode === 'CALENDAR' ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Calendar Agenda
            </button>
          </div>

          {showMode === 'GANTT' && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setScale('WEEKLY')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition ${
                  scale === 'WEEKLY' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Weekly
              </button>
              <button
                type="button"
                onClick={() => setScale('MONTHLY')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition ${
                  scale === 'MONTHLY' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Monthly
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 px-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-brand-600 inline-block" /> Milestone
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-indigo-500 inline-block" /> Task Deliverable
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-emerald-500 inline-block" /> Completed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-rose-500 inline-block" /> Overdue / Delayed
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl bg-slate-50">
          <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-600">No milestones or scheduled tasks yet</p>
          <p className="text-xs text-slate-400 mt-1">
            Add milestones or project tasks with dates to visualize your Gantt chart.
          </p>
        </div>
      ) : showMode === 'GANTT' ? (
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
          <div className="overflow-x-auto">
            <div className="min-w-[760px]">
              {/* Header Row */}
              <div className="grid grid-cols-12 bg-slate-900 text-white text-[11px] font-bold">
                <div className="col-span-4 px-3 py-2.5 border-r border-slate-700">
                  Deliverable / Milestone / Task
                </div>
                <div className="col-span-8 relative h-9">
                  {columns.map((col, idx) => (
                    <div
                      key={idx}
                      style={{ left: `${col.leftPct}%`, width: `${col.widthPct}%` }}
                      className="absolute top-0 bottom-0 border-l border-slate-700 px-2 flex items-center justify-between text-[10px] truncate"
                    >
                      <span className="truncate">{col.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Rows */}
              <div className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const startOffset = Math.max(0, (row.start.getTime() - rangeStart.getTime()) / MS_DAY);
                  const durationDays = Math.max(1, (row.end.getTime() - row.start.getTime()) / MS_DAY + 1);
                  const leftPct = Math.min(98, (startOffset / totalDays) * 100);
                  const widthPct = Math.max(2.5, Math.min(100 - leftPct, (durationDays / totalDays) * 100));

                  const barColor = row.isOverdue
                    ? 'bg-rose-500 border-rose-600'
                    : row.status === 'COMPLETED'
                    ? 'bg-emerald-500 border-emerald-600'
                    : row.kind === 'MILESTONE'
                    ? 'bg-brand-600 border-brand-700'
                    : 'bg-indigo-500 border-indigo-600';

                  return (
                    <div key={row.id} className="grid grid-cols-12 hover:bg-slate-50/70 transition items-center">
                      <div className="col-span-4 px-3 py-2.5 border-r border-slate-100">
                        <div className="flex items-center gap-1.5">
                          {row.kind === 'MILESTONE' ? (
                            <Flag className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          )}
                          <span className="text-xs font-bold text-slate-900 truncate" title={row.title}>
                            {row.code ? `${row.code} • ` : ''}
                            {row.title}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px] text-slate-500">
                          <span>
                            {row.start.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} –{' '}
                            {row.end.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                          </span>
                          {row.isOverdue && (
                            <span className="inline-flex items-center gap-0.5 text-rose-600 font-bold">
                              <AlertTriangle className="w-3 h-3" /> Overdue
                            </span>
                          )}
                          {row.dependencyLabel && (
                            <span className="inline-flex items-center gap-0.5 text-slate-500 truncate max-w-[170px]" title={`Linked: ${row.dependencyLabel}`}>
                              <Link2 className="w-3 h-3" /> {row.dependencyLabel}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="col-span-8 relative h-12 bg-slate-50/30">
                        {/* Vertical grid markers */}
                        {columns.map((col, idx) => (
                          <div
                            key={idx}
                            style={{ left: `${col.leftPct}%`, width: `${col.widthPct}%` }}
                            className="absolute top-0 bottom-0 border-l border-slate-100 pointer-events-none"
                          />
                        ))}

                        {/* Today indicator line */}
                        {todayPct >= 0 && todayPct <= 100 && (
                          <div
                            style={{ left: `${todayPct}%` }}
                            title="Today"
                            className="absolute top-0 bottom-0 w-0.5 bg-amber-500 z-10 pointer-events-none"
                          />
                        )}

                        {/* Gantt Bar */}
                        <div
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          title={`${row.title} (${row.progress}%) | Due: ${row.end.toLocaleDateString('en-IN')}`}
                          className={`absolute top-2.5 h-7 rounded-lg border shadow-xs flex items-center px-2 text-white text-[10px] font-bold overflow-hidden ${barColor}`}
                        >
                          <div
                            style={{ width: `${row.progress}%` }}
                            className="absolute inset-y-0 left-0 bg-black/15 pointer-events-none"
                          />
                          <span className="relative z-10 truncate">
                            {row.progress}% {row.assigneeNames[0] ? `• ${row.assigneeNames[0].split(' ')[0]}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {calendarDays.map((group) => (
            <div key={group.dateKey} className="border border-slate-200 rounded-xl bg-white p-3 space-y-2">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Clock className="w-3.5 h-3.5 text-brand-600" />
                  {group.dateObj.toLocaleDateString('en-IN', {
                    weekday: 'short',
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {group.entries.length} due
                </span>
              </div>
              <div className="space-y-1.5">
                {group.entries.map((entry) => (
                  <div
                    key={entry.id}
                    className={`p-2 rounded-lg border text-xs ${
                      entry.isOverdue
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : entry.status === 'COMPLETED'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold truncate">
                        {entry.kind === 'MILESTONE' ? 'Milestone: ' : `${entry.code || 'Task'}: `}
                        {entry.title}
                      </span>
                      <span className="text-[10px] font-bold shrink-0">{entry.progress}%</span>
                    </div>
                    {entry.assigneeNames.length > 0 && (
                      <p className="text-[10px] opacity-80 mt-0.5 truncate">
                        Assigned: {entry.assigneeNames.join(', ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
