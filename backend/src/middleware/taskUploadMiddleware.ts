import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { NextFunction, Request, Response } from 'express';

export const TASK_UPLOAD_MAX_SIZE_MB = Math.max(
  1,
  parseInt(process.env.TASK_UPLOAD_MAX_SIZE_MB || '15', 10) || 15
);
export const TASK_UPLOAD_MAX_SIZE_BYTES = TASK_UPLOAD_MAX_SIZE_MB * 1024 * 1024;
export const TASK_UPLOAD_MAX_FILES = Math.max(
  1,
  parseInt(process.env.TASK_UPLOAD_MAX_FILES || '10', 10) || 10
);

/**
 * Private disk directory outside Express static mounts (/uploads, /storage)
 * so task attachments are accessible only through RBAC-enforced endpoints.
 */
export const TASK_PRIVATE_STORAGE_DIR = path.resolve(__dirname, '../../private_storage/tasks');

const ALLOWED_EXTENSION_MIMES: Record<string, string[]> = {
  '.pdf': ['application/pdf'],
  '.doc': ['application/msword', 'application/octet-stream'],
  '.docx': [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'application/octet-stream',
  ],
  '.xls': ['application/vnd.ms-excel', 'application/octet-stream'],
  '.xlsx': [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/zip',
    'application/octet-stream',
  ],
  '.txt': ['text/plain'],
  '.jpg': ['image/jpeg', 'image/pjpeg'],
  '.jpeg': ['image/jpeg', 'image/pjpeg'],
  '.png': ['image/png'],
  '.webp': ['image/webp'],
  '.zip': [
    'application/zip',
    'application/x-zip-compressed',
    'application/x-zip',
    'multipart/x-zip',
    'application/octet-stream',
  ],
};

const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.sh', '.js', '.mjs', '.cjs', '.ts', '.msi', '.ps1',
  '.vbs', '.vbe', '.dll', '.sys', '.scr', '.com', '.pif', '.jar', '.php',
  '.py', '.rb', '.pl', '.html', '.htm', '.svg', '.apk', '.app', '.dmg',
]);

export function getAllowedExtensionLabel(): string {
  return 'PDF, DOC, DOCX, XLS, XLSX, TXT, JPG, JPEG, PNG, WEBP, ZIP';
}

export function validateTaskFileMeta(file: Express.Multer.File): string | null {
  const baseName = path.basename(file.originalname || '');
  const ext = path.extname(baseName).toLowerCase();

  if (!ext || BLOCKED_EXTENSIONS.has(ext)) {
    return `File "${baseName}" uses a blocked or unsupported file extension.`;
  }

  const allowedMimes = ALLOWED_EXTENSION_MIMES[ext];
  if (!allowedMimes) {
    return `File type "${ext}" is not allowed. Supported formats: ${getAllowedExtensionLabel()}.`;
  }

  const normalizedMime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
  if (!allowedMimes.includes(normalizedMime)) {
    return `Invalid MIME type (${normalizedMime || 'unknown'}) for "${baseName}".`;
  }

  return null;
}

