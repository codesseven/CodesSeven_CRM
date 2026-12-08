import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, Lock, ArrowLeft, Home, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ModuleKey } from '../types';
import { getFirstPermittedRoute, MODULE_ROUTE_META } from '../utils/rbacRoutes';

interface AccessDeniedPageProps {
  moduleKey?: ModuleKey | 'SETTINGS_ANY';
  title?: string;
  message?: string;
}

export const AccessDeniedPage: React.FC<AccessDeniedPageProps> = ({
  moduleKey,
  title = '403 — Access Denied',
  message,
}) => {
  const { user, logout, hasPermission, hasAnySettingsPermission, hasClientPermission } = useAuth();
  const navigate = useNavigate();

  const moduleLabel = moduleKey ? MODULE_ROUTE_META[moduleKey]?.label || moduleKey : 'this module';
  const fallbackRoute = getFirstPermittedRoute(
    user?.role,
    hasPermission,
    hasAnySettingsPermission,
    hasClientPermission
  );

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
          <ShieldAlert className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold">
            <Lock className="w-3.5 h-3.5 text-rose-600" />
            <span>HTTP 403 • Permission Restricted</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            {title}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {message ||
              `Your account (${user?.role?.replace(/_/g, ' ') || 'Staff'}) does not have View permission for ${moduleLabel}.`}
          </p>
          <p className="text-[11px] text-slate-400">
            Access policies are centrally managed by your Super Admin in the Role Access Policy Control Center.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Go Back</span>
          </button>

          {fallbackRoute ? (
            <button
              type="button"
              onClick={() => navigate(fallbackRoute, { replace: true })}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Go to Permitted Workspace</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
