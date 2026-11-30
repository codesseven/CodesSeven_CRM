import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Bell, Search, LogOut, User as UserIcon, CheckCircle2, AlertTriangle, ShieldCheck, Menu } from 'lucide-react';
import api from '../../services/api';

interface NavbarProps {
  onToggleMobileSidebar?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onToggleMobileSidebar }) => {
  const { user, logout } = useAuth();
  const [showNotifications, setShowNotifications] = useState(false);
  const [reminders, setReminders] = useState<{ todayCount: number; overdueCount: number; todayPending: any[]; overdue: any[] }>({
    todayCount: 0,
    overdueCount: 0,
    todayPending: [],
    overdue: [],
  });

  useEffect(() => {
    if (user && user.role !== 'CLIENT') {
      api.get('/followups/reminders')
        .then((res) => setReminders(res.data.data))
        .catch(() => {});
    }
  }, [user]);

  const totalAlerts = reminders.todayCount + reminders.overdueCount;

  return (
    <header className="h-16 bg-white border-b border-slate-200 sticky top-0 z-30 flex items-center justify-between px-4 sm:px-6 shadow-sm">
      <div className="flex items-center gap-3">
        {/* Mobile menu trigger */}
        <button
          onClick={onToggleMobileSidebar}
          className="p-2 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg lg:hidden transition"
          aria-label="Toggle Navigation Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="relative w-80 hidden md:block">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search leads, clients, invoices, IDs..."
            className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
        </div>
      </div>

      <div className="flex items-center gap-4">
        {/* Quick Demo Switcher helper */}
        <div className="hidden lg:flex items-center gap-1.5 px-2 py-1 bg-slate-100 rounded-lg text-[11px] font-medium text-slate-600">
          <ShieldCheck className="w-3.5 h-3.5 text-brand-600" />
          <span>Role:</span>
          <span className="font-semibold text-brand-700 bg-brand-50 px-1.5 py-0.5 rounded border border-brand-200">
            {user?.role.replace('_', ' ')}
          </span>
        </div>

        {/* Notifications Popover */}
        {user?.role !== 'CLIENT' && (
          <div className="relative">
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              className="relative p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
              title="Notifications"
            >
              <Bell className="w-5 h-5" />
              {totalAlerts > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-rose-500 text-white rounded-full text-[10px] font-bold flex items-center justify-center animate-pulse">
                  {totalAlerts}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-xl border border-slate-200 py-3 z-50">
                <div className="px-4 pb-2 border-b border-slate-100 flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-800">Action Alerts & Follow-ups</h4>
                  <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
                    {totalAlerts} Pending
                  </span>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {reminders.overdue.length > 0 && (
                    <div className="p-3 bg-rose-50/50">
                      <div className="flex items-center gap-1.5 text-rose-700 text-xs font-semibold mb-2">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Overdue Follow-ups ({reminders.overdueCount})</span>
                      </div>
                      {reminders.overdue.map((item) => (
                        <div key={item.id} className="text-[11px] text-slate-700 mb-1.5 pl-5">
                          <span className="font-semibold">{item.lead?.companyName || item.client?.companyName}</span>
                          <span className="text-slate-400"> • {new Date(item.scheduledAt).toLocaleDateString()}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {reminders.todayPending.length > 0 && (
                    <div className="p-3">
                      <div className="flex items-center gap-1.5 text-amber-700 text-xs font-semibold mb-2">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Due Today ({reminders.todayCount})</span>
                      </div>
                      {reminders.todayPending.map((item) => (
                        <div key={item.id} className="text-[11px] text-slate-700 mb-1.5 pl-5">
                          <span className="font-semibold">{item.lead?.companyName || item.client?.companyName}</span>
                          <span className="text-slate-400"> • {new Date(item.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {totalAlerts === 0 && (
                    <div className="p-4 text-center text-xs text-slate-400">
                      No overdue or pending alerts today!
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* User Info & Profile */}
        <div className="flex items-center gap-3 pl-2 border-l border-slate-200">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-brand-700 to-accent-cyan flex items-center justify-center text-white font-bold text-xs shadow-sm">
            {user?.name.charAt(0)}
          </div>
          <div className="hidden sm:block text-left">
            <p className="text-xs font-bold text-slate-800 leading-tight">{user?.name}</p>
            <p className="text-[10px] text-slate-500 leading-tight">{user?.email}</p>
          </div>
          <button
            onClick={logout}
            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition ml-1"
            title="Log out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
