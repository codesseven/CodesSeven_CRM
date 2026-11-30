import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  LayoutDashboard,
  Users,
  Briefcase,
  PhoneCall,
  CheckSquare,
  FileText,
  FileSpreadsheet,
  Receipt,
  CreditCard,
  FolderGit2,
  BarChart3,
  Layers,
  Settings,
  ShieldAlert,
  Building2,
  LifeBuoy,
  X
} from 'lucide-react';

interface SidebarProps {
  mobileOpen?: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onClose }) => {
  const { user, isClient, isAdmin, isSuperAdmin } = useAuth();

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
      isActive
        ? 'bg-brand-600 text-white shadow-md shadow-brand-500/20'
        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
    }`;

  const handleLinkClick = () => {
    if (onClose) onClose();
  };

  return (
    <aside
      className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-navy-900 border-r border-slate-800 flex flex-col shrink-0 min-h-screen text-slate-200 transition-transform duration-300 ease-in-out ${
        mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'
      }`}
    >
      {/* Brand Header */}
      <div className="h-20 flex items-center justify-between gap-3 px-5 border-b border-slate-800/80 bg-navy-950/40">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-10 h-10 rounded-xl overflow-hidden bg-white p-1 flex items-center justify-center shrink-0 shadow-sm border border-slate-700/50">
            <img src="/brand/codesseven-logo.jpg" alt="CodesSeven" className="w-full h-full object-contain" />
          </div>
          <div className="overflow-hidden">
            <h1 className="text-sm font-extrabold tracking-tight text-white flex items-center gap-1.5 truncate">
              CodesSeven <span className="text-[10px] text-accent-cyan bg-cyan-950/60 px-1.5 py-0.5 rounded border border-cyan-800/40">CRM</span>
            </h1>
            <p className="text-[10px] text-slate-400 truncate">We Engineer Scalable Systems</p>
          </div>
        </div>

        {/* Mobile close button */}
        <button
          onClick={onClose}
          className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg lg:hidden transition"
          aria-label="Close Sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-6">
        {/* Client Portal Mode */}
        {isClient ? (
          <div>
            <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Client Portal</p>
            <nav className="space-y-1">
              <NavLink to="/portal" end className={navItemClass} onClick={handleLinkClick}>
                <LayoutDashboard className="w-4 h-4 text-accent-cyan" />
                <span>Portal Overview</span>
              </NavLink>
              <NavLink to="/portal/proposals" className={navItemClass} onClick={handleLinkClick}>
                <FileText className="w-4 h-4" />
                <span>My Proposals</span>
              </NavLink>
              <NavLink to="/portal/quotations" className={navItemClass} onClick={handleLinkClick}>
                <FileSpreadsheet className="w-4 h-4" />
                <span>My Quotations</span>
              </NavLink>
              <NavLink to="/portal/invoices" className={navItemClass} onClick={handleLinkClick}>
                <Receipt className="w-4 h-4" />
                <span>Invoices & Payments</span>
              </NavLink>
              <NavLink to="/portal/projects" className={navItemClass} onClick={handleLinkClick}>
                <FolderGit2 className="w-4 h-4" />
                <span>Project Progress</span>
              </NavLink>
              <NavLink to="/portal/support" className={navItemClass} onClick={handleLinkClick}>
                <LifeBuoy className="w-4 h-4" />
                <span>Support Tickets</span>
              </NavLink>
            </nav>
          </div>
        ) : (
          <>
            {/* Core Section */}
            <div>
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Core Workspace</p>
              <nav className="space-y-1">
                <NavLink to="/dashboard" className={navItemClass} onClick={handleLinkClick}>
                  <LayoutDashboard className="w-4 h-4 text-accent-cyan" />
                  <span>Dashboard</span>
                </NavLink>
                <NavLink to="/leads" className={navItemClass} onClick={handleLinkClick}>
                  <Users className="w-4 h-4" />
                  <span>Lead Management</span>
                </NavLink>
                <NavLink to="/clients" className={navItemClass} onClick={handleLinkClick}>
                  <Briefcase className="w-4 h-4" />
                  <span>Client Accounts</span>
                </NavLink>
                <NavLink to="/followups" className={navItemClass} onClick={handleLinkClick}>
                  <PhoneCall className="w-4 h-4" />
                  <span>Follow-ups & Alerts</span>
                </NavLink>
                <NavLink to="/tasks" className={navItemClass} onClick={handleLinkClick}>
                  <CheckSquare className="w-4 h-4" />
                  <span>Tasks & Activities</span>
                </NavLink>
              </nav>
            </div>

            {/* Sales & Document Automation */}
            <div>
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Documents & Deals</p>
              <nav className="space-y-1">
                <NavLink to="/proposals" className={navItemClass} onClick={handleLinkClick}>
                  <FileText className="w-4 h-4" />
                  <span>Proposal Generator</span>
                </NavLink>
                <NavLink to="/quotations" className={navItemClass} onClick={handleLinkClick}>
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Quotation Engine</span>
                </NavLink>
              </nav>
            </div>

            {/* Finance & Delivery */}
            <div>
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Finance & Projects</p>
              <nav className="space-y-1">
                <NavLink to="/invoices" className={navItemClass} onClick={handleLinkClick}>
                  <Receipt className="w-4 h-4" />
                  <span>Tax Invoices (GST)</span>
                </NavLink>
                <NavLink to="/payments" className={navItemClass} onClick={handleLinkClick}>
                  <CreditCard className="w-4 h-4" />
                  <span>Payments & Balance</span>
                </NavLink>
                <NavLink to="/projects" className={navItemClass} onClick={handleLinkClick}>
                  <FolderGit2 className="w-4 h-4" />
                  <span>Project Deliveries</span>
                </NavLink>
              </nav>
            </div>

            {/* Analytics & Reports */}
            <div>
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Analytics & Reports</p>
              <nav className="space-y-1">
                <NavLink to="/reports" className={navItemClass} onClick={handleLinkClick}>
                  <BarChart3 className="w-4 h-4" />
                  <span>Reports & Analytics</span>
                </NavLink>
              </nav>
            </div>

            {/* Administration */}
            {isAdmin && (
              <div>
                <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Management</p>
                <nav className="space-y-1">
                  <NavLink to="/employees" className={navItemClass} onClick={handleLinkClick}>
                    <Building2 className="w-4 h-4" />
                    <span>Employees & RBAC</span>
                  </NavLink>
                  <NavLink to="/catalog" className={navItemClass} onClick={handleLinkClick}>
                    <Layers className="w-4 h-4" />
                    <span>Industries & Services</span>
                  </NavLink>
                  <NavLink to="/audit-logs" className={navItemClass} onClick={handleLinkClick}>
                    <ShieldAlert className="w-4 h-4" />
                    <span>System Audit Logs</span>
                  </NavLink>
                  <NavLink to="/settings" className={navItemClass} onClick={handleLinkClick}>
                    <Settings className="w-4 h-4" />
                    <span>Settings & Backup</span>
                  </NavLink>
                </nav>
              </div>
            )}
          </>
        )}
      </div>

      {/* Footer System Status */}
      <div className="p-4 border-t border-slate-800 text-[10px] text-slate-400 bg-navy-950/60">
        <div className="flex items-center gap-2 mb-1">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="font-semibold text-slate-300">CodesSeven CRM Cloud</span>
        </div>
        <p>PostgreSQL 18 • Secure v1.0.0</p>
      </div>
    </aside>
  );
};
