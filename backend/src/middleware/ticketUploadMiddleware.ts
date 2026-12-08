import path from 'path';
import {
  createPrivateFilesUploadMiddleware,
  resolvePrivateFilePathInDir,
  savePrivateFileToDir,
  SavedPrivateFileResult,
} from './taskUploadMiddleware';

export const TICKET_UPLOAD_MAX_SIZE_MB = Math.max(
  1,
  parseInt(process.env.TICKET_UPLOAD_MAX_SIZE_MB || '15', 10) || 15
);
export const TICKET_UPLOAD_MAX_FILES = Math.max(
  1,
  parseInt(process.env.TICKET_UPLOAD_MAX_FILES || '5', 10) || 5
);

export const TICKET_PRIVATE_STORAGE_DIR = path.resolve(
  __dirname,
  '../../private_storage/tickets'
);

export const ticketFilesUploadMiddleware = createPrivateFilesUploadMiddleware({
  maxSizeMB: TICKET_UPLOAD_MAX_SIZE_MB,
  maxFiles: TICKET_UPLOAD_MAX_FILES,
  fieldName: 'files',
});

export async function savePrivateTicketFile(
  ticketUuid: string,
  file: Express.Multer.File
): Promise<SavedPrivateFileResult> {
  return savePrivateFileToDir(TICKET_PRIVATE_STORAGE_DIR, ticketUuid, file);
}

export function resolvePrivateTicketFilePath(storagePath: string): string | null {
  return resolvePrivateFilePathInDir(TICKET_PRIVATE_STORAGE_DIR, storagePath);
}
