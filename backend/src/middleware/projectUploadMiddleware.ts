import path from 'path';
import {
  createPrivateFilesUploadMiddleware,
  resolvePrivateFilePathInDir,
  savePrivateFileToDir,
  SavedPrivateFileResult,
} from './taskUploadMiddleware';

export const PROJECT_UPLOAD_MAX_SIZE_MB = Math.max(
  1,
  parseInt(process.env.PROJECT_UPLOAD_MAX_SIZE_MB || '25', 10) || 25
);
export const PROJECT_UPLOAD_MAX_FILES = Math.max(
  1,
  parseInt(process.env.PROJECT_UPLOAD_MAX_FILES || '10', 10) || 10
);

/**
 * Private disk directory outside Express static mounts (/uploads, /storage)
 * so project documents are accessible only through RBAC-enforced endpoints.
 */
export const PROJECT_PRIVATE_STORAGE_DIR = path.resolve(__dirname, '../../private_storage/projects');

export const projectFilesUploadMiddleware = createPrivateFilesUploadMiddleware({
  maxSizeMB: PROJECT_UPLOAD_MAX_SIZE_MB,
  maxFiles: PROJECT_UPLOAD_MAX_FILES,
  fieldName: 'files',
});

export async function savePrivateProjectFile(
  projectUuid: string,
  file: Express.Multer.File
): Promise<SavedPrivateFileResult> {
  return savePrivateFileToDir(PROJECT_PRIVATE_STORAGE_DIR, projectUuid, file);
}

export function resolvePrivateProjectFilePath(storagePath: string): string | null {
  return resolvePrivateFilePathInDir(PROJECT_PRIVATE_STORAGE_DIR, storagePath);
}
