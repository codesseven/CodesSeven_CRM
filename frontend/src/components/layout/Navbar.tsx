import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Bell,
  Search,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Menu,
  CheckSquare,
  CheckCheck,
} from 'lucide-react';
import api from '../../services/api';

interface NavbarProps {
  onToggleMobileSidebar?: () => void;
}

interface CrmNotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  linkUrl?: string | null;
  createdAt: string;
}

export const Navbar: React.FC<NavbarProps> = ({ onToggleMobileSidebar }) => {
  const { user, logout, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<CrmNotificationItem[]>([]);
  const [reminders, setReminders] = useState<{
    todayCount: number;
    overdueCount: number;
    todayPending: any[];
    overdue: any[];
  }>({
    todayCount: 0,
    overdueCount: 0,
    todayPending: [],
    overdue: [],
  });

  const fetchAlerts = useCallback(() => {
    if (!user || user.role === 'CLIENT') return;
    if (hasPermission('FOLLOWUPS', 'view')) {
      api
        .get('/followups/reminders')
        .then((res) => setReminders(res.data.data))
        .catch(() => {});
    } else {
      setReminders({ todayCount: 0, overdueCount: 0, todayPending: [], overdue: [] });
    }
    api
      .get('/notifications')
      .then((res) => setNotifications(res.data.data || []))
      .catch(() => {});
  }, [user, hasPermission]);

  useEffect(() => {
    fetchAlerts();
    const timer = setInterval(fetchAlerts, 30000);
    return () => clearInterval(timer);
  }, [fetchAlerts]);

  const unreadNotifications = notifications.filter((n) => !n.isRead);
  const totalAlerts = reminders.todayCount + reminders.overdueCount + unreadNotifications.length;

  const handleNotificationClick = async (item: CrmNotificationItem) => {
    if (!item.isRead) {
      setNotifications((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)));
      api.put(`/notifications/${item.id}/read`).catch(() => {});
    }
    setShowNotifications(false);
    if (item.linkUrl) {
      navigate(item.linkUrl);
    }
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    api.put('/notifications/read-all').catch(() => {});
  };

  return (
    <header className="h-16 bg-white border-b border-slate-200 sticky top-0 z-30 flex items-center justify-between px-4 sm:px-6 shadow-sm">
      <div className="flex items-center gap-3">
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
              onClick={() => {
                const next = !showNotifications;
                setShowNotifications(next);
                if (next) fetchAlerts();
              }}
              className="relative p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
              title="Notifications"
            >
              <Bell className="w-5 h-5" />
              {totalAlerts > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 bg-rose-500 text-white rounded-full text-[10px] font-bold flex items-center justify-center animate-pulse">
                  {totalAlerts}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-96 max-w-[92vw] bg-white rounded-xl shadow-xl border border-slate-200 py-3 z-50">
                <div className="px-4 pb-2 border-b border-slate-100 flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-800">CRM Notifications & Alerts</h4>
                  <div className="flex items-center gap-2">
                    {unreadNotifications.length > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[10px] font-bold text-brand-600 hover:text-brand-800 flex items-center gap-0.5"
                      >
                        <CheckCheck className="w-3 h-3" />
                        <span>Mark all read</span>
                      </button>
                    )}
                    <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
                      {totalAlerts} Unread
                    </span>
                  </div>
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length > 0 && (
                    <div className="divide-y divide-slate-100">
                      {notifications.slice(0, 12).map((notif) => (
                        <button
                          key={notif.id}
                          type="button"
                          onClick={() => handleNotificationClick(notif)}
                          className={`w-full text-left p-3 transition flex items-start gap-2.5 ${
                            notif.isRead ? 'bg-white hover:bg-slate-50' : 'bg-brand-50/40 hover:bg-brand-50/80'
                          }`}
                        >
                          <div className="mt-0.5 shrink-0">
                            <CheckSquare className="w-3.5 h-3.5 text-brand-600" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900 truncate">
                                {notif.title}
                              </span>
                              {!notif.isRead && (
                                <span className="w-2 h-2 rounded-full bg-brand-600 shrink-0" />
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                              {notif.message}
                            </p>
                            <span className="text-[9px] text-slate-400 mt-0.5 block">
                              {new Date(notif.createdAt).toLocaleString()}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {reminders.overdue.length > 0 && (
                    <div className="p-3 bg-rose-50/50">
                      <div className="flex items-center gap-1.5 text-rose-700 text-xs font-semibold mb-2">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Overdue Follow-ups ({reminders.overdueCount})</span>
                      </div>
                      {reminders.overdue.map((item) => (
                        <div key={item.id} className="text-[11px] text-slate-700 mb-1.5 pl-5">
                          <span className="font-semibold">
                            {item.lead?.companyName || item.client?.companyName}
                          </span>
                          <span className="text-slate-400">
                            {' '}
                            • {new Date(item.scheduledAt).toLocaleDateString()}
                          </span>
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
                          <span className="font-semibold">
                            {item.lead?.companyName || item.client?.companyName}
                          </span>
                          <span className="text-slate-400">
                            {' '}
                            •{' '}
                            {new Date(item.scheduledAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {notifications.length === 0 &&
                    reminders.overdue.length === 0 &&
                    reminders.todayPending.length === 0 && (
                      <div className="p-5 text-center text-xs text-slate-400">
                        No notifications or pending alerts right now!
                      </div>
                    )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* User Info & Profile */}
        <div className="flex items-center gap-3 pl-2 border-l border-slate-200">
          <button
            type="button"
            onClick={() => {
              if (user && user.role !== 'CLIENT') {
                navigate(`/employees/${user.employeeId || user.id}`);
              }
            }}
            className={`flex items-center gap-2.5 text-left rounded-lg px-1.5 py-1 transition ${
              user && user.role !== 'CLIENT' ? 'hover:bg-slate-50 cursor-pointer' : 'cursor-default'
            }`}
            title={user && user.role !== 'CLIENT' ? 'View My Employee Profile' : undefined}
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-brand-700 to-accent-cyan flex items-center justify-center text-white font-bold text-xs shadow-sm">
              {user?.name.charAt(0)}
            </div>
            <div className="hidden sm:block text-left">
              <p className="text-xs font-bold text-slate-800 leading-tight">{user?.name}</p>
              <p className="text-[10px] text-slate-500 leading-tight">{user?.email}</p>
            </div>
          </button>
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
