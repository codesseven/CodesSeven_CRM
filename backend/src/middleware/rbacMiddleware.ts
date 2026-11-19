import { Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import { AuthenticatedRequest } from './authMiddleware';

/**
 * Require one of the specified roles
 */
export function requireRoles(...allowedRoles: Role[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized. Authentication required.' });
      return;
    }

    if (req.user.role === Role.SUPER_ADMIN) {
      // Super Admin has universal override
      next();
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: `Forbidden: You do not have permission to perform this action. Required role: [${allowedRoles.join(', ')}]`,
      });
      return;
    }

    next();
  };
}

export const STAFF_ROLES: Role[] = [
  Role.SUPER_ADMIN,
  Role.ADMIN,
  Role.SALES_MANAGER,
  Role.EMPLOYEE,
  Role.ACCOUNTS,
];

export function requireStaff() {
  return requireRoles(...STAFF_ROLES);
}

/**
 * Filter query or check ownership for EMPLOYEE role.
 * Super Admin, Admin, and Sales Manager have broader access.
 * Regular employees only see assigned records.
 */
export function getRecordScopeFilter(req: AuthenticatedRequest): { assignedToId?: string; createdById?: string } | {} {
  if (!req.user) return { id: 'FORBIDDEN_ANONYMOUS' };

  if (req.user.role === Role.SUPER_ADMIN || req.user.role === Role.ADMIN || req.user.role === Role.ACCOUNTS) {
    return {}; // Full access
  }

  if (req.user.role === Role.SALES_MANAGER) {
    // Sales managers can access their team records
    return {};
  }

  if (req.user.role === Role.EMPLOYEE) {
    // Strictly restrict to assigned records
    return {
      OR: [
        { assignedToId: req.user.userId },
        { createdById: req.user.userId },
      ],
    };
  }

  // Clients must never match staff records
  if (req.user.role === Role.CLIENT) {
    return { id: 'FORBIDDEN_CLIENT_ACCESS' };
  }

  return { id: 'FORBIDDEN_UNKNOWN_ROLE' };
}
