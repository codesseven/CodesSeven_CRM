import React, { useState } from 'react';
import api from '../services/api';
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Layers,
  Database
} from 'lucide-react';

export const ExcelMigrationPage: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [previewData, setPreviewData] = useState<any>(null);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [targetEntity, setTargetEntity] = useState<'LEAD' | 'CLIENT'>('LEAD');
  const [isUploading, setIsUploading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setPreviewData(null);
      setImportResult(null);
    }
  };

  const handlePreview = async () => {
    if (!file) return;

    setIsUploading(true);
    const form = new FormData();
    form.append('file', file);

    try {
      const res = await api.post('/migration/preview', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPreviewData(res.data.data);
      if (res.data.data.sheetNames && res.data.data.sheetNames.length > 0) {
        // Find 'All Leads' or first sheet
        const leadSheet = res.data.data.sheetNames.find((s: string) => s.toLowerCase().includes('lead')) || res.data.data.sheetNames[0];
        setSelectedSheet(leadSheet);
      }
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to parse Excel workbook');
    } finally {
      setIsUploading(false);
    }
  };

  const handleExecuteImport = async () => {
    if (!previewData || !selectedSheet) return;

    const rows = previewData.sampleData[selectedSheet];
    if (!rows || rows.length === 0) {
      alert('Selected sheet contains no rows to import');
      return;
    }

    setIsImporting(true);
    try {
      const res = await api.post('/migration/import', {
        entity: targetEntity,
        rows,
      });
      setImportResult(res.data.data);
      alert(`Import completed! ${res.data.data.importedCount} records imported into the PostgreSQL database.`);
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Import execution failed');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <h1 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
          <span>Excel CRM Data Migration Engine</span>
          <span className="text-xs bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full font-bold border border-emerald-200">
            CodesSeven Migration Tool
          </span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Import and synchronize legacy Excel spreadsheets (CodesSeven_Admin_Master_FIXED.xlsx) with duplicate detection and sequence preservation
        </p>
      </div>

      {/* Upload Zone */}
      <div className="bg-white p-6 rounded-2xl border-2 border-dashed border-slate-300 hover:border-brand-500 transition text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mx-auto shadow-sm">
          <UploadCloud className="w-6 h-6" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-slate-900">Upload CodesSeven Excel Workbook (.xlsx / .xls)</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Supports Admin Master workbooks, Employee workbooks, and custom CRM sheets
          </p>
        </div>

        <input
          type="file"
          accept=".xlsx, .xls"
          onChange={handleFileChange}
          className="hidden"
          id="excel-upload-input"
        />

        <div className="flex items-center justify-center gap-3">
          <label
            htmlFor="excel-upload-input"
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer transition"
          >
            {file ? file.name : 'Choose File'}
          </label>

          {file && (
            <button
              onClick={handlePreview}
              disabled={isUploading}
              className="px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs rounded-xl shadow-sm transition disabled:opacity-50 flex items-center gap-1.5"
            >
              {isUploading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}
              <span>{isUploading ? 'Parsing Sheets...' : 'Preview Workbook Sheets'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Preview Section */}
      {previewData && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5 animate-fadeIn">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Workbook Data Inspection & Mapping</h3>
              <p className="text-xs text-slate-500">
                Found {previewData.sheetNames.length} sheets in workbook
              </p>
            </div>

            <div className="flex items-center gap-3">
              <select
                value={selectedSheet}
                onChange={(e) => setSelectedSheet(e.target.value)}
                className="py-1.5 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-700"
              >
                {previewData.sheetNames.map((s: string) => (
                  <option key={s} value={s}>
                    Sheet: {s} ({previewData.totalRows[s]} rows)
                  </option>
                ))}
              </select>

              <button
                onClick={handleExecuteImport}
                disabled={isImporting}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50 flex items-center gap-1.5"
              >
                {isImporting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
                <span>{isImporting ? 'Importing to Database...' : 'Confirm & Import to PostgreSQL'}</span>
              </button>
            </div>
          </div>

          {/* Import Result Notification */}
          {importResult && (
            <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-900 space-y-1">
              <p className="font-extrabold flex items-center gap-1.5 text-emerald-800">
                <CheckCircle2 className="w-4 h-4" />
                <span>Import Success Summary:</span>
              </p>
              <p>• Successfully Imported: <strong>{importResult.importedCount}</strong> records</p>
              <p>• Duplicate Rows Skipped: <strong>{importResult.duplicateCount}</strong></p>
              <p>• Rows with Errors/Skipped: <strong>{importResult.skippedCount}</strong></p>
            </div>
          )}

          {/* Data Sample Preview */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-800">Previewing First 10 Rows from "{selectedSheet}":</h4>
            <div className="overflow-x-auto max-h-80 border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-extrabold sticky top-0">
                  <tr>
                    {previewData.sampleData[selectedSheet]?.length > 0 &&
                      Object.keys(previewData.sampleData[selectedSheet][0]).map((key) => (
                        <th key={key} className="py-2.5 px-3 whitespace-nowrap bg-slate-50">
                          {key}
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewData.sampleData[selectedSheet]?.map((row: any, i: number) => (
                    <tr key={i} className="hover:bg-slate-50/80">
                      {Object.values(row).map((val: any, j: number) => (
                        <td key={j} className="py-2 px-3 whitespace-nowrap text-slate-700 font-mono text-[11px]">
                          {String(val || '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
