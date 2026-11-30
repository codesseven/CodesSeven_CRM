import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
  PhoneCall,
  MessageSquare,
  Mail,
  Users,
  CheckCircle2,
  AlertTriangle,
  Plus
} from 'lucide-react';
import { FollowUp } from '../../types';

interface FollowUpCalendarProps {
  followups: FollowUp[];
  onSelectFollowUp: (followUp: FollowUp) => void;
  onScheduleForDate?: (dateStr: string) => void;
  onReschedule?: (followUp: FollowUp, newDate: string) => void;
}

export const FollowUpCalendar: React.FC<FollowUpCalendarProps> = ({
  followups,
  onSelectFollowUp,
  onScheduleForDate,
  onReschedule,
}) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [calendarMode, setCalendarMode] = useState<'MONTH' | 'WEEK' | 'DAY'>('MONTH');

  // Month navigation helpers
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const handlePrev = () => {
    if (calendarMode === 'MONTH') {
      setCurrentDate(new Date(year, month - 1, 1));
    } else if (calendarMode === 'WEEK') {
      setCurrentDate(new Date(currentDate.getTime() - 7 * 24 * 60 * 60 * 1000));
    } else {
      setCurrentDate(new Date(currentDate.getTime() - 24 * 60 * 60 * 1000));
    }
  };

  const handleNext = () => {
    if (calendarMode === 'MONTH') {
      setCurrentDate(new Date(year, month + 1, 1));
    } else if (calendarMode === 'WEEK') {
      setCurrentDate(new Date(currentDate.getTime() + 7 * 24 * 60 * 60 * 1000));
    } else {
      setCurrentDate(new Date(currentDate.getTime() + 24 * 60 * 60 * 1000));
    }
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Helper to format month name
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // Calculate days for Month view
  const firstDayIndex = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  // Map followups by date string: YYYY-MM-DD
  const followupsByDate = new Map<string, FollowUp[]>();
  followups.forEach((f) => {
    const d = new Date(f.scheduledAt);
    const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const list = followupsByDate.get(dateKey) || [];
    list.push(f);
    followupsByDate.set(dateKey, list);
  });

  const getChannelIcon = (type: string) => {
    switch (type) {
      case 'CALL':
        return <PhoneCall className="w-3 h-3 text-blue-600" />;
      case 'WHATSAPP':
        return <MessageSquare className="w-3 h-3 text-emerald-600" />;
      case 'EMAIL':
        return <Mail className="w-3 h-3 text-purple-600" />;
      case 'MEETING':
        return <Users className="w-3 h-3 text-amber-600" />;
      default:
        return <Clock className="w-3 h-3 text-slate-500" />;
    }
  };

  // Drag-and-drop state
  const handleDragStart = (e: React.DragEvent, item: FollowUp) => {
    e.dataTransfer.setData('application/json', JSON.stringify({ id: item.id, item }));
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent, targetDateKey: string) => {
    e.preventDefault();
    try {
      const data = JSON.parse(e.dataTransfer.getData('application/json'));
      if (data?.item && onReschedule) {
        // Keep original time, change date
        const orig = new Date(data.item.scheduledAt);
        const [y, m, d] = targetDateKey.split('-').map(Number);
        const newDate = new Date(y, m - 1, d, orig.getHours(), orig.getMinutes(), 0);
        onReschedule(data.item, newDate.toISOString());
      }
    } catch (err) {
      console.error('Drag drop error:', err);
    }
  };

  const todayKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col animate-fadeIn">
      {/* Calendar Header / Navigation Bar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/50">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-50 border border-brand-200 flex items-center justify-center text-brand-700 font-black">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
              {calendarMode === 'MONTH' && `${monthNames[month]} ${year}`}
              {calendarMode === 'WEEK' && `Week of ${currentDate.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}`}
              {calendarMode === 'DAY' && currentDate.toLocaleDateString('en-IN', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
            </h2>
            <p className="text-[11px] text-slate-500">
              Interactive schedule • Click any follow-up to view or reschedule
            </p>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          {/* Mode Switcher */}
          <div className="bg-slate-200/70 p-1 rounded-xl flex items-center gap-1 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setCalendarMode('MONTH')}
              className={`px-3 py-1 rounded-lg transition ${
                calendarMode === 'MONTH' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Month
            </button>
            <button
              type="button"
              onClick={() => setCalendarMode('WEEK')}
              className={`px-3 py-1 rounded-lg transition ${
                calendarMode === 'WEEK' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Week
            </button>
            <button
              type="button"
              onClick={() => setCalendarMode('DAY')}
              className={`px-3 py-1 rounded-lg transition ${
                calendarMode === 'DAY' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Day
            </button>
          </div>

          {/* Today Button & Arrows */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleToday}
              className="px-3 py-1.5 border border-slate-200 hover:bg-white text-slate-700 text-xs font-bold rounded-xl transition"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handlePrev}
              className="p-1.5 border border-slate-200 hover:bg-white text-slate-700 rounded-xl transition"
              title="Previous"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="p-1.5 border border-slate-200 hover:bg-white text-slate-700 rounded-xl transition"
              title="Next"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* MONTH VIEW */}
      {calendarMode === 'MONTH' && (
        <div className="flex-1 overflow-x-auto">
          <div className="min-w-[700px]">
            {/* Days of week header */}
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 text-center py-2.5">
              {daysOfWeek.map((day) => (
                <div key={day}>{day}</div>
              ))}
            </div>

            {/* Calendar Grid */}
            <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-slate-100 border-b border-slate-200">
              {/* Previous Month trailing days */}
              {Array.from({ length: firstDayIndex }).map((_, i) => {
                const dayNum = daysInPrevMonth - firstDayIndex + i + 1;
                return (
                  <div key={`prev-${i}`} className="min-h-[105px] p-2 bg-slate-50/40 text-slate-300">
                    <span className="text-xs font-semibold">{dayNum}</span>
                  </div>
                );
              })}

              {/* Current Month days */}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const dayNum = i + 1;
                const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                const isToday = dateKey === todayKey;
                const items = followupsByDate.get(dateKey) || [];

                return (
                  <div
                    key={`curr-${dayNum}`}
                    onDragOver={handleDragOver}
                    onDrop={(e) => handleDrop(e, dateKey)}
                    className={`min-h-[110px] p-2 flex flex-col justify-between transition group relative ${
                      isToday ? 'bg-brand-50/30 ring-1 ring-inset ring-brand-300' : 'hover:bg-slate-50/60'
                    }`}
                  >
                    {/* Day number & Quick Add */}
                    <div className="flex items-center justify-between mb-1">
                      <span
                        className={`text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center ${
                          isToday ? 'bg-brand-600 text-white shadow-xs' : 'text-slate-700'
                        }`}
                      >
                        {dayNum}
                      </span>

                      {onScheduleForDate && (
                        <button
                          type="button"
                          onClick={() => onScheduleForDate(dateKey)}
                          className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-brand-600 hover:bg-white rounded transition"
                          title={`Schedule follow-up on ${dateKey}`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Follow-up Chips for this day */}
                    <div className="space-y-1 flex-1 overflow-y-auto max-h-[85px] scrollbar-none">
                      {items.map((item) => {
                        const sched = new Date(item.scheduledAt);
                        const isPast = sched < new Date() && item.status === 'PENDING';
                        const isDone = item.status === 'COMPLETED';

                        return (
                          <div
                            key={item.id}
                            draggable
                            onDragStart={(e) => handleDragStart(e, item)}
                            onClick={() => onSelectFollowUp(item)}
                            className={`p-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition truncate flex items-center gap-1.5 shadow-xs ${
                              isDone
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                : isPast
                                ? 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                                : 'bg-white text-slate-800 border-slate-200 hover:border-brand-300 hover:bg-brand-50/50'
                            }`}
                            title={`${item.followupId} (${item.type}) - ${item.lead?.companyName || item.client?.companyName} at ${sched.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                          >
                            <span className="flex-shrink-0">{getChannelIcon(item.type)}</span>
                            <span className="truncate flex-1">
                              {item.lead?.companyName || item.client?.companyName || item.followupId}
                            </span>
                            <span className="text-[9px] font-mono opacity-60 flex-shrink-0">
                              {sched.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* WEEK VIEW */}
      {calendarMode === 'WEEK' && (
        <div className="p-4 sm:p-6 overflow-x-auto">
          <div className="grid grid-cols-7 gap-3 min-w-[700px]">
            {Array.from({ length: 7 }).map((_, i) => {
              const startOfWeek = new Date(currentDate);
              const day = startOfWeek.getDay();
              const diff = i - day;
              const cellDate = new Date(startOfWeek.setDate(startOfWeek.getDate() + diff));
              const dateKey = `${cellDate.getFullYear()}-${String(cellDate.getMonth() + 1).padStart(2, '0')}-${String(cellDate.getDate()).padStart(2, '0')}`;
              const isToday = dateKey === todayKey;
              const items = followupsByDate.get(dateKey) || [];

              return (
                <div
                  key={dateKey}
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, dateKey)}
                  className={`rounded-2xl border p-3 min-h-[300px] flex flex-col justify-between ${
                    isToday ? 'bg-brand-50/20 border-brand-300 ring-1 ring-brand-300' : 'bg-slate-50/50 border-slate-200'
                  }`}
                >
                  <div className="border-b border-slate-200/80 pb-2 mb-2 flex items-center justify-between">
                    <div>
                      <p className="text-[10px] uppercase font-extrabold text-slate-400">{daysOfWeek[i]}</p>
                      <p className={`text-base font-black ${isToday ? 'text-brand-600' : 'text-slate-800'}`}>
                        {cellDate.getDate()} {monthNames[cellDate.getMonth()].slice(0, 3)}
                      </p>
                    </div>
                    {onScheduleForDate && (
                      <button
                        onClick={() => onScheduleForDate(dateKey)}
                        className="p-1 text-slate-400 hover:text-brand-600 hover:bg-white rounded-lg transition"
                        title="Add follow-up"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Items */}
                  <div className="space-y-2 flex-1 overflow-y-auto">
                    {items.length === 0 ? (
                      <p className="text-[11px] text-slate-400 text-center py-6">No actions</p>
                    ) : (
                      items.map((item) => (
                        <div
                          key={item.id}
                          onClick={() => onSelectFollowUp(item)}
                          draggable
                          onDragStart={(e) => handleDragStart(e, item)}
                          className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-xs hover:border-brand-400 cursor-pointer transition space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-700">
                              {getChannelIcon(item.type)}
                              <span>{item.type}</span>
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              {new Date(item.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {item.lead?.companyName || item.client?.companyName || 'Prospect'}
                          </p>
                          <p className="text-[10px] text-slate-500 truncate">{item.remarks || 'No remarks'}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* DAY VIEW */}
      {calendarMode === 'DAY' && (
        <div className="p-4 sm:p-6 space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-800">
              Scheduled Actions for {currentDate.toLocaleDateString('en-IN', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
            </h3>
            {onScheduleForDate && (
              <button
                type="button"
                onClick={() => onScheduleForDate(todayKey)}
                className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Schedule on this Day</span>
              </button>
            )}
          </div>

          {/* List of items on this day */}
          {(() => {
            const dateKey = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`;
            const items = followupsByDate.get(dateKey) || [];

            if (items.length === 0) {
              return (
                <div className="py-16 text-center text-slate-400 text-xs">
                  <Clock className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="font-bold text-slate-700">No follow-ups scheduled for this day</p>
                  <p className="text-slate-400 mt-1">Click the button above to schedule a call, WhatsApp message or meeting.</p>
                </div>
              );
            }

            return (
              <div className="space-y-2.5">
                {items.map((item) => {
                  const sched = new Date(item.scheduledAt);
                  const isDone = item.status === 'COMPLETED';
                  const isPast = sched < new Date() && item.status === 'PENDING';

                  return (
                    <div
                      key={item.id}
                      onClick={() => onSelectFollowUp(item)}
                      className="p-4 bg-slate-50 hover:bg-white rounded-2xl border border-slate-200 hover:border-brand-300 shadow-xs cursor-pointer transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center flex-shrink-0 shadow-xs">
                          {getChannelIcon(item.type)}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-brand-700">{item.followupId}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isDone ? 'bg-emerald-100 text-emerald-800' : isPast ? 'bg-rose-100 text-rose-800' : 'bg-blue-100 text-blue-800'
                            }`}>
                              {isPast ? 'OVERDUE' : item.status}
                            </span>
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                              {item.type}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 mt-1">
                            {item.lead?.companyName || item.client?.companyName}
                          </h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Contact: {item.lead?.contactPerson || item.client?.contactPerson} • {item.lead?.phone || item.client?.phone}
                          </p>
                          {item.remarks && <p className="text-xs text-slate-600 mt-1 italic font-medium">"{item.remarks}"</p>}
                        </div>
                      </div>

                      <div className="text-right sm:flex-shrink-0">
                        <p className="text-sm font-mono font-black text-slate-900">
                          {sched.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Assigned: {item.assignedTo?.name || 'Staff'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