export function validateTaskFileSignature(file: Express.Multer.File): string | null {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const buf = file.buffer;

  if (!buf || buf.length === 0) {
    return `File "${file.originalname}" is empty.`;
  }

  // Always block Windows PE executables (MZ) or Unix script shebangs disguised under safe extensions
  if (buf.length >= 2 && buf[0] === 0x4d && buf[1] === 0x5a) {
    return `Security check failed: executable binary content detected in "${file.originalname}".`;
  }

  if (ext === '.pdf') {
    if (buf.subarray(0, 4).toString('ascii') !== '%PDF') {
      return `Invalid PDF file header for "${file.originalname}".`;
    }
  } else if (ext === '.png') {
    if (!(buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) {
      return `Invalid PNG file signature for "${file.originalname}".`;
    }
  } else if (ext === '.jpg' || ext === '.jpeg') {
    if (!(buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) {
      return `Invalid JPEG file signature for "${file.originalname}".`;
    }
  } else if (ext === '.webp') {
    if (!(buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP')) {
      return `Invalid WEBP file signature for "${file.originalname}".`;
    }
  } else if (ext === '.zip' || ext === '.docx' || ext === '.xlsx') {
    if (!(buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b)) {
      return `Invalid archive/Office OpenXML signature for "${file.originalname}".`;
    }
  } else if (ext === '.txt') {
    const sample = buf.subarray(0, Math.min(buf.length, 1024));
    if (sample.includes(0x00)) {
      return `Invalid text content detected in "${file.originalname}".`;
    }
  }

  return null;
}

export interface SavedPrivateFileResult {
  originalName: string;
  storedName: string;
  mimeType: string;
  extension: string;
  fileSize: number;
  storagePath: string;
}

export async function savePrivateFileToDir(
  rootDir: string,
  entityUuid: string,
  file: Express.Multer.File
): Promise<SavedPrivateFileResult> {
  if (!fs.existsSync(rootDir)) {
    await fs.promises.mkdir(rootDir, { recursive: true });
  }

  const originalName = path.basename(file.originalname || 'attachment').slice(0, 180);
  const ext = path.extname(originalName).toLowerCase();
  const baseSlug = path
    .basename(originalName, ext)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 60) || 'file';

  const storedName = `${Date.now()}-${crypto.randomUUID()}-${baseSlug}${ext}`;
  const safeFolder = entityUuid.replace(/[^a-zA-Z0-9_-]/g, '');
  const entityDir = path.resolve(rootDir, safeFolder);

  if (!entityDir.startsWith(rootDir + path.sep)) {
    throw new Error('Invalid private storage path');
  }

  await fs.promises.mkdir(entityDir, { recursive: true });
  const absTarget = path.resolve(entityDir, storedName);
  if (!absTarget.startsWith(entityDir + path.sep)) {
    throw new Error('Invalid attachment filename');
  }

  await fs.promises.writeFile(absTarget, file.buffer);

  return {
    originalName,
    storedName,
    mimeType: file.mimetype || 'application/octet-stream',
    extension: ext,
    fileSize: file.size,
    storagePath: path.posix.join(safeFolder, storedName),
  };
}

export async function savePrivateTaskFile(
  taskUuid: string,
  file: Express.Multer.File
): Promise<SavedPrivateFileResult> {
  return savePrivateFileToDir(TASK_PRIVATE_STORAGE_DIR, taskUuid, file);
}

export function resolvePrivateFilePathInDir(rootDir: string, storagePath: string): string | null {
  const normalized = path.normalize(storagePath);
  const absPath = path.resolve(rootDir, normalized);
  if (!absPath.startsWith(rootDir + path.sep)) {
    return null;
  }
  return absPath;
}

export function resolvePrivateTaskFilePath(storagePath: string): string | null {
  return resolvePrivateFilePathInDir(TASK_PRIVATE_STORAGE_DIR, storagePath);
}

export function createPrivateFilesUploadMiddleware(options: {
  maxSizeMB: number;
  maxFiles: number;
  fieldName?: string;
}) {
  const { maxSizeMB, maxFiles, fieldName = 'files' } = options;
  const maxSizeBytes = maxSizeMB * 1024 * 1024;
  const uploader = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxSizeBytes,
      files: maxFiles,
    },
    fileFilter: (_req, file, cb) => {
      const errorMsg = validateTaskFileMeta(file);
      if (errorMsg) {
        cb(new Error(errorMsg));
        return;
      }
      cb(null, true);
    },
  });

  return (req: Request, res: Response, next: NextFunction): void => {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('multipart/form-data')) {
      next();
      return;
    }

    uploader.array(fieldName, maxFiles)(req, res, (err: any) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            res.status(400).json({
              success: false,
              message: `File size exceeds the ${maxSizeMB} MB limit per file.`,
            });
            return;
          }
          if (err.code === 'LIMIT_FILE_COUNT') {
            res.status(400).json({
              success: false,
              message: `Maximum ${maxFiles} files can be uploaded at once.`,
            });
            return;
          }
        }
        res.status(400).json({
          success: false,
          message: err?.message || 'Invalid file upload.',
        });
        return;
      }

      const uploadedFiles = (req.files as Express.Multer.File[]) || [];
      for (const file of uploadedFiles) {
        const sigErr = validateTaskFileSignature(file);
        if (sigErr) {
          res.status(400).json({ success: false, message: sigErr });
          return;
        }
      }

      next();
    });
  };
}

export const taskFilesUploadMiddleware = createPrivateFilesUploadMiddleware({
  maxSizeMB: TASK_UPLOAD_MAX_SIZE_MB,
  maxFiles: TASK_UPLOAD_MAX_FILES,
  fieldName: 'files',
});
