import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Proposal, Client, Lead } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  FileText,
  Plus,
  Download,
  Send,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink,
  MessageSquare,
  Mail,
  ShieldCheck,
  X,
  FileCheck2,
  FileDown
} from 'lucide-react';

export const ProposalsPage: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);

  // New Proposal Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    leadId: '',
    clientId: '',
    templateId: '',
    scopeOfWork: '',
    features: '',
    deliverables: '',
    timeline: '14 - 21 Business Days',
    termsAndConditions: '',
    totalAmount: '',
  });

  // Review Modal
  const [reviewItem, setReviewItem] = useState<Proposal | null>(null);
  const [reviewAction, setReviewAction] = useState<'APPROVE' | 'REJECT' | 'REQUEST_MODIFICATION'>('APPROVE');
  const [reviewComments, setReviewComments] = useState('');

  // Send Modal
  const [sendItem, setSendItem] = useState<Proposal | null>(null);
  const [sendChannel, setSendChannel] = useState<'EMAIL' | 'WHATSAPP'>('EMAIL');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [isSending, setIsSending] = useState(false);

  const fetchProposals = async () => {
    setLoading(true);
    try {
      const res = await api.get('/proposals');
      setProposals(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProposals();
    api.get('/catalog/templates').then((res) => setTemplates(res.data.data)).catch(() => {});
    api.get('/leads?limit=50').then((res) => setLeads(res.data.data)).catch(() => {});
    api.get('/clients?limit=50').then((res) => setClients(res.data.data)).catch(() => {});
  }, []);

  const handleTemplateSelect = (tmplId: string) => {
    const tmpl = templates.find((t) => t.id === tmplId);
    if (tmpl) {
      setFormData({
        ...formData,
        templateId: tmplId,
        title: `${tmpl.name} Architecture Proposal`,
        scopeOfWork: tmpl.defaultScope || '',
        features: tmpl.defaultFeatures || '',
        deliverables: tmpl.defaultDeliverables || '',
        timeline: tmpl.defaultTimeline || '14 - 21 Business Days',
        termsAndConditions: tmpl.defaultTerms || '',
        totalAmount: String(tmpl.basePrice || ''),
      });
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/proposals', formData);
      setIsModalOpen(false);
      fetchProposals();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to draft proposal');
    }
  };

  const handleSubmitReview = async (id: string) => {
    try {
      await api.post(`/proposals/${id}/submit-approval`, { comments: 'Submitted for management review' });
      alert('Proposal draft submitted for review!');
      fetchProposals();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to submit for approval');
    }
  };

  const handleReviewAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewItem) return;

    try {
      await api.post(`/proposals/${reviewItem.id}/review`, {
        action: reviewAction,
        comments: reviewComments,
      });
      setReviewItem(null);
      setReviewComments('');
      fetchProposals();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Review action failed');
    }
  };

  const handleGeneratePDF = async (proposalId: string) => {
    try {
      const res = await api.post(`/proposals/${proposalId}/generate-pdf`);
      window.open(res.data.downloadUrl, '_blank');
      fetchProposals();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to generate PDF');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sendItem) return;

    setIsSending(true);
    try {
      await api.post(`/proposals/${sendItem.id}/send`, {
        channel: sendChannel,
        recipientEmail,
        recipientPhone,
      });
      alert(`Proposal successfully sent via ${sendChannel}!`);
      setSendItem(null);
      fetchProposals();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to send proposal');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Proposal Generator & Approval Engine</span>
            <span className="text-xs bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full font-bold border border-brand-200">
              {proposals.length} Proposals
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Standardized technical scopes, commercial terms, multi-tier approvals, and branded PDFs
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
        >
          <Plus className="w-4 h-4" />
          <span>New Proposal Draft</span>
        </button>
      </div>

      {/* Proposals Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs table-fixed">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-extrabold">
              <tr>
                <th className="py-2.5 px-2.5 w-[13%] min-w-[105px]">Ref ID</th>
                <th className="py-2.5 px-2.5 w-[21%] min-w-[140px]">Project Title</th>
                <th className="py-2.5 px-2.5 w-[18%] min-w-[125px]">Target Client / Lead</th>
                <th className="py-2.5 px-2 w-[11%] min-w-[85px]">Investment</th>
                <th className="py-2.5 px-2 w-[10%] min-w-[80px]">Approval Status</th>
                <th className="py-2.5 px-2 w-[9%] min-w-[70px]">Doc Status</th>
                <th className="py-2.5 px-2 w-[8%] min-w-[65px]">Timeline</th>
                <th className="py-2.5 px-2.5 w-[10%] min-w-[95px] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">Loading proposals...</td>
                </tr>
              ) : proposals.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">No proposals drafted yet.</td>
                </tr>
              ) : (
                proposals.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-2.5 px-2.5 font-mono font-bold text-brand-700 whitespace-nowrap">
                      {p.proposalId} <span className="text-[10px] text-slate-400 font-normal">v{p.version}</span>
                    </td>

                    <td className="py-2.5 px-2.5 font-bold text-slate-900 truncate" title={p.title}>
                      <span className="truncate block">{p.title}</span>
                    </td>

                    <td className="py-2.5 px-2.5 truncate" title={p.client?.companyName || p.lead?.companyName || 'Valued Client'}>
                      <p className="font-semibold text-slate-800 truncate">{p.client?.companyName || p.lead?.companyName || 'Valued Client'}</p>
                      <p className="text-[10px] text-slate-400 truncate">{p.client?.contactPerson || p.lead?.contactPerson}</p>
                    </td>

                    <td className="py-2.5 px-2 font-bold text-slate-900 whitespace-nowrap">
                      ₹{Number(p.totalAmount).toLocaleString('en-IN')}
                    </td>

                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        p.approvalStatus === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : p.approvalStatus === 'SUBMITTED'
                          ? 'bg-amber-100 text-amber-800'
                          : p.approvalStatus === 'REJECTED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}>
                        {p.approvalStatus}
                      </span>
                    </td>

                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                        {p.status}
                      </span>
                    </td>

                    <td className="py-2.5 px-2 text-slate-600 text-[11px] whitespace-nowrap">
                      {p.timeline || '14 - 21 Days'}
                    </td>

                    <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Download / Generate PDF */}
                        <button
                          onClick={() => handleGeneratePDF(p.id)}
                          className="p-1.5 text-brand-600 hover:bg-brand-50 border border-brand-200 rounded-lg text-xs font-bold flex items-center gap-1"
                          title="Generate & View Branded PDF"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>

                        {/* Submit for review button (if draft) */}
                        {p.approvalStatus === 'DRAFT' && (
                          <button
                            onClick={() => handleSubmitReview(p.id)}
                            className="p-1.5 text-amber-600 hover:bg-amber-50 border border-amber-200 rounded-lg text-xs font-bold"
                            title="Submit to Admin for approval"
                          >
                            Submit
                          </button>
                        )}

                        {/* Admin Review Button */}
                        {isAdmin && p.approvalStatus === 'SUBMITTED' && (
                          <button
                            onClick={() => {
                              setReviewItem(p);
                              setReviewAction('APPROVE');
                            }}
                            className="p-1.5 text-purple-600 hover:bg-purple-50 border border-purple-200 rounded-lg text-xs font-bold flex items-center gap-1"
                            title="Review & Approve Draft"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            <span>Review</span>
                          </button>
                        )}

                        {/* Send Proposal Button (Strictly only if APPROVED) */}
                        {p.approvalStatus === 'APPROVED' && (
                          <button
                            onClick={() => {
                              setSendItem(p);
                              setRecipientEmail(p.client?.email || p.lead?.email || '');
                              setRecipientPhone(p.client?.phone || p.lead?.phone || '');
                            }}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-bold flex items-center gap-1"
                            title="Send approved proposal to client"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Send</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Proposal Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Draft Project Proposal</h3>
                <p className="text-xs text-slate-400">Populate standard template or customize scope</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3.5">
              {/* Template Picker */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Solution Template (Optional Auto-Fill)</label>
                <select
                  value={formData.templateId}
                  onChange={(e) => handleTemplateSelect(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 bg-brand-50/50 text-slate-800 font-semibold"
                >
                  <option value="">Choose a pre-configured template (16+ Available)...</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} (Base: ₹{t.basePrice?.toLocaleString('en-IN')})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Proposal Title *</label>
                  <input
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="e.g. Hotel Management ERP Architecture Proposal"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Target Prospect / Lead</label>
                  <select
                    value={formData.leadId}
                    onChange={(e) => setFormData({ ...formData, leadId: e.target.value, clientId: '' })}
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                  >
                    <option value="">Select Lead...</option>
                    {leads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.companyName} ({l.leadId})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Or Existing Client Account</label>
                  <select
                    value={formData.clientId}
                    onChange={(e) => setFormData({ ...formData, clientId: e.target.value, leadId: '' })}
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                  >
                    <option value="">Select Client...</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.companyName} ({c.clientId})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Proposed Commercial Investment (₹) *</label>
                  <input
                    type="number"
                    required
                    value={formData.totalAmount}
                    onChange={(e) => setFormData({ ...formData, totalAmount: e.target.value })}
                    placeholder="75000"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Execution Timeline</label>
                  <input
                    type="text"
                    value={formData.timeline}
                    onChange={(e) => setFormData({ ...formData, timeline: e.target.value })}
                    placeholder="e.g. 21 - 30 Business Days"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Scope of Work</label>
                <textarea
                  rows={3}
                  value={formData.scopeOfWork}
                  onChange={(e) => setFormData({ ...formData, scopeOfWork: e.target.value })}
                  placeholder="Architectural overview and functional specifications..."
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                ></textarea>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Key Features & Deliverables</label>
                <textarea
                  rows={3}
                  value={formData.features}
                  onChange={(e) => setFormData({ ...formData, features: e.target.value })}
                  placeholder="• Feature 1&#10;• Feature 2&#10;• Deployment & SSL"
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Save Proposal Draft
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Review Modal */}
      {reviewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-extrabold text-slate-900 mb-1">Review Proposal Draft</h3>
            <p className="text-xs text-slate-500 mb-4">
              Reviewing: <strong>{reviewItem.title}</strong> ({reviewItem.proposalId})
            </p>

            <form onSubmit={handleReviewAction} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Management Decision</label>
                <select
                  value={reviewAction}
                  onChange={(e) => setReviewAction(e.target.value as any)}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-bold"
                >
                  <option value="APPROVE">✅ Approve Proposal (Ready to Send)</option>
                  <option value="REJECT">❌ Reject Proposal</option>
                  <option value="REQUEST_MODIFICATION">⚠️ Request Revisions / Modify</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Review Comments</label>
                <textarea
                  rows={3}
                  value={reviewComments}
                  onChange={(e) => setReviewComments(e.target.value)}
                  placeholder="Review feedback or approval sign-off note..."
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={() => setReviewItem(null)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Save Decision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Send Proposal Modal */}
      {sendItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-extrabold text-slate-900 mb-1">Transmit Approved Proposal</h3>
            <p className="text-xs text-slate-500 mb-4">
              Delivering <strong>{sendItem.proposalId}</strong> with attached vector PDF.
            </p>

            <form onSubmit={handleSend} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Channel</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSendChannel('EMAIL')}
                    className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                      sendChannel === 'EMAIL' ? 'bg-brand-50 border-brand-500 text-brand-700' : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <Mail className="w-4 h-4" />
                    <span>Email Delivery</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSendChannel('WHATSAPP')}
                    className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                      sendChannel === 'WHATSAPP' ? 'bg-emerald-50 border-emerald-500 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>WhatsApp Cloud</span>
                  </button>
                </div>
              </div>

              {sendChannel === 'EMAIL' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Recipient Email Address *</label>
                  <input
                    type="email"
                    required
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Recipient WhatsApp Phone *</label>
                  <input
                    type="text"
                    required
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    placeholder="+91 98220 12345"
                    className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={() => setSendItem(null)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSending}
                  className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-sm disabled:opacity-50"
                >
                  {isSending ? 'Transmitting...' : 'Send Proposal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
