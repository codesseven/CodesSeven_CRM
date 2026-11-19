import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  FolderGit2,
  Receipt,
  FileText,
  FileSpreadsheet,
  LifeBuoy,
  Download,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Plus,
  ExternalLink,
  X
} from 'lucide-react';

export const ClientPortalPage: React.FC = () => {
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'INVOICES' | 'PROPOSALS' | 'PROJECTS' | 'SUPPORT'>('OVERVIEW');

  // Support Ticket Modal
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDescription, setTicketDescription] = useState('');
  const [ticketPriority, setTicketPriority] = useState('MEDIUM');

  const fetchPortalData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/portal/dashboard');
      setData(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPortalData();
  }, []);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/portal/tickets', {
        subject: ticketSubject,
        description: ticketDescription,
        priority: ticketPriority,
      });
      alert('Support ticket submitted! CodesSeven engineering team has been notified.');
      setIsTicketModalOpen(false);
      setTicketSubject('');
      setTicketDescription('');
      fetchPortalData();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to submit ticket');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
          <p className="text-xs text-slate-500 font-semibold">Loading Client Portal Workspace...</p>
        </div>
      </div>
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
              <span className="text-slate-400 text-xs">• Account #{data?.client?.clientId}</span>
            </div>
            <h1 className="text-2xl font-black tracking-tight">{data?.client?.companyName}</h1>
            <p className="text-xs text-slate-300 mt-1">
              Authorized Representative: {data?.client?.contactPerson} ({data?.client?.email})
            </p>
          </div>

          <button
            onClick={() => setIsTicketModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-accent-cyan hover:bg-cyan-400 text-navy-950 text-xs font-bold rounded-xl shadow-lg transition"
          >
            <LifeBuoy className="w-4 h-4" />
            <span>Submit Support Request</span>
          </button>
        </div>
      </div>

      {/* Financial Health Summary Cards */}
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

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 gap-6 text-xs font-bold text-slate-500">
        <button
          onClick={() => setActiveTab('OVERVIEW')}
          className={`pb-3 border-b-2 transition ${activeTab === 'OVERVIEW' ? 'border-brand-600 text-brand-600' : 'border-transparent hover:text-slate-800'}`}
        >
          Active Deliveries & Projects ({data?.projects?.length || 0})
        </button>
        <button
          onClick={() => setActiveTab('INVOICES')}
          className={`pb-3 border-b-2 transition ${activeTab === 'INVOICES' ? 'border-brand-600 text-brand-600' : 'border-transparent hover:text-slate-800'}`}
        >
          Invoices & Receipts ({data?.invoices?.length || 0})
        </button>
        <button
          onClick={() => setActiveTab('PROPOSALS')}
          className={`pb-3 border-b-2 transition ${activeTab === 'PROPOSALS' ? 'border-brand-600 text-brand-600' : 'border-transparent hover:text-slate-800'}`}
        >
          Proposals & Quotes ({data?.proposals?.length || 0})
        </button>
        <button
          onClick={() => setActiveTab('SUPPORT')}
          className={`pb-3 border-b-2 transition ${activeTab === 'SUPPORT' ? 'border-brand-600 text-brand-600' : 'border-transparent hover:text-slate-800'}`}
        >
          Support Tickets ({data?.tickets?.length || 0})
        </button>
      </div>

      {/* Tab: Deliveries & Projects */}
      {activeTab === 'OVERVIEW' && (
        <div className="space-y-4">
          {data?.projects?.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-xs text-slate-400">
              No active projects underway at this time.
            </div>
          ) : (
            data?.projects?.map((proj: any) => (
              <div key={proj.id} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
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
                {proj.milestones && proj.milestones.length > 0 && (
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

      {/* Tab: Invoices */}
      {activeTab === 'INVOICES' && (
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
                <th className="py-3 px-4 text-right">Download</th>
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
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={async () => {
                        const res = await api.post(`/finance/invoices/${inv.id}/generate-pdf`);
                        window.open(res.data.downloadUrl, '_blank');
                      }}
                      className="p-1.5 text-brand-600 hover:bg-brand-50 border border-brand-200 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
                <th className="py-3 px-4 text-right">Download</th>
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
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={async () => {
                        const res = await api.post(`/proposals/${p.id}/generate-pdf`);
                        window.open(res.data.downloadUrl, '_blank');
                      }}
                      className="p-1.5 text-brand-600 hover:bg-brand-50 border border-brand-200 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab: Support */}
      {activeTab === 'SUPPORT' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Submitted Support Requests</h3>
            <button
              onClick={() => setIsTicketModalOpen(true)}
              className="px-3.5 py-1.5 bg-brand-600 text-white rounded-lg text-xs font-bold"
            >
              New Ticket
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {data?.tickets?.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">No support tickets logged. Click "New Ticket" to request technical assistance.</p>
            ) : (
              data?.tickets?.map((t: any) => (
                <div key={t.id} className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono text-brand-700 font-bold mr-2">{t.ticketId}</span>
                    <span className="font-bold text-slate-900">{t.subject}</span>
                    <p className="text-[11px] text-slate-500 mt-0.5">{t.description}</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700">
                    {t.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Support Ticket Modal */}
      {isTicketModalOpen && (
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
    </div>
  );
};
