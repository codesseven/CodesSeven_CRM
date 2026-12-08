import React, { useState, useEffect, useRef } from 'react';
import {
  UploadCloud,
  FileText,
  Image as ImageIcon,
  Archive,
  X,
  Eye,
  Download,
  Loader2,
  Paperclip,
} from 'lucide-react';
import api from '../../services/api';
import { TaskAttachment } from '../../types';

export const ALLOWED_TASK_FILE_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.txt',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.zip',
];

export const MAX_TASK_FILE_SIZE_MB = 15;
export const MAX_TASK_FILE_SIZE_BYTES = MAX_TASK_FILE_SIZE_MB * 1024 * 1024;

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isImageExtension(extOrName: string): boolean {
  const lower = extOrName.toLowerCase();
  return lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png') || lower.endsWith('.webp');
}

export function isPdfExtension(extOrName: string): boolean {
  return extOrName.toLowerCase().endsWith('.pdf');
}

export function validateLocalTaskFile(file: File): string | null {
  const lowerName = file.name.toLowerCase();
  const hasValidExt = ALLOWED_TASK_FILE_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (!hasValidExt) {
    return `"${file.name}" has an unsupported format. Allowed: PDF, DOC, DOCX, XLS, XLSX, TXT, JPG, JPEG, PNG, WEBP, ZIP.`;
  }
  if (file.size > MAX_TASK_FILE_SIZE_BYTES) {
    return `"${file.name}" exceeds the ${MAX_TASK_FILE_SIZE_MB} MB file size limit.`;
  }
  if (file.size === 0) {
    return `"${file.name}" is empty.`;
  }
  return null;
}

interface StagedFilesDropzoneProps {
  files: File[];
  onAddFiles: (newFiles: File[]) => void;
  onRemoveFile: (index: number) => void;
  onValidationError: (msg: string) => void;
  uploadProgress?: number | null;
  disabled?: boolean;
}

