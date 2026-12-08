import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { NextFunction, Request, Response } from 'express';
import { validateTaskFileSignature } from './taskUploadMiddleware';
import { BRAND_ASSET_STORAGE_DIR } from '../services/settingsService';

const MAX_BRAND_ASSET_MB = 5;
const ALLOWED_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const ALLOWED_MIMES = new Set(['image/png', 'image/jpeg', 'image/pjpeg', 'image/webp']);

export type BrandAssetType = 'logo' | 'signature' | 'stamp';

export const BRAND_ASSET_SETTING_KEY: Record<BrandAssetType, string> = {
  logo: 'COMPANY_LOGO_PATH',
  signature: 'COMPANY_SIGNATURE_PATH',
  stamp: 'COMPANY_STAMP_PATH',
};

const uploader = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_BRAND_ASSET_MB * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(path.basename(file.originalname || '')).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
    if (!ALLOWED_EXTS.has(ext) || !ALLOWED_MIMES.has(mime)) {
      cb(new Error('Only PNG, JPG, JPEG, and WEBP image files are allowed for branding assets.'));
      return;
    }
    cb(null, true);
  },
});

export function brandAssetUploadMiddleware(req: Request, res: Response, next: NextFunction): void {
  uploader.single('file')(req, res, (err: any) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({
          success: false,
          message: `Brand asset exceeds the ${MAX_BRAND_ASSET_MB} MB limit.`,
        });
        return;
      }
      res.status(400).json({
        success: false,
        message: err?.message || 'Invalid brand asset upload.',
      });
      return;
    }

    if (!req.file) {
      res.status(400).json({ success: false, message: 'No image file provided.' });
      return;
    }

    const sigError = validateTaskFileSignature(req.file);
    if (sigError) {
      res.status(400).json({ success: false, message: sigError });
      return;
    }

    next();
  });
}

export function saveBrandAssetFile(assetType: BrandAssetType, file: Express.Multer.File): string {
  if (!fs.existsSync(BRAND_ASSET_STORAGE_DIR)) {
    fs.mkdirSync(BRAND_ASSET_STORAGE_DIR, { recursive: true });
  }
  const ext = path.extname(path.basename(file.originalname || '')).toLowerCase() || '.png';
  const storedName = `${assetType}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
  const targetPath = path.resolve(BRAND_ASSET_STORAGE_DIR, storedName);

  if (!targetPath.startsWith(BRAND_ASSET_STORAGE_DIR + path.sep)) {
    throw new Error('Invalid brand asset target path');
  }

  fs.writeFileSync(targetPath, file.buffer);
  return storedName;
}
