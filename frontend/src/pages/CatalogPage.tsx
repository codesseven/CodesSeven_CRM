import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Industry, ServiceItem } from '../types';
import { Layers, Plus, Building2, Tag, IndianRupee, X } from 'lucide-react';

export const CatalogPage: React.FC = () => {
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [activeTab, setActiveTab] = useState<'INDUSTRIES' | 'SERVICES'>('INDUSTRIES');
  const [loading, setLoading] = useState(true);

  // New Industry Modal
  const [isIndustryModalOpen, setIsIndustryModalOpen] = useState(false);
  const [newIndustryName, setNewIndustryName] = useState('');

  // New Service Modal
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [serviceName, setServiceName] = useState('');
  const [serviceCategory, setServiceCategory] = useState('Enterprise Software');
  const [servicePrice, setServicePrice] = useState('');

  const fetchCatalog = async () => {
    setLoading(true);
    try {
      const [indRes, srvRes] = await Promise.all([
        api.get('/catalog/industries'),
        api.get('/catalog/services'),
      ]);
      setIndustries(indRes.data.data);
      setServices(srvRes.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCatalog();
  }, []);

  const handleAddIndustry = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/catalog/industries', { name: newIndustryName });
      setIsIndustryModalOpen(false);
      setNewIndustryName('');
      fetchCatalog();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to add industry');
    }
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/catalog/services', {
        name: serviceName,
        category: serviceCategory,
        basePrice: Number(servicePrice) || 0,
      });
      setIsServiceModalOpen(false);
      setServiceName('');
      setServicePrice('');
      fetchCatalog();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to add service');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Industries & Service Catalog Configuration</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Dynamic dropdown management for business industries, service offerings and baseline rates
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'INDUSTRIES' ? (
            <button
              onClick={() => setIsIndustryModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              <span>Add Industry</span>
            </button>
          ) : (
            <button
              onClick={() => setIsServiceModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              <span>Add Service</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-6 text-xs font-bold text-slate-500">
        <button
          onClick={() => setActiveTab('INDUSTRIES')}
          className={`pb-3 border-b-2 transition ${activeTab === 'INDUSTRIES' ? 'border-brand-600 text-brand-600' : 'border-transparent hover:text-slate-800'}`}
        >
          Industries Master ({industries.length})
        </button>
        <button
          onClick={() => setActiveTab('SERVICES')}
          className={`pb-3 border-b-2 transition ${activeTab === 'SERVICES' ? 'border-brand-600 text-brand-600' : 'border-transparent hover:text-slate-800'}`}
        >
          Service Catalog & Pricing ({services.length})
        </button>
      </div>

      {activeTab === 'INDUSTRIES' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <p className="text-xs text-slate-400 mb-4">
            Total {industries.length} industry categories available in lead filtering and prospect classification:
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {industries.map((ind) => (
              <div key={ind.id} className="p-3 bg-slate-50 hover:bg-brand-50/50 rounded-xl border border-slate-200/80 transition flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">{ind.name}</span>
                <span className="text-[10px] font-semibold text-slate-400 bg-white px-2 py-0.5 rounded-full border border-slate-200">
                  {ind._count?.leads ?? 0} leads
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-extrabold">
              <tr>
                <th className="py-3 px-4">Service Offering</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Standard Base Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {services.map((srv) => (
                <tr key={srv.id} className="hover:bg-slate-50/80 transition">
                  <td className="py-3.5 px-4 font-bold text-slate-900">{srv.name}</td>
                  <td className="py-3.5 px-4">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                      {srv.category}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                    ₹{Number(srv.basePrice).toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Industry Modal */}
      {isIndustryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-extrabold text-slate-900 mb-1">Add New Industry</h3>
            <p className="text-xs text-slate-500 mb-4">Adds instantly to lead filtering and dropdowns</p>

            <form onSubmit={handleAddIndustry} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Industry Name *</label>
                <input
                  type="text"
                  required
                  value={newIndustryName}
                  onChange={(e) => setNewIndustryName(e.target.value)}
                  placeholder="e.g. Solar & Renewable Energy"
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={() => setIsIndustryModalOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Save Industry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Service Modal */}
      {isServiceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-extrabold text-slate-900 mb-1">Add Service Offering</h3>
            <p className="text-xs text-slate-500 mb-4">Configures proposal line items and baseline pricing</p>

            <form onSubmit={handleAddService} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Service Name *</label>
                <input
                  type="text"
                  required
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  placeholder="e.g. AI Workflow Automation"
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <input
                  type="text"
                  value={serviceCategory}
                  onChange={(e) => setServiceCategory(e.target.value)}
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Base Price (₹) *</label>
                <input
                  type="number"
                  required
                  value={servicePrice}
                  onChange={(e) => setServicePrice(e.target.value)}
                  placeholder="45000"
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg focus:border-brand-500 font-mono font-bold"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-4">
                <button
                  type="button"
                  onClick={() => setIsServiceModalOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-sm"
                >
                  Save Service
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
