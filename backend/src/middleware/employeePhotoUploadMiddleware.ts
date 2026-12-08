import path from 'path';
import multer from 'multer';
import { NextFunction, Request, Response } from 'express';
import {
  resolvePrivateFilePathInDir,
  savePrivateFileToDir,
  SavedPrivateFileResult,
  validateTaskFileSignature,
} from './taskUploadMiddleware';

export const EMPLOYEE_PHOTO_STORAGE_DIR = path.resolve(__dirname, '../../private_storage/avatars');
const MAX_PHOTO_MB = 5;
const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/pjpeg', 'image/png', 'image/webp']);

const photoUploader = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PHOTO_MB * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(path.basename(file.originalname || '')).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
    if (!ALLOWED_IMAGE_EXTS.has(ext) || !ALLOWED_IMAGE_MIMES.has(mime)) {
      cb(new Error('Only JPG, JPEG, PNG, and WEBP image files are allowed for profile photos.'));
      return;
    }
    cb(null, true);
  },
});

export function employeePhotoUploadMiddleware(req: Request, res: Response, next: NextFunction): void {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.includes('multipart/form-data')) {
    next();
    return;
  }

  photoUploader.single('photo')(req, res, (err: any) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({
          success: false,
          message: `Profile photo exceeds the ${MAX_PHOTO_MB} MB limit.`,
        });
        return;
      }
      res.status(400).json({
        success: false,
        message: err?.message || 'Invalid profile photo upload.',
      });
      return;
    }

    if (req.file) {
      const sigErr = validateTaskFileSignature(req.file);
      if (sigErr) {
        res.status(400).json({ success: false, message: sigErr });
        return;
      }
    }

    next();
  });
}

export async function saveEmployeePhoto(
  userUuid: string,
  file: Express.Multer.File
): Promise<SavedPrivateFileResult> {
  return savePrivateFileToDir(EMPLOYEE_PHOTO_STORAGE_DIR, userUuid, file);
}

export function resolveEmployeePhotoPath(storagePath: string): string | null {
  return resolvePrivateFilePathInDir(EMPLOYEE_PHOTO_STORAGE_DIR, storagePath);
}
