import React from 'react';
import { FileBadge2 } from 'lucide-react';
import { MyIssuedDocumentsSection } from '../components/employee-documents/MyIssuedDocumentsSection';

export const MyDocumentsPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-extrabold mb-1.5">
          <FileBadge2 size={13} /> Employee Self-Service
        </div>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">
          My Official HR Documents
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          View, print, and download your officially approved & issued ID card, letters, certificates, and payslips.
        </p>
      </div>

      <MyIssuedDocumentsSection />
    </div>
  );
};
