import React, { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { downloadAuthenticatedPdf } from '../utils/exportUtils';
import { getFirstPermittedClientRoute } from '../utils/rbacRoutes';
import { AccessDeniedPage } from './AccessDeniedPage';
import {
  Download,
  CheckCircle2,
  Clock,
  LifeBuoy,
  ExternalLink,
  X,
  Paperclip,
  Send,
  FileCheck2,
  MessageSquare,
  UserCheck,
  KeyRound,
  Building2,
} from 'lucide-react';

type PortalTab =
  | 'OVERVIEW'
  | 'PROJECTS'
  | 'INVOICES'
  | 'PROPOSALS'
  | 'QUOTATIONS'
  | 'SUPPORT'
  | 'PROFILE';

function pathToTab(pathname: string): PortalTab {
  if (pathname.startsWith('/portal/proposals')) return 'PROPOSALS';
  if (pathname.startsWith('/portal/quotations')) return 'QUOTATIONS';
  if (pathname.startsWith('/portal/invoices')) return 'INVOICES';
  if (pathname.startsWith('/portal/projects')) return 'PROJECTS';
  if (pathname.startsWith('/portal/support')) return 'SUPPORT';
  if (pathname.startsWith('/portal/profile')) return 'PROFILE';
  return 'OVERVIEW';
}

function tabToPath(tab: PortalTab): string {
  switch (tab) {
    case 'PROPOSALS':
      return '/portal/proposals';
    case 'QUOTATIONS':
      return '/portal/quotations';
    case 'INVOICES':
      return '/portal/invoices';
    case 'PROJECTS':
      return '/portal/projects';
    case 'SUPPORT':
      return '/portal/support';
    case 'PROFILE':
      return '/portal/profile';
    default:
      return '/portal';
  }
}

export const ClientPortalPage: React.FC = () => {
  const {
    user,
    permissionsLoaded,
    hasClientPermission,
    getClientPermissionDecision,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [data, setData] = useState<any>({
    client: null,
    financialSummary: { totalBilled: 0, totalPaid: 0, totalOutstanding: 0 },
    proposals: [],
    quotations: [],
    invoices: [],
    payments: [],
    projects: [],
    tickets: [],
  });
  const [profileData, setProfileData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const activeTab = pathToTab(location.pathname);

  // Permissions for the 11 registered Client Portal modules
  const canOverview = hasClientPermission('PORTAL_OVERVIEW', 'view');
  const canViewProposals = hasClientPermission('PORTAL_PROPOSALS', 'view');
  const canDownloadProposalPdf = hasClientPermission('PORTAL_PROPOSALS', 'downloadPdf');
  const canRespondProposal =
    canViewProposals &&
    hasClientPermission('PORTAL_PROPOSALS', 'acceptReject') &&
    hasClientPermission('PORTAL_PROPOSAL_RESPONSE', 'acceptReject');

  const canViewQuotations = hasClientPermission('PORTAL_QUOTATIONS', 'view');
  const canDownloadQuotationPdf = hasClientPermission('PORTAL_QUOTATIONS', 'downloadPdf');
  const canApproveQuotation =
    canViewQuotations &&
    hasClientPermission('PORTAL_QUOTATIONS', 'approve') &&
    hasClientPermission('PORTAL_QUOTATION_APPROVAL', 'approve');
  const canRequestQuotationRevision =
    canViewQuotations &&
    hasClientPermission('PORTAL_QUOTATIONS', 'requestRevision') &&
    hasClientPermission('PORTAL_QUOTATION_APPROVAL', 'requestRevision');

  const canViewInvoices = hasClientPermission('PORTAL_INVOICES_PAYMENTS', 'viewOwnInvoices');
  const canDownloadInvoices = hasClientPermission('PORTAL_INVOICES_PAYMENTS', 'downloadInvoices');
  const canViewReceipts = hasClientPermission('PORTAL_INVOICES_PAYMENTS', 'viewPaymentReceipts');
  const canSubmitUtr =
    canViewInvoices &&
    hasClientPermission('PORTAL_INVOICES_PAYMENTS', 'submitUtr') &&
    hasClientPermission('PORTAL_PAYMENT_SUBMISSION', 'submitUtr');

  const canViewProjects = hasClientPermission('PORTAL_PROJECTS', 'viewOwnProjects');
  const canViewMilestones = canViewProjects && hasClientPermission('PORTAL_PROJECTS', 'viewMilestones');
  const canDownloadDeliverables =
    canViewProjects &&
    hasClientPermission('PORTAL_PROJECTS', 'downloadDeliverables') &&
    hasClientPermission('PORTAL_DELIVERABLES', 'downloadDeliverables');
  const canSubmitFeedback = canViewProjects && hasClientPermission('PORTAL_PROJECTS', 'submitFeedback');

  const canViewTickets = hasClientPermission('PORTAL_SUPPORT_TICKETS', 'viewOwnTickets');
  const canCreateTickets = hasClientPermission('PORTAL_SUPPORT_TICKETS', 'createTickets');
  const canReplyTickets = hasClientPermission('PORTAL_SUPPORT_TICKETS', 'replyTickets');
  const canUploadAttachments = hasClientPermission('PORTAL_SUPPORT_TICKETS', 'uploadAttachments');

  const canViewProfile = hasClientPermission('PORTAL_PROFILE', 'viewProfile');
  const canEditContact = canViewProfile && hasClientPermission('PORTAL_PROFILE', 'editContactDetails');
  const canChangePassword = hasClientPermission('PORTAL_PROFILE', 'changePassword');
  const legalGstDecision = getClientPermissionDecision('PORTAL_PROFILE', 'changeLegalGstInfo');

  // Support Ticket Modal
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDescription, setTicketDescription] = useState('');
  const [ticketPriority, setTicketPriority] = useState('MEDIUM');
  const [ticketFiles, setTicketFiles] = useState<FileList | null>(null);

  // Ticket Reply State
  const [replyTexts, setReplyTexts] = useState<Record<string, string>>({});
  const [replyFiles, setReplyFiles] = useState<Record<string, FileList | null>>({});

  // UTR Submission Modal
  const [utrModalInvoice, setUtrModalInvoice] = useState<any | null>(null);
  const [utrAmount, setUtrAmount] = useState('');
  const [utrNumber, setUtrNumber] = useState('');
  const [utrMethod, setUtrMethod] = useState('BANK_TRANSFER');
  const [utrNotes, setUtrNotes] = useState('');

  // Project Feedback State
  const [feedbackInputs, setFeedbackInputs] = useState<Record<string, string>>({});

  // Profile Forms State
  const [contactForm, setContactForm] = useState({
    contactPerson: '',
    designation: '',
    phone: '',
    whatsappNumber: '',
    alternatePhone: '',
    website: '',
    shippingAddress: '',
    preferredPaymentMode: '',
  });
  const [legalForm, setLegalForm] = useState({
    companyName: '',
    gstin: '',
    panNumber: '',
    billingAddress: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
    reason: '',
  });
  const [passwordForm, setPasswordForm] = useState({
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const fetchPortalData = useCallback(async () => {
    if (!permissionsLoaded || !user) return;
    setLoading(true);
    try {
      if (canOverview) {
        const res = await api.get('/portal/dashboard');
        const dash = res.data?.data || {};
        setData({
          client: dash.client || null,
          financialSummary: dash.financialSummary || {
            totalBilled: 0,
            totalPaid: 0,
            totalOutstanding: 0,
          },
          proposals: dash.proposals || [],
          quotations: dash.quotations || [],
          invoices: dash.invoices || [],
          payments: dash.payments || [],
          projects: dash.projects || [],
          tickets: dash.tickets || [],
        });
      } else {
        const [propRes, quoRes, invRes, payRes, projRes, tckRes] = await Promise.all([
          canViewProposals ? api.get('/portal/proposals').catch(() => null) : Promise.resolve(null),
          canViewQuotations ? api.get('/portal/quotations').catch(() => null) : Promise.resolve(null),
          canViewInvoices ? api.get('/portal/invoices').catch(() => null) : Promise.resolve(null),
          canViewReceipts ? api.get('/portal/payments').catch(() => null) : Promise.resolve(null),
          canViewProjects ? api.get('/portal/projects').catch(() => null) : Promise.resolve(null),
          canViewTickets ? api.get('/portal/tickets').catch(() => null) : Promise.resolve(null),
        ]);
        const invList = invRes?.data?.data || [];
        const totalBilled = invList.reduce((acc: number, inv: any) => acc + Number(inv.totalAmount || 0), 0);
        const totalPaid = invList.reduce((acc: number, inv: any) => acc + Number(inv.paidAmount || 0), 0);
        const totalOutstanding = invList.reduce((acc: number, inv: any) => acc + Number(inv.balanceAmount || 0), 0);

        setData({
          client: {
            clientId: '',
            companyName: user.name,
            contactPerson: user.name,
            email: user.email,
          },
          financialSummary: { totalBilled, totalPaid, totalOutstanding },
          proposals: propRes?.data?.data || [],
          quotations: quoRes?.data?.data || [],
          invoices: invList,
          payments: payRes?.data?.data || [],
          projects: projRes?.data?.data || [],
          tickets: tckRes?.data?.data || [],
        });
      }

      if (canViewProfile) {
        const profRes = await api.get('/portal/profile').catch(() => null);
        const profPayload = profRes?.data?.data;
        if (profPayload?.profile) {
          setProfileData(profPayload);
          const p = profPayload.profile;
          setContactForm({
            contactPerson: p.contactPerson || '',
            designation: p.designation || '',
            phone: p.phone || '',
            whatsappNumber: p.whatsappNumber || '',
            alternatePhone: p.alternatePhone || '',
            website: p.website || '',
            shippingAddress: p.shippingAddress || '',
            preferredPaymentMode: p.preferredPaymentMode || '',
          });
          setLegalForm({
            companyName: p.companyName || '',
            gstin: p.gstin || '',
            panNumber: p.panNumber || '',
            billingAddress: p.billingAddress || '',
            city: p.city || '',
            state: p.state || '',
            postalCode: p.postalCode || '',
            country: p.country || 'India',
            reason: '',
          });
          setData((prev: any) => ({
            ...prev,
            client: prev.client?.companyName ? prev.client : p,
          }));
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [
    permissionsLoaded,
    user,
    canOverview,
    canViewProposals,
    canViewQuotations,
    canViewInvoices,
    canViewReceipts,
    canViewProjects,
    canViewTickets,
    canViewProfile,
  ]);

  useEffect(() => {
    fetchPortalData();
  }, [fetchPortalData]);

  // If landing on /portal when Overview is disabled, redirect to first permitted portal module
  useEffect(() => {
    if (!permissionsLoaded || !user) return;
    if (location.pathname === '/portal' && !canOverview) {
      const fallback = getFirstPermittedClientRoute(hasClientPermission);
      if (fallback && fallback !== '/portal') {
        navigate(fallback, { replace: true });
      }
    }
  }, [permissionsLoaded, user, location.pathname, canOverview, hasClientPermission, navigate]);

  const switchTab = (tab: PortalTab) => {
    navigate(tabToPath(tab));
  };

  // Determine whether the active route/tab is permitted
  const isRoutePermitted = (() => {
    switch (activeTab) {
      case 'OVERVIEW':
        return canOverview;
      case 'PROPOSALS':
        return canViewProposals;
      case 'QUOTATIONS':
        return canViewQuotations;
      case 'INVOICES':
        return canViewInvoices || canViewReceipts;
      case 'PROJECTS':
        return canViewProjects;
      case 'SUPPORT':
        return canViewTickets;
      case 'PROFILE':
        return canViewProfile;
      default:
        return false;
    }
  })();

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const formData = new FormData();
      formData.append('subject', ticketSubject);
      formData.append('description', ticketDescription);
      formData.append('priority', ticketPriority);
      if (canUploadAttachments && ticketFiles) {
        Array.from(ticketFiles).forEach((f) => formData.append('files', f));
      }
      await api.post('/portal/tickets', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      alert('Support ticket submitted! CodesSeven engineering team has been notified.');
      setIsTicketModalOpen(false);
      setTicketSubject('');
      setTicketDescription('');
      setTicketFiles(null);
      fetchPortalData();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to submit ticket');
    }
  };

  const handleReplyTicket = async (ticketId: string) => {
    const msg = (replyTexts[ticketId] || '').trim();
    if (!msg) return;
    try {
      const formData = new FormData();
      formData.append('message', msg);
      const files = replyFiles[ticketId];
      if (canUploadAttachments && files) {
        Array.from(files).forEach((f) => formData.append('files', f));
      }
      await api.post(`/portal/tickets/${ticketId}/replies`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setReplyTexts((prev) => ({ ...prev, [ticketId]: '' }));
      setReplyFiles((prev) => ({ ...prev, [ticketId]: null }));
      fetchPortalData();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to post reply');
    }
  };

  const handleProposalRespond = async (id: string, action: 'ACCEPT' | 'REJECT') => {
    let comments = '';
    if (action === 'REJECT') {
      const reason = window.prompt('Optional reason for declining this proposal:') || '';
      comments = reason;
    }
    try {
      const res = await api.post(`/portal/proposals/${id}/respond`, { action, comments });
      alert(res.data?.message || 'Response recorded');
      fetchPortalData();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to submit proposal response');
    }
  };

  const handleQuotationApprove = async (id: string) => {
    try {
      const res = await api.post(`/portal/quotations/${id}/approve`, {});
      alert(res.data?.message || 'Quotation approved');
      fetchPortalData();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to approve quotation');
    }
  };

  const handleQuotationRevision = async (id: string) => {
    const comments = window.prompt('Enter requested quotation revision details:');
    if (!comments || !comments.trim()) return;
    try {
      const res = await api.post(`/portal/quotations/${id}/request-revision`, {
        comments: comments.trim(),
      });
      alert(res.data?.message || 'Revision requested');
      fetchPortalData();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to request revision');
    }
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!utrModalInvoice) return;
    try {
      const res = await api.post(`/portal/invoices/${utrModalInvoice.id}/submit-utr`, {
        amount: Number(utrAmount),
        utrNumber,
        method: utrMethod,
        notes: utrNotes,
      });
      alert(res.data?.message || 'UTR payment confirmation submitted');
      setUtrModalInvoice(null);
      setUtrAmount('');
      setUtrNumber('');
      setUtrNotes('');
      fetchPortalData();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to submit UTR');
    }
  };

  const handleSubmitFeedback = async (projectId: string) => {
    const feedback = (feedbackInputs[projectId] || '').trim();
    if (!feedback) return;
    try {
      const res = await api.post(`/portal/projects/${projectId}/feedback`, { feedback });
      alert(res.data?.message || 'Feedback submitted');
      setFeedbackInputs((prev) => ({ ...prev, [projectId]: '' }));
      fetchPortalData();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to submit feedback');
    }
  };

  const handleSaveContactProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.put('/portal/profile', contactForm);
      alert(res.data?.message || 'Contact details updated');
      fetchPortalData();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to update contact details');
    }
  };

  const handleSubmitLegalChange = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/portal/profile/legal-info-request', legalForm);
      alert(res.data?.message || 'Legal/GST change submitted');
      fetchPortalData();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to submit legal/GST update');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      alert('New password and confirmation do not match.');
      return;
    }
    try {
      const res = await api.post('/portal/profile/change-password', {
        oldPassword: passwordForm.oldPassword,
        newPassword: passwordForm.newPassword,
      });
      alert(res.data?.message || 'Password updated successfully');
      setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to update password');
    }
  };

  if (!permissionsLoaded || loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
          <p className="text-xs text-slate-500 font-semibold">Loading Client Portal Workspace...</p>
        </div>
      </div>
    );
  }

  if (!isRoutePermitted) {
    return (
      <AccessDeniedPage
        title="403 — Portal Module Restricted"
        message="This Client Portal module is currently disabled or restricted for your account. Please contact your Super Admin."
      />
    );
  }

  const fin = data?.financialSummary || {};

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-navy-900 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden border border-slate-800">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider bg-accent-cyan/20 text-accent-cyan px-2.5 py-0.5 rounded-full border border-accent-cyan/30">
                CodesSeven Client Portal
              </span>
              {data?.client?.clientId && (
                <span className="text-slate-400 text-xs">• Account #{data?.client?.clientId}</span>
              )}
            </div>
            <h1 className="text-2xl font-black tracking-tight">
              {data?.client?.companyName || user?.name}
            </h1>
            <p className="text-xs text-slate-300 mt-1">
              Authorized Representative: {data?.client?.contactPerson || user?.name} ({data?.client?.email || user?.email})
            </p>
          </div>

          {canCreateTickets && (
            <button
              onClick={() => setIsTicketModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-accent-cyan hover:bg-cyan-400 text-navy-950 text-xs font-bold rounded-xl shadow-lg transition"
            >
              <LifeBuoy className="w-4 h-4" />
              <span>Submit Support Request</span>
            </button>
          )}
        </div>
      </div>

      {/* Financial Health Summary Cards */}
      {(canOverview || canViewInvoices) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 font-semibold">Total Invoiced Services</p>
            <p className="text-xl font-black text-slate-900 mt-1 font-mono">
              ₹{Number(fin.totalBilled || 0).toLocaleString('en-IN')}
            </p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 font-semibold">Settled Payments</p>
            <p className="text-xl font-black text-emerald-600 mt-1 font-mono">
              ₹{Number(fin.totalPaid || 0).toLocaleString('en-IN')}
            </p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 font-semibold">Outstanding Balance</p>
            <p className="text-xl font-black text-rose-600 mt-1 font-mono">
              ₹{Number(fin.totalOutstanding || 0).toLocaleString('en-IN')}
            </p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap border-b border-slate-200 gap-6 text-xs font-bold text-slate-500">
        {canOverview && (
          <button
            onClick={() => switchTab('OVERVIEW')}
            className={`pb-3 border-b-2 transition ${activeTab === 'OVERVIEW' ? 'border-brand-600 text-brand-600' : 'border-transparent hover:text-slate-800'}`}
          >
            Active Deliveries & Projects ({data?.projects?.length || 0})
          </button>
        )}
        {canViewProjects && (
          <button
            onClick={() => switchTab('PROJECTS')}
            className={`pb-3 border-b-2 transition ${activeTab === 'PROJECTS' ? 'border-brand-600 text-brand-600' : 'border-transparent hover:text-slate-800'}`}
          >
            Project Progress ({data?.projects?.length || 0})
          </button>
        )}
        {(canViewInvoices || canViewReceipts) && (
          <button
            onClick={() => switchTab('INVOICES')}
            className={`pb-3 border-b-2 transition ${activeTab === 'INVOICES' ? 'border-brand-600 text-brand-600' : 'border-transparent hover:text-slate-800'}`}
          >
            Invoices & Receipts ({data?.invoices?.length || 0})
          </button>
        )}
        {canViewProposals && (
          <button
            onClick={() => switchTab('PROPOSALS')}
            className={`pb-3 border-b-2 transition ${activeTab === 'PROPOSALS' ? 'border-brand-600 text-brand-600' : 'border-transparent hover:text-slate-800'}`}
          >
            My Proposals ({data?.proposals?.length || 0})
          </button>
        )}
        {canViewQuotations && (
          <button
            onClick={() => switchTab('QUOTATIONS')}
            className={`pb-3 border-b-2 transition ${activeTab === 'QUOTATIONS' ? 'border-brand-600 text-brand-600' : 'border-transparent hover:text-slate-800'}`}
          >
            My Quotations ({data?.quotations?.length || 0})
          </button>
        )}
        {canViewTickets && (
          <button
            onClick={() => switchTab('SUPPORT')}
            className={`pb-3 border-b-2 transition ${activeTab === 'SUPPORT' ? 'border-brand-600 text-brand-600' : 'border-transparent hover:text-slate-800'}`}
          >
            Support Tickets ({data?.tickets?.length || 0})
          </button>
        )}
        {canViewProfile && (
          <button
            onClick={() => switchTab('PROFILE')}
            className={`pb-3 border-b-2 transition ${activeTab === 'PROFILE' ? 'border-brand-600 text-brand-600' : 'border-transparent hover:text-slate-800'}`}
          >
            My Profile
          </button>
        )}
      </div>

      {/* Tab: Deliveries & Projects (OVERVIEW or PROJECTS) */}
      {(activeTab === 'OVERVIEW' || activeTab === 'PROJECTS') && (
        <div className="space-y-4">
          {!canViewProjects ? (
            <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-xs text-slate-400">
              Project Progress viewing is currently disabled for your account.
            </div>
          ) : data?.projects?.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-xs text-slate-400">
              No active projects underway at this time.
            </div>
          ) : (
            data?.projects?.map((proj: any) => (
              <div key={proj.id} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded border border-brand-200">
                      {proj.projectId}
                    </span>
                    <h3 className="text-base font-extrabold text-slate-900 mt-1">{proj.title}</h3>
                  </div>
                  <div className="text-right">
                    <span className="text-lg font-black text-brand-600">{proj.progressPercent}%</span>
                    <span className="text-[10px] text-slate-400 block font-semibold">Delivery Progress</span>
                  </div>
                </div>

                <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                  <div className="bg-brand-600 h-2.5 rounded-full" style={{ width: `${proj.progressPercent}%` }}></div>
                </div>

                {/* Milestones Sprint Tracking */}
                {canViewMilestones && proj.milestones && proj.milestones.length > 0 && (
                  <div className="pt-3 border-t border-slate-100">
                    <p className="text-[11px] font-black text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-brand-600" />
                      <span>Sprint Milestones & Delivery Schedule ({proj.milestones.filter((m: any) => m.status === 'COMPLETED').length}/{proj.milestones.length} Completed)</span>
                    </p>
                    <div className="space-y-2">
                      {proj.milestones.map((ms: any) => (
                        <div key={ms.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2.5">
                            {ms.status === 'COMPLETED' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : ms.status === 'IN_PROGRESS' ? (
                              <div className="w-4 h-4 rounded-full border-2 border-brand-500 border-t-transparent animate-spin shrink-0"></div>
                            ) : (
                              <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <div>
                              <p className="font-bold text-slate-800">{ms.title}</p>
                              {ms.dueDate && (
                                <p className="text-[10px] text-slate-500 font-mono">Target: {new Date(ms.dueDate).toLocaleDateString()}</p>
                              )}
                            </div>
                          </div>
                          <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${
                            ms.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' :
                            ms.status === 'IN_PROGRESS' ? 'bg-brand-100 text-brand-800 border border-brand-200 animate-pulse' :
                            'bg-slate-200 text-slate-700'
                          }`}>
                            {ms.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Approved Deliverables Download */}
                {canDownloadDeliverables && proj.documents && proj.documents.length > 0 && (
                  <div className="pt-3 border-t border-slate-100">
                    <p className="text-[11px] font-black text-slate-800 uppercase tracking-wider mb-2">
                      Approved Deliverables ({proj.documents.length})
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {proj.documents.map((doc: any) => (
                        <div key={doc.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800 truncate">{doc.title || doc.fileName}</p>
                            <p className="text-[10px] text-slate-500">{doc.category}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              downloadAuthenticatedPdf(
                                `/portal/projects/${proj.id}/deliverables/${doc.id}/download`,
                                doc.fileName || 'deliverable',
                                'get'
                              ).catch((err) => alert(err?.message || 'Download failed'))
                            }
                            className="p-1.5 text-brand-600 hover:bg-brand-50 border border-brand-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Submit Project Feedback */}
                {canSubmitFeedback && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={feedbackInputs[proj.id] || ''}
                        onChange={(e) =>
                          setFeedbackInputs((prev) => ({ ...prev, [proj.id]: e.target.value }))
                        }
                        placeholder="Share feedback or approval remarks on this project..."
                        className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleSubmitFeedback(proj.id)}
                        className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg inline-flex items-center gap-1"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Submit Feedback</span>
                      </button>
                    </div>
                    {proj.activities && proj.activities.length > 0 && (
                      <div className="space-y-1">
                        {proj.activities.slice(0, 3).map((act: any) => (
                          <p key={act.id} className="text-[11px] text-slate-500">
                            • <span className="font-semibold text-slate-700">{act.details}</span>{' '}
                            <span className="text-[10px]">({new Date(act.createdAt).toLocaleDateString()})</span>
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {(proj.stagingUrl || proj.liveUrl) && (
                  <div className="flex items-center gap-4 pt-2 text-xs">
                    {proj.stagingUrl && (
                      <a href={proj.stagingUrl} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline flex items-center gap-1 font-semibold">
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Staging Environment</span>
                      </a>
                    )}
                    {proj.liveUrl && (
                      <a href={proj.liveUrl} target="_blank" rel="noreferrer" className="text-emerald-600 hover:underline flex items-center gap-1 font-semibold">
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Live Production System</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab: Invoices & Payment Receipts */}
      {activeTab === 'INVOICES' && (
        <div className="space-y-6">
          {canViewInvoices && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-extrabold text-[10px] uppercase">
                  <tr>
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4">Total Amount</th>
                    <th className="py-3 px-4">Paid</th>
                    <th className="py-3 px-4">Balance</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data?.invoices?.map((inv: any) => (
                    <tr key={inv.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-4 font-mono font-bold text-brand-700">{inv.invoiceId}</td>
                      <td className="py-3 px-4">{new Date(inv.invoiceDate).toLocaleDateString()}</td>
                      <td className="py-3 px-4">{new Date(inv.dueDate).toLocaleDateString()}</td>
                      <td className="py-3 px-4 font-bold">₹{Number(inv.totalAmount).toLocaleString('en-IN')}</td>
                      <td className="py-3 px-4 font-semibold text-emerald-600">₹{Number(inv.paidAmount).toLocaleString('en-IN')}</td>
                      <td className="py-3 px-4 font-bold text-rose-600">₹{Number(inv.balanceAmount).toLocaleString('en-IN')}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        {canSubmitUtr && Number(inv.balanceAmount || 0) > 0 && (
                          <button
                            onClick={() => {
                              setUtrModalInvoice(inv);
                              setUtrAmount(String(inv.balanceAmount));
                              setUtrNumber('');
                              setUtrNotes('');
                            }}
                            className="p-1.5 text-emerald-700 hover:bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            <span>Submit UTR</span>
                          </button>
                        )}
                        {canDownloadInvoices && (
                          <button
                            onClick={async () => {
                              try {
                                await downloadAuthenticatedPdf(
                                  `/portal/invoices/${inv.id}/generate-pdf`,
                                  `${inv.invoiceId}.pdf`,
                                  'post'
                                );
                              } catch (err: any) {
                                alert(err?.message || 'Failed to download invoice PDF');
                              }
                            }}
                            className="p-1.5 text-brand-600 hover:bg-brand-50 border border-brand-200 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {canViewReceipts && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Payment Receipts & Confirmations ({data?.payments?.length || 0})
                </h3>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-500 font-extrabold text-[10px] uppercase">
                  <tr>
                    <th className="py-2.5 px-4">Receipt #</th>
                    <th className="py-2.5 px-4">Invoice #</th>
                    <th className="py-2.5 px-4">Amount</th>
                    <th className="py-2.5 px-4">UTR / Ref</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Receipt PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data?.payments?.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        No payment receipts recorded yet.
                      </td>
                    </tr>
                  ) : (
                    data?.payments?.map((pay: any) => (
                      <tr key={pay.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-2.5 px-4 font-mono font-bold text-brand-700">{pay.paymentId}</td>
                        <td className="py-2.5 px-4 font-mono">{pay.invoice?.invoiceId || '-'}</td>
                        <td className="py-2.5 px-4 font-bold">₹{Number(pay.amount).toLocaleString('en-IN')}</td>
                        <td className="py-2.5 px-4 font-mono">{pay.utrNumber || pay.referenceNumber || '-'}</td>
                        <td className="py-2.5 px-4">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                            {pay.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            onClick={() =>
                              downloadAuthenticatedPdf(
                                `/portal/payments/${pay.id}/generate-pdf`,
                                `${pay.paymentId}.pdf`,
                                'post'
                              ).catch((err) => alert(err?.message || 'Failed to download receipt'))
                            }
                            className="p-1.5 text-brand-600 hover:bg-brand-50 border border-brand-200 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Receipt</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Proposals */}
      {activeTab === 'PROPOSALS' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-extrabold text-[10px] uppercase">
              <tr>
                <th className="py-3 px-4">Ref #</th>
                <th className="py-3 px-4">Title</th>
                <th className="py-3 px-4">Total Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data?.proposals?.map((p: any) => (
                <tr key={p.id} className="hover:bg-slate-50/80 transition">
                  <td className="py-3 px-4 font-mono font-bold text-brand-700">{p.proposalId}</td>
                  <td className="py-3 px-4 font-bold text-slate-900">{p.title}</td>
                  <td className="py-3 px-4 font-bold">₹{Number(p.totalAmount).toLocaleString('en-IN')}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {p.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right space-x-2">
                    {canRespondProposal && p.status === 'SENT' && (
                      <>
                        <button
                          onClick={() => handleProposalRespond(p.id, 'ACCEPT')}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold"
                        >
                          Accept
                        </button>
                        <button
                          onClick={() => handleProposalRespond(p.id, 'REJECT')}
                          className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {canDownloadProposalPdf && (
                      <button
                        onClick={async () => {
                          try {
                            await downloadAuthenticatedPdf(
                              `/portal/proposals/${p.id}/generate-pdf`,
                              `${p.proposalId}.pdf`,
                              'post'
                            );
                          } catch (err: any) {
                            alert(err?.message || 'Failed to download proposal PDF');
                          }
                        }}
                        className="p-1.5 text-brand-600 hover:bg-brand-50 border border-brand-200 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab: Quotations */}
      {activeTab === 'QUOTATIONS' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-extrabold text-[10px] uppercase">
              <tr>
                <th className="py-3 px-4">Quote #</th>
                <th className="py-3 px-4">Title</th>
                <th className="py-3 px-4">Total Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data?.quotations?.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    No quotations available for your account.
                  </td>
                </tr>
              ) : (
                data?.quotations?.map((q: any) => (
                  <tr key={q.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4 font-mono font-bold text-brand-700">{q.quotationId}</td>
                    <td className="py-3 px-4 font-bold text-slate-900">{q.title}</td>
                    <td className="py-3 px-4 font-bold">₹{Number(q.totalAmount).toLocaleString('en-IN')}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {q.status} {q.approvalStatus === 'MODIFICATION_REQUESTED' ? '• Revision Requested' : ''}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      {canApproveQuotation && q.status !== 'ACCEPTED' && (
                        <button
                          onClick={() => handleQuotationApprove(q.id)}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold"
                        >
                          Approve
                        </button>
                      )}
                      {canRequestQuotationRevision && q.status !== 'ACCEPTED' && (
                        <button
                          onClick={() => handleQuotationRevision(q.id)}
                          className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-bold"
                        >
                          Request Revision
                        </button>
                      )}
                      {canDownloadQuotationPdf && (
                        <button
                          onClick={() =>
                            downloadAuthenticatedPdf(
                              `/portal/quotations/${q.id}/generate-pdf`,
                              `${q.quotationId}.pdf`,
                              'post'
                            ).catch((err) => alert(err?.message || 'Failed to download quotation PDF'))
                          }
                          className="p-1.5 text-brand-600 hover:bg-brand-50 border border-brand-200 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab: Support */}
      {activeTab === 'SUPPORT' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Submitted Support Requests</h3>
            {canCreateTickets && (
              <button
                onClick={() => setIsTicketModalOpen(true)}
                className="px-3.5 py-1.5 bg-brand-600 text-white rounded-lg text-xs font-bold"
              >
                New Ticket
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {data?.tickets?.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">No support tickets logged. Click "New Ticket" to request technical assistance.</p>
            ) : (
              data?.tickets?.map((t: any) => (
                <div key={t.id} className="py-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-mono text-brand-700 font-bold mr-2">{t.ticketId}</span>
                      <span className="font-bold text-slate-900">{t.subject}</span>
                      <p className="text-[11px] text-slate-500 mt-0.5">{t.description}</p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700">
                      {t.status}
                    </span>
                  </div>

                  {t.attachments && t.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {t.attachments.map((att: any) => (
                        <button
                          key={att.id}
                          type="button"
                          onClick={() =>
                            downloadAuthenticatedPdf(
                              `/portal/tickets/${t.id}/attachments/${att.id}`,
                              att.originalName,
                              'get'
                            ).catch((err) => alert(err?.message || 'Failed to download attachment'))
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[11px] font-semibold text-slate-700"
                        >
                          <Paperclip className="w-3 h-3" />
                          <span>{att.originalName}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {t.replies && t.replies.length > 0 && (
                    <div className="pl-4 border-l-2 border-slate-200 space-y-2">
                      {t.replies.map((r: any) => (
                        <div key={r.id} className="bg-slate-50 rounded-lg p-2.5">
                          <p className="text-[11px] font-bold text-slate-800">
                            {r.user?.name || 'Support'}{' '}
                            <span className="text-[10px] font-normal text-slate-400">
                              • {new Date(r.createdAt).toLocaleString()}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-600 mt-0.5">{r.message}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {canReplyTickets && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={replyTexts[t.id] || ''}
                        onChange={(e) => setReplyTexts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                        placeholder="Write a reply..."
                        className="flex-1 min-w-[200px] px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                      />
                      {canUploadAttachments && (
                        <input
                          type="file"
                          multiple
                          onChange={(e) =>
                            setReplyFiles((prev) => ({ ...prev, [t.id]: e.target.files }))
                          }
                          className="text-[11px] text-slate-500"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => handleReplyTicket(t.id)}
                        className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Send className="w-3 h-3" />
                        <span>Reply</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab: My Profile */}
      {activeTab === 'PROFILE' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Permitted Contact Details */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <UserCheck className="w-4 h-4 text-brand-600" />
              <h3 className="text-sm font-extrabold text-slate-900">Contact Details</h3>
            </div>

            <form onSubmit={handleSaveContactProfile} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Contact Person</label>
                  <input
                    type="text"
                    disabled={!canEditContact}
                    value={contactForm.contactPerson}
                    onChange={(e) => setContactForm({ ...contactForm, contactPerson: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Designation</label>
                  <input
                    type="text"
                    disabled={!canEditContact}
                    value={contactForm.designation}
                    onChange={(e) => setContactForm({ ...contactForm, designation: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    disabled={!canEditContact}
                    value={contactForm.phone}
                    onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">WhatsApp</label>
                  <input
                    type="text"
                    disabled={!canEditContact}
                    value={contactForm.whatsappNumber}
                    onChange={(e) => setContactForm({ ...contactForm, whatsappNumber: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Shipping Address</label>
                <input
                  type="text"
                  disabled={!canEditContact}
                  value={contactForm.shippingAddress}
                  onChange={(e) => setContactForm({ ...contactForm, shippingAddress: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-lg disabled:bg-slate-50"
                />
              </div>

              {canEditContact && (
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-lg"
                >
                  Save Contact Details
                </button>
              )}
            </form>
          </div>

          {/* Change Password */}
          {canChangePassword && (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <KeyRound className="w-4 h-4 text-brand-600" />
                <h3 className="text-sm font-extrabold text-slate-900">Change Portal Password</h3>
              </div>

              <form onSubmit={handleChangePassword} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Current Password</label>
                  <input
                    type="password"
                    required
                    value={passwordForm.oldPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, oldPassword: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">New Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={passwordForm.newPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Confirm New Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-navy-900 hover:bg-slate-800 text-white font-bold rounded-lg"
                >
                  Update Password
                </button>
              </form>
            </div>
          )}

          {/* GST & Legal Company Information */}
          <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-brand-600" />
                <h3 className="text-sm font-extrabold text-slate-900">
                  GST &amp; Legal Company Information
                </h3>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                {legalGstDecision === 'REQUIRE_ADMIN_APPROVAL'
                  ? 'Requires Admin Approval'
                  : legalGstDecision === 'ALLOW'
                  ? 'Direct Update Allowed'
                  : 'Locked (Read Only)'}
              </span>
            </div>

            <form onSubmit={handleSubmitLegalChange} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Legal Company Name</label>
                  <input
                    type="text"
                    disabled={legalGstDecision === 'DENY'}
                    value={legalForm.companyName}
                    onChange={(e) => setLegalForm({ ...legalForm, companyName: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">GSTIN</label>
                  <input
                    type="text"
                    disabled={legalGstDecision === 'DENY'}
                    value={legalForm.gstin}
                    onChange={(e) => setLegalForm({ ...legalForm, gstin: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">PAN Number</label>
                  <input
                    type="text"
                    disabled={legalGstDecision === 'DENY'}
                    value={legalForm.panNumber}
                    onChange={(e) => setLegalForm({ ...legalForm, panNumber: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Billing Address</label>
                  <input
                    type="text"
                    disabled={legalGstDecision === 'DENY'}
                    value={legalForm.billingAddress}
                    onChange={(e) => setLegalForm({ ...legalForm, billingAddress: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reason for Change</label>
                  <input
                    type="text"
                    disabled={legalGstDecision === 'DENY'}
                    value={legalForm.reason}
                    onChange={(e) => setLegalForm({ ...legalForm, reason: e.target.value })}
                    placeholder="e.g. New GST registration"
                    className="w-full p-2 border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
              </div>

              {legalGstDecision !== 'DENY' && (
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-lg"
                >
                  {legalGstDecision === 'REQUIRE_ADMIN_APPROVAL'
                    ? 'Submit GST / Legal Change Request'
                    : 'Update GST / Legal Information'}
                </button>
              )}
            </form>

            {profileData?.changeRequests && profileData.changeRequests.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                <p className="font-bold text-slate-700">Recent Legal/GST Change Requests</p>
                {profileData.changeRequests.map((reqItem: any) => (
                  <div key={reqItem.id} className="p-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <span className="font-mono text-[11px] text-slate-700">
                      {JSON.stringify(reqItem.requestedChanges)}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      {reqItem.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Support Ticket Modal */}
      {isTicketModalOpen && canCreateTickets && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-extrabold text-slate-900 mb-1">Open Technical Support Ticket</h3>
            <p className="text-xs text-slate-500 mb-4">CodesSeven engineering response SLA: within 4 hours</p>

            <form onSubmit={handleCreateTicket} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Subject Title *</label>
                <input
                  type="text"
                  required
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder="e.g. Need assistance with payment gateway webhook"
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
                <select
                  value={ticketPriority}
                  onChange={(e) => setTicketPriority(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                >
                  <option value="LOW">Low - General Inquiry</option>
                  <option value="MEDIUM">Medium - Operational Assistance</option>
                  <option value="HIGH">High - Urgent Issue</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Detailed Description *</label>
                <textarea
                  rows={4}
                  required
                  value={ticketDescription}
                  onChange={(e) => setTicketDescription(e.target.value)}
                  placeholder="Describe your question or technical issue..."
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                ></textarea>
              </div>

              {canUploadAttachments && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Attachments (Optional)</label>
                  <input
                    type="file"
                    multiple
                    onChange={(e) => setTicketFiles(e.target.files)}
                    className="w-full text-xs text-slate-600"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={() => setIsTicketModalOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Submit Ticket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UTR Submission Modal */}
      {utrModalInvoice && canSubmitUtr && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Submit UTR / Payment Confirmation
              </h3>
              <button
                type="button"
                onClick={() => setUtrModalInvoice(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Invoice <strong className="font-mono">{utrModalInvoice.invoiceId}</strong> • Remaining Balance: ₹
              {Number(utrModalInvoice.balanceAmount).toLocaleString('en-IN')}
            </p>

            <form onSubmit={handleSubmitUtr} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Amount Paid (INR) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={utrAmount}
                  onChange={(e) => setUtrAmount(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Payment Method *</label>
                <select
                  value={utrMethod}
                  onChange={(e) => setUtrMethod(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded-lg"
                >
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="NEFT_RTGS">NEFT / RTGS</option>
                  <option value="UPI">UPI</option>
                  <option value="ONLINE_GATEWAY">Online Gateway</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">UTR / Transaction Reference *</label>
                <input
                  type="text"
                  required
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                  placeholder="e.g. HDFC20261208123456"
                  className="w-full p-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Remarks (Optional)</label>
                <input
                  type="text"
                  value={utrNotes}
                  onChange={(e) => setUtrNotes(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUtrModalInvoice(null)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg"
                >
                  Submit UTR Confirmation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
