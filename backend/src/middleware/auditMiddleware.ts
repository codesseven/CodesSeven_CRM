import { Request } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from './authMiddleware';

const SENSITIVE_KEY_PATTERN =
  /(password|passhash|passwordhash|token|refreshtoken|accesstoken|secret|apikey|api_key|authorization|cookie|privatekey|otp|pin|cvv|smtp_pass|whatsapp_access_token|whatsapp_verify_token|twofactorsecret|twofactorbackupcodes)/i;

/**
 * Recursively redact passwords, tokens, and secrets before persisting or displaying audit payloads.
 */
export function sanitizeAuditPayload(value: any, depth = 0): any {
  if (value === null || value === undefined) return value;
  if (depth > 6) return '[TRUNCATED]';

  if (typeof value === 'string') {
    // Scrub Bearer tokens if present inside strings
    if (/^Bearer\s+[A-Za-z0-9\-._~+/]+=*$/i.test(value.trim())) {
      return 'Bearer [REDACTED]';
    }
    return value;
  }

  if (typeof value !== 'object') return value;
  if (value instanceof Date) return value.toISOString();

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeAuditPayload(item, depth + 1));
  }

  const sanitized: Record<string, any> = {};
  for (const [key, val] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitized[key] = '[REDACTED]';
    } else {
      sanitized[key] = sanitizeAuditPayload(val, depth + 1);
    }
  }
  return sanitized;
}

export function sanitizeStoredJsonString(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return JSON.stringify(sanitizeAuditPayload(parsed));
  } catch {
    return raw;
  }
}

export function extractClientIp(req?: Request): string {
  if (!req) return '127.0.0.1';
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return String(forwarded[0]).trim();
  }
  return req.socket?.remoteAddress || req.ip || '127.0.0.1';
}

export async function logAudit(
  req: AuthenticatedRequest | Request,
  action: string,
  entity: string,
  entityId?: string,
  oldValues?: any,
  newValues?: any,
  overrideUserId?: string | null
): Promise<void> {
  try {
    const ipAddress = extractClientIp(req);
    const userAgent = String(req.headers['user-agent'] || 'Unknown').slice(0, 500);
    const authReq = req as AuthenticatedRequest;
    const resolvedUserId =
      overrideUserId !== undefined ? overrideUserId : authReq.user?.userId || null;

    const cleanOld =
      oldValues !== undefined && oldValues !== null
        ? JSON.stringify(sanitizeAuditPayload(oldValues))
        : null;
    const cleanNew =
      newValues !== undefined && newValues !== null
        ? JSON.stringify(sanitizeAuditPayload(newValues))
        : null;

    await prisma.auditLog.create({
      data: {
        userId: resolvedUserId,
        ipAddress,
        userAgent,
        action: String(action).toUpperCase().trim(),
        entity: String(entity).toUpperCase().trim(),
        entityId: entityId || null,
        oldValues: cleanOld,
        newValues: cleanNew,
      },
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}
