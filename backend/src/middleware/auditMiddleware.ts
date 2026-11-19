import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from './authMiddleware';

export async function logAudit(
  req: AuthenticatedRequest,
  action: string,
  entity: string,
  entityId?: string,
  oldValues?: any,
  newValues?: any
): Promise<void> {
  try {
    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket?.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || 'Unknown';

    await prisma.auditLog.create({
      data: {
        userId: req.user?.userId || null,
        ipAddress,
        userAgent,
        action,
        entity,
        entityId: entityId || null,
        oldValues: oldValues ? JSON.stringify(oldValues) : null,
        newValues: newValues ? JSON.stringify(newValues) : null,
      },
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}
