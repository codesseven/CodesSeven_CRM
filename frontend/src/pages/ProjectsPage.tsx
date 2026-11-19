import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Project, Client } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  FolderGit2,
  Plus,
  CheckCircle2,
  ExternalLink,
  Clock,
  Building2,
  Percent,
  X
} from 'lucide-react';

export const ProjectsPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);

  // New Project Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    clientId: '',
    budget: '',
    targetEndDate: '',
    stagingUrl: '',
    liveUrl: '',
    internalNotes: '',
  });

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const res = await api.get('/projects');
      setProjects(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
    api.get('/clients?limit=50').then((res) => setClients(res.data.data)).catch(() => {});
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/projects', formData);
      setIsModalOpen(false);
      fetchProjects();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to create project');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Project Deliveries & Milestones</span>
            <span className="text-xs bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full font-bold border border-brand-200">
              {projects.length} Projects
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">Track sprint milestones, progress percentages and deployment URLs</p>
        </div>

        {isAdmin && (
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>New Project</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {loading ? (
          <div className="col-span-2 p-12 text-center text-xs text-slate-400">Loading projects...</div>
        ) : projects.length === 0 ? (
          <div className="col-span-2 p-12 text-center text-xs text-slate-400">No active projects found.</div>
        ) : (
          projects.map((p) => (
            <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4 hover:border-brand-300 transition">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-xs font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md border border-brand-200">
                      {p.projectId}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      p.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                    }`}>
                      {p.status}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{p.title}</h3>
                  <p className="text-xs text-slate-500">{p.client?.companyName}</p>
                </div>

                <div className="text-right">
                  <span className="text-lg font-black text-brand-600">{p.progressPercent}%</span>
                  <span className="text-[10px] text-slate-400 block">Progress</span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-brand-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${p.progressPercent}%` }}
                ></div>
              </div>

              {/* Milestones Preview */}
              {p.milestones && p.milestones.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Milestones</p>
                  {p.milestones.map((m) => (
                    <div key={m.id} className="flex items-center justify-between text-xs text-slate-700 pl-1">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className={`w-3.5 h-3.5 ${m.status === 'COMPLETED' ? 'text-emerald-500' : 'text-slate-300'}`} />
                        <span className={m.status === 'COMPLETED' ? 'line-through text-slate-400' : ''}>{m.title}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-semibold">{m.status}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* URLs & Links */}
              {(p.stagingUrl || p.liveUrl) && (
                <div className="flex items-center gap-3 pt-2 text-xs">
                  {p.stagingUrl && (
                    <a
                      href={p.stagingUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-brand-600 hover:underline flex items-center gap-1 font-semibold text-[11px]"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Staging Preview</span>
                    </a>
                  )}
                  {p.liveUrl && (
                    <a
                      href={p.liveUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-600 hover:underline flex items-center gap-1 font-semibold text-[11px]"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Live Production</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* New Project Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-extrabold text-slate-900">Initiate Client Project</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Project Title *</label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g. Akshay Palace Luxury Booking Portal"
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Client Account *</label>
                <select
                  required
                  value={formData.clientId}
                  onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                >
                  <option value="">Select Client...</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.companyName} ({c.clientId})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target End Date</label>
                <input
                  type="date"
                  value={formData.targetEndDate}
                  onChange={(e) => setFormData({ ...formData, targetEndDate: e.target.value })}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Staging Preview URL</label>
                <input
                  type="url"
                  value={formData.stagingUrl}
                  onChange={(e) => setFormData({ ...formData, stagingUrl: e.target.value })}
                  placeholder="https://staging.client.codesseven.com"
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Internal Team Engineering Notes</label>
                <textarea
                  rows={2}
                  value={formData.internalNotes}
                  onChange={(e) => setFormData({ ...formData, internalNotes: e.target.value })}
                  placeholder="Architecture notes (hidden from Client Portal)..."
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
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
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
