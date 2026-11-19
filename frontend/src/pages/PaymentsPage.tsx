import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { CreditCard, CheckCircle2, Search, ArrowDownLeft } from 'lucide-react';

export const PaymentsPage: React.FC = () => {
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/finance/invoices')
      .then((res) => {
        // Collect all payments from invoices
        const allPayments: any[] = [];
        res.data.data.forEach((inv: any) => {
          if (inv.payments && inv.payments.length > 0) {
            inv.payments.forEach((p: any) => {
              allPayments.push({ ...p, invoiceNumber: inv.invoiceId, clientName: inv.client?.companyName });
            });
          }
        });
        setPayments(allPayments);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const totalCollected = payments.reduce((acc, p) => acc + (p.amount || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>Payment Receipts & Reconciliation</span>
            <span className="text-xs bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full font-bold border border-emerald-200">
              ₹{totalCollected.toLocaleString('en-IN')} Total Collected
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">Verified settlement history and bank transaction UTR logs</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px] font-extrabold">
              <tr>
                <th className="py-3 px-4">Receipt #</th>
                <th className="py-3 px-4">Related Invoice</th>
                <th className="py-3 px-4">Client Company</th>
                <th className="py-3 px-4">Payment Method</th>
                <th className="py-3 px-4">Bank UTR / Reference</th>
                <th className="py-3 px-4">Settled Amount</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">Loading payments...</td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">No payment receipts recorded yet.</td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 px-4 font-mono font-bold text-brand-700">
                      {p.paymentId}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-semibold text-slate-800">
                      {p.invoiceNumber}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      {p.clientName}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 font-medium">
                      {p.method?.replace('_', ' ')}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600">
                      {p.utrNumber || p.referenceNumber || '—'}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-emerald-600 font-mono text-sm">
                      ₹{Number(p.amount).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>CONFIRMED</span>
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
