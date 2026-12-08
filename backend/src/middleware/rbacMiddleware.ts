import { Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import { AuthenticatedRequest } from './authMiddleware';
import { ModuleKey, PermissionAction } from '../config/rbacCatalog';
import { ClientModuleKey } from '../config/clientRbacCatalog';
import { RbacService } from '../services/rbacService';
import { ClientRbacService } from '../services/clientRbacService';
import { prisma } from '../config/prisma';
import { logAudit } from './auditMiddleware';

/**
 * Require the authenticated caller to currently hold an active SUPER_ADMIN role in PostgreSQL.
 * Never relies purely on client state or potentially stale JWT claims.
 */
export function requireDatabaseSuperAdmin() {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Unauthorized. Authentication required.' });
        return;
      }

      const dbUser = await prisma.user.findUnique({
        where: { id: req.user.userId },
        select: { id: true, role: true, isActive: true, deletedAt: true },
      });

      if (!dbUser || !dbUser.isActive || dbUser.deletedAt || dbUser.role !== Role.SUPER_ADMIN) {
        await logAudit(req, 'RBAC_UNAUTHORIZED_ATTEMPT', 'ROLE_ACCESS_POLICY', req.user.userId, null, {
          claimedRole: req.user.role,
          actualDbRole: dbUser?.role || 'UNKNOWN',
          path: req.originalUrl,
        });
        res.status(403).json({
          success: false,
          message: 'Forbidden: Only active Super Admin accounts can view or modify RBAC policies.',
        });
        return;
      }

      next();
    } catch (error) {
      console.error('Super Admin DB verification error:', error);
      res.status(500).json({ success: false, message: 'Authorization verification failed' });
    }
  };
}

/**
 * Require one of the specified static roles (Super Admin always passes)
 */
export function requireRoles(...allowedRoles: Role[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized. Authentication required.' });
      return;
    }

    if (req.user.role === Role.SUPER_ADMIN) {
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

/**
 * Dynamic Role Access Policy enforcement backed by PostgreSQL RolePermission table.
 * SUPER_ADMIN always retains unrestricted access.
 */
export function requirePermission(moduleKey: ModuleKey, action: PermissionAction = 'view') {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Unauthorized. Authentication required.' });
        return;
      }

      if (req.user.role === Role.SUPER_ADMIN) {
        next();
        return;
      }

      const allowed = await RbacService.hasEffectivePermission(
        req.user.userId,
        req.user.role,
        moduleKey,
        action
      );
      if (!allowed) {
        res.status(403).json({
          success: false,
          message: `Forbidden: You do not have "${action.toUpperCase()}" permission for module "${moduleKey}".`,
        });
        return;
      }

      next();
    } catch (error) {
      console.error('RBAC permission check error:', error);
      res.status(500).json({ success: false, message: 'Permission verification failed' });
    }
  };
}

/**
 * Require at least one of the listed (moduleKey, action) permissions.
 * Useful for shared lookup/document endpoints referenced across multiple CRM modules.
 */
export function requireAnyPermission(
  checks: Array<{ moduleKey: ModuleKey; action?: PermissionAction }>
) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Unauthorized. Authentication required.' });
        return;
      }

      if (req.user.role === Role.SUPER_ADMIN) {
        next();
        return;
      }

      for (const item of checks) {
        const ok = await RbacService.hasEffectivePermission(
          req.user.userId,
          req.user.role,
          item.moduleKey,
          item.action || 'view'
        );
        if (ok) {
          next();
          return;
        }
      }

      res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to access this resource.',
      });
    } catch (error) {
      console.error('RBAC multi-permission check error:', error);
      res.status(500).json({ success: false, message: 'Permission verification failed' });
    }
  };
}

/**
 * Require at least one viewable section inside System Configuration & Backup Center.
 */
export function requireAnySettingsPermission() {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Unauthorized. Authentication required.' });
        return;
      }

      if (req.user.role === Role.SUPER_ADMIN) {
        next();
        return;
      }

      const allowed = await RbacService.hasAnyEffectiveSettingsView(req.user.userId, req.user.role);
      if (!allowed) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have View Access to any System Configuration section.',
        });
        return;
      }

      next();
    } catch (error) {
      console.error('RBAC settings permission check error:', error);
      res.status(500).json({ success: false, message: 'Permission verification failed' });
    }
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
    return {};
  }

  if (req.user.role === Role.SALES_MANAGER) {
    return {};
  }

  if (req.user.role === Role.EMPLOYEE) {
    return {
      assignedToId: req.user.userId,
    };
  }

  if (req.user.role === Role.CLIENT) {
    return { id: 'FORBIDDEN_CLIENT_ACCESS' };
  }

  return { id: 'FORBIDDEN_UNKNOWN_ROLE' };
}

/**
 * Enforce granular Client Portal permission(s) backed by ClientPortalPolicy & ClientPermissionOverride.
 * Supports multiple checks (ALL must pass) so linked modules (e.g. PORTAL_PROPOSALS + PORTAL_PROPOSAL_RESPONSE)
 * are jointly enforced.
 */
export function requireClientPermission(
  checks:
    | { moduleKey: ClientModuleKey; action: string }
    | Array<{ moduleKey: ClientModuleKey; action: string }>
) {
  const checkList = Array.isArray(checks) ? checks : [checks];

  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Unauthorized. Authentication required.' });
        return;
      }

      if (req.user.role === Role.SUPER_ADMIN) {
        next();
        return;
      }

      if (req.user.role !== Role.CLIENT) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: This endpoint is restricted to Client Portal accounts.',
        });
        return;
      }

      for (const item of checkList) {
        const allowed = await ClientRbacService.hasClientPermission(
          req.user.userId,
          req.user.role,
          item.moduleKey,
          item.action
        );
        if (!allowed) {
          res.status(403).json({
            success: false,
            message: `Forbidden: Client permission "${item.action}" in module "${item.moduleKey}" is disabled or revoked.`,
          });
          return;
        }
      }

      next();
    } catch (error) {
      console.error('Client RBAC permission check error:', error);
      res.status(500).json({ success: false, message: 'Client permission verification failed' });
    }
  };
}