export const StagedFilesDropzone: React.FC<StagedFilesDropzoneProps> = ({
  files,
  onAddFiles,
  onRemoveFile,
  onValidationError,
  uploadProgress,
  disabled = false,
}) => {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [previews, setPreviews] = useState<Record<number, string>>({});

  useEffect(() => {
    const nextPreviews: Record<number, string> = {};
    files.forEach((f, idx) => {
      if (isImageExtension(f.name)) {
        nextPreviews[idx] = URL.createObjectURL(f);
      }
    });
    setPreviews(nextPreviews);
    return () => {
      Object.values(nextPreviews).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [files]);

  const handleIncoming = (fileList: FileList | null) => {
    if (!fileList || disabled) return;
    const accepted: File[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      const err = validateLocalTaskFile(f);
      if (err) {
        onValidationError(err);
      } else {
        const duplicate = files.some((ex) => ex.name === f.name && ex.size === f.size);
        if (!duplicate) accepted.push(f);
      }
    }
    if (accepted.length > 0) {
      onAddFiles(accepted);
    }
  };

  return (
    <div className="space-y-2.5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleIncoming(e.dataTransfer.files);
        }}
        className={`border-2 border-dashed rounded-xl p-4 text-center transition ${
          dragging
            ? 'border-brand-500 bg-brand-50/70'
            : 'border-slate-200 bg-slate-50/60 hover:border-brand-300'
        } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ALLOWED_TASK_FILE_EXTENSIONS.join(',')}
          className="hidden"
          onChange={(e) => {
            handleIncoming(e.target.files);
            e.target.value = '';
          }}
        />
        <UploadCloud className="w-6 h-6 text-brand-600 mx-auto mb-1.5" />
        <p className="text-xs font-bold text-slate-700">
          Drag & drop documents or images here, or{' '}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="text-brand-600 hover:text-brand-800 underline"
          >
            Browse Files
          </button>
        </p>
        <p className="text-[10px] text-slate-400 mt-1">
          PDF, DOC/DOCX, XLS/XLSX, TXT, JPG/JPEG, PNG, WEBP, ZIP • Max {MAX_TASK_FILE_SIZE_MB} MB per file
        </p>
      </div>

      {/* Upload Progress Bar */}
      {typeof uploadProgress === 'number' && uploadProgress > 0 && (
        <div className="bg-brand-50 border border-brand-200 rounded-xl p-2.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-brand-800 mb-1">
            <span>Uploading attachments securely...</span>
            <span>{uploadProgress}%</span>
          </div>
          <div className="w-full h-1.5 bg-brand-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-brand-600 transition-all duration-200"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Staged File Previews */}
      {files.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {files.map((file, idx) => (
            <div
              key={`${file.name}-${file.size}-${idx}`}
              className="flex items-center justify-between gap-2 p-2 bg-white border border-slate-200 rounded-xl text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                {previews[idx] ? (
                  <img
                    src={previews[idx]}
                    alt={file.name}
                    className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                ) : isPdfExtension(file.name) ? (
                  <div className="w-9 h-9 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                ) : file.name.toLowerCase().endsWith('.zip') ? (
                  <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                    <Archive className="w-4 h-4" />
                  </div>
                ) : (
                  <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
                    <Paperclip className="w-4 h-4" />
                  </div>
                )}

                <div className="min-w-0">
                  <p className="font-bold text-slate-800 truncate">{file.name}</p>
                  <p className="text-[10px] text-slate-400">
                    {file.name.split('.').pop()?.toUpperCase()} • {formatFileSize(file.size)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onRemoveFile(idx)}
                title="Remove file before saving"
                className="p-1 text-slate-400 hover:text-rose-600 rounded-lg shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface TaskAttachmentGalleryProps {
  taskId: string;
  attachments: TaskAttachment[];
  canUpload: boolean;
  onUploaded: () => void;
  onError: (msg: string) => void;
}

export const TaskAttachmentGallery: React.FC<TaskAttachmentGalleryProps> = ({
  taskId,
  attachments,
  canUpload,
  onUploaded,
  onError,
}) => {
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [previewModal, setPreviewModal] = useState<{
    attachment: TaskAttachment;
    blobUrl: string;
  } | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  // Securely fetch authenticated image thumbnails as Blobs
  useEffect(() => {
    let active = true;
    const createdUrls: string[] = [];

    const loadThumbnails = async () => {
      const imageAtts = attachments.filter((att) => isImageExtension(att.originalName));
      for (const att of imageAtts) {
        try {
          const res = await api.get(`/tasks/${taskId}/attachments/${att.id}`, {
            responseType: 'blob',
          });
          if (!active) break;
          const url = URL.createObjectURL(res.data);
          createdUrls.push(url);
          setThumbnails((prev) => ({ ...prev, [att.id]: url }));
        } catch {
          // Ignore thumbnail error silently; download button still shows
        }
      }
    };

    loadThumbnails();
    return () => {
      active = false;
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [taskId, attachments]);

  const handleOpenPreview = async (att: TaskAttachment) => {
    setLoadingPreviewId(att.id);
    try {
      const res = await api.get(`/tasks/${taskId}/attachments/${att.id}`, {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: att.mimeType || 'application/octet-stream' });
      const blobUrl = URL.createObjectURL(blob);
      setPreviewModal({ attachment: att, blobUrl });
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Unable to preview attachment');
    } finally {
      setLoadingPreviewId(null);
    }
  };

  const handleDownload = async (att: TaskAttachment) => {
    try {
      const res = await api.get(`/tasks/${taskId}/attachments/${att.id}?download=1`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = att.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Download blocked or failed');
    }
  };

  const handleUploadMore = async () => {
    if (newFiles.length === 0 || uploading) return;
    setUploading(true);
    setUploadProgress(0);
    try {
      const fd = new FormData();
      newFiles.forEach((f) => fd.append('files', f));
      await api.post(`/tasks/${taskId}/attachments`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
          }
        },
      });
      setNewFiles([]);
      setUploadProgress(null);
      onUploaded();
    } catch (err: any) {
      onError(err?.response?.data?.message || 'Failed to upload attachments');
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  return (
    <div className="space-y-3">
      {attachments.length === 0 ? (
        <p className="text-xs text-slate-400 italic">No files uploaded for this task yet.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {attachments.map((att) => {
            const canPreview = isImageExtension(att.originalName) || isPdfExtension(att.originalName);
            const thumb = thumbnails[att.id];

            return (
              <div
                key={att.id}
                className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={att.originalName}
                      onClick={() => handleOpenPreview(att)}
                      className="w-11 h-11 rounded-lg object-cover border border-slate-200 cursor-pointer shrink-0 hover:opacity-90"
                    />
                  ) : isPdfExtension(att.originalName) ? (
                    <div className="w-11 h-11 rounded-lg bg-rose-100 text-rose-700 border border-rose-200 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                  ) : isImageExtension(att.originalName) ? (
                    <div className="w-11 h-11 rounded-lg bg-blue-100 text-blue-700 border border-blue-200 flex items-center justify-center shrink-0">
                      <ImageIcon className="w-5 h-5" />
                    </div>
                  ) : (
                    <div className="w-11 h-11 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                      <Paperclip className="w-5 h-5" />
                    </div>
                  )}

                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 truncate" title={att.originalName}>
                      {att.originalName}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {att.extension.replace('.', '').toUpperCase()} • {formatFileSize(att.fileSize)}
                    </p>
                    <p className="text-[9px] text-slate-400 truncate">
                      By {att.uploadedBy?.name || 'Staff'} •{' '}
                      {new Date(att.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {canPreview && (
                    <button
                      type="button"
                      onClick={() => handleOpenPreview(att)}
                      disabled={loadingPreviewId === att.id}
                      title="Preview file"
                      className="p-1.5 text-brand-600 hover:bg-brand-50 rounded-lg border border-transparent hover:border-brand-200 transition"
                    >
                      {loadingPreviewId === att.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDownload(att)}
                    title="Download file"
                    className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload Additional Files Section */}
      {canUpload && (
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <StagedFilesDropzone
            files={newFiles}
            onAddFiles={(added) => setNewFiles((prev) => [...prev, ...added])}
            onRemoveFile={(idx) => setNewFiles((prev) => prev.filter((_, i) => i !== idx))}
            onValidationError={onError}
            uploadProgress={uploadProgress}
            disabled={uploading}
          />
          {newFiles.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={uploading}
                onClick={handleUploadMore}
                className="px-3.5 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-2xs disabled:opacity-50"
              >
                {uploading ? 'Uploading...' : `Upload ${newFiles.length} File(s)`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Lightbox Preview Modal for PDF & Images */}
      {previewModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="min-w-0">
                <h4 className="text-xs font-extrabold text-slate-900 truncate">
                  {previewModal.attachment.originalName}
                </h4>
                <p className="text-[10px] text-slate-500">
                  {formatFileSize(previewModal.attachment.fileSize)} • Private Task Attachment Preview
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownload(previewModal.attachment)}
                  className="px-3 py-1 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(previewModal.blobUrl);
                    setPreviewModal(null);
                  }}
                  className="p-1 text-slate-500 hover:text-slate-900 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 overflow-auto flex items-center justify-center p-4 min-h-[420px]">
              {isPdfExtension(previewModal.attachment.originalName) ? (
                <iframe
                  src={previewModal.blobUrl}
                  title={previewModal.attachment.originalName}
                  className="w-full h-[70vh] rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={previewModal.blobUrl}
                  alt={previewModal.attachment.originalName}
                  className="max-w-full max-h-[72vh] object-contain rounded-lg shadow"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
