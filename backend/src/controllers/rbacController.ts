import { Response } from 'express';
import { Role } from '@prisma/client';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { RbacError, RbacService } from '../services/rbacService';
import { ClientRbacService } from '../services/clientRbacService';
import { CLIENT_PORTAL_MODULES } from '../config/clientRbacCatalog';
import { logAudit, sanitizeStoredJsonString } from '../middleware/auditMiddleware';
import { EDITABLE_MATRIX_ROLES } from '../config/rbacCatalog';

export class RbacController {
  /**
   * Return the authenticated user's live resolved effective module permissions
   */
  static async getMyPermissions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const access = await RbacService.getEffectivePermissionsForUser(
        req.user.userId,
        req.user.role
      );
      const { modules } = RbacService.getControlCenterMetadata();

      let clientPermissions: Record<string, unknown> | undefined;
      let clientModules: typeof CLIENT_PORTAL_MODULES | undefined;

      if (req.user.role === Role.CLIENT) {
        const clientAccess = await ClientRbacService.getEffectiveClientPermissions(req.user.userId);
        clientPermissions = clientAccess.effective;
        clientModules = CLIENT_PORTAL_MODULES;
      }

      res.json({
        success: true,
        data: {
          role: req.user.role,
          isSuperAdmin: req.user.role === Role.SUPER_ADMIN,
          permissions: access.effective,
          roleDefaults: access.roleDefaults,
          overrides: access.overrides,
          customizedModulesCount: access.customizedModulesCount,
          customizedActionsCount: access.customizedActionsCount,
          modules,
          ...(clientPermissions ? { clientPermissions, clientModules } : {}),
        },
      });
    } catch (error: any) {
      console.error('Get my permissions error:', error);
      res.status(500).json({ success: false, message: 'Failed to load user permissions' });
    }
  }

  /**
   * Full Role Access Policy Control Center matrix & audit logs (Super Admin Only)
   */
  static async getPolicies(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const [matrix, meta, auditLogs] = await Promise.all([
        RbacService.loadMatrix(),
        Promise.resolve(RbacService.getControlCenterMetadata()),
        import('../config/prisma').then(({ prisma }) =>
          prisma.auditLog.findMany({
            where: {
              entity: {
                in: ['ROLE_ACCESS_POLICY', 'EMPLOYEE_ACCESS_POLICY', 'CLIENT_ACCESS_POLICY'],
              },
            },
            include: {
              user: { select: { id: true, name: true, email: true, role: true, employeeId: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 80,
          })
        ),
      ]);

      res.json({
        success: true,
        data: {
          roles: meta.roles,
          editableRoles: meta.editableRoles,
          modules: meta.modules,
          matrix,
          auditLogs: auditLogs.map((l) => ({
            ...l,
            oldValues: sanitizeStoredJsonString(l.oldValues),
            newValues: sanitizeStoredJsonString(l.newValues),
          })),
        },
      });
    } catch (error: any) {
      console.error('Get RBAC policies error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve role access policies' });
    }
  }

  /**
   * Save updated role permission policies (Super Admin Only)
   */
  static async savePolicies(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { matrix } = req.body || {};
      if (!matrix || typeof matrix !== 'object' || Array.isArray(matrix)) {
        res.status(400).json({ success: false, message: 'Invalid permission matrix payload.' });
        return;
      }

      if (Role.SUPER_ADMIN in matrix) {
        // Ensure Super Admin permissions can never be restricted or altered
        delete matrix[Role.SUPER_ADMIN];
      }

      const { changes } = await RbacService.savePolicies(matrix, req.user!.userId);

      if (changes.length > 0) {
        await logAudit(
          req,
          'UPDATE_POLICIES',
          'ROLE_ACCESS_POLICY',
          undefined,
          changes.map((c) => ({ role: c.role, moduleKey: c.moduleKey, ...c.before })),
          changes.map((c) => ({ role: c.role, moduleKey: c.moduleKey, ...c.after }))
        );
      }

      const updatedMatrix = await RbacService.loadMatrix();

      res.json({
        success: true,
        message:
          changes.length > 0
            ? `Saved ${changes.length} role permission update(s) successfully.`
            : 'Policies verified (no permission changes detected).',
        data: {
          matrix: updatedMatrix,
          changedCount: changes.length,
        },
      });
    } catch (error: any) {
      console.error('Save RBAC policies error:', error);
      res.status(500).json({ success: false, message: error?.message || 'Failed to save RBAC policies' });
    }
  }

  /**
   * Reset all editable roles (or a single specified role) to default policies (Super Admin Only)
   */
  static async resetPolicies(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const rawRole = req.body?.role ? String(req.body.role).toUpperCase() : undefined;
      if (rawRole) {
        if (rawRole === Role.SUPER_ADMIN || rawRole === Role.CLIENT) {
          res.status(400).json({
            success: false,
            message: `Role ${rawRole} permissions cannot be modified or reset.`,
          });
          return;
        }
        if (!EDITABLE_MATRIX_ROLES.includes(rawRole as Role)) {
          res.status(400).json({ success: false, message: `Unknown role "${rawRole}".` });
          return;
        }
      }

      const { resetRoles } = await RbacService.resetToDefaults(
        rawRole as Role | undefined,
        req.user!.userId
      );

      await logAudit(req, 'RESET_POLICIES', 'ROLE_ACCESS_POLICY', rawRole || 'ALL_ROLES', null, {
        resetRoles,
      });

      const updatedMatrix = await RbacService.loadMatrix();

      res.json({
        success: true,
        message: rawRole
          ? `Reset permissions for ${rawRole.replace(/_/g, ' ')} to default settings.`
          : 'Reset all role permissions to default settings.',
        data: {
          matrix: updatedMatrix,
          resetRoles,
        },
      });
    } catch (error: any) {
      console.error('Reset RBAC policies error:', error);
      res.status(500).json({ success: false, message: error?.message || 'Failed to reset RBAC policies' });
    }
  }

  /**
   * List internal staff accounts with current access summaries (Super Admin Only)
   */
  static async listEmployees(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const role = typeof req.query.role === 'string' ? req.query.role : undefined;

      const employees = await RbacService.listEmployeesForRbac({ search, role });
      res.json({
        success: true,
        data: { employees },
      });
    } catch (error: any) {
      console.error('List RBAC employees error:', error);
      res.status(500).json({ success: false, message: 'Failed to load staff directory' });
    }
  }

  /**
   * Load full role defaults, overrides, and effective permissions for a single employee (Super Admin Only)
   */
  static async getEmployeeAccess(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = String(req.params.userId || '');
      const profile = await RbacService.getEmployeeAccessProfile(userId);
      res.json({
        success: true,
        data: profile,
      });
    } catch (error: any) {
      if (error instanceof RbacError) {
        res.status(error.statusCode).json({ success: false, message: error.message });
        return;
      }
      console.error('Get employee access error:', error);
      res.status(500).json({ success: false, message: 'Failed to load employee permissions' });
    }
  }

  /**
   * Save per-employee 3-state permission overrides transactionally (Super Admin Only)
   */
  static async saveEmployeeOverrides(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = String(req.params.userId || '');
      const { overrides } = req.body || {};
      if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
        res.status(400).json({ success: false, message: 'Invalid employee overrides payload.' });
        return;
      }

      const { targetUser, changes, profile } = await RbacService.saveEmployeeOverrides(
        userId,
        overrides,
        req.user!.userId
      );

      if (changes.length > 0) {
        await logAudit(
          req,
          'UPDATE_EMPLOYEE_OVERRIDES',
          'EMPLOYEE_ACCESS_POLICY',
          targetUser.id,
          changes.map((c) => ({
            employeeEmail: targetUser.email,
            employeeName: targetUser.name,
            moduleKey: c.moduleKey,
            ...c.before,
          })),
          changes.map((c) => ({
            employeeEmail: targetUser.email,
            employeeName: targetUser.name,
            moduleKey: c.moduleKey,
            ...c.after,
          }))
        );
      }

      res.json({
        success: true,
        message:
          changes.length > 0
            ? `Saved ${changes.length} module permission override(s) for ${targetUser.name}.`
            : `Verified permissions for ${targetUser.name} (no changes detected).`,
        data: {
          ...profile,
          changedCount: changes.length,
        },
      });
    } catch (error: any) {
      if (error instanceof RbacError) {
        res.status(error.statusCode).json({ success: false, message: error.message });
        return;
      }
      console.error('Save employee overrides error:', error);
      res.status(500).json({ success: false, message: 'Failed to save employee permissions' });
    }
  }

  /**
   * Reset all individual overrides for an employee back to their Role Defaults (Super Admin Only)
   */
  static async resetEmployeeOverrides(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = String(req.params.userId || '');
      const { targetUser, clearedCount, profile } = await RbacService.resetEmployeeOverrides(
        userId,
        req.user!.userId
      );

      await logAudit(
        req,
        'RESET_EMPLOYEE_OVERRIDES',
        'EMPLOYEE_ACCESS_POLICY',
        targetUser.id,
        null,
        {
          employeeName: targetUser.name,
          employeeEmail: targetUser.email,
          role: targetUser.role,
          clearedOverridesCount: clearedCount,
        }
      );

      res.json({
        success: true,
        message: `Reset ${targetUser.name} back to ${targetUser.role.replace(/_/g, ' ')} role defaults.`,
        data: {
          ...profile,
          clearedCount,
        },
      });
    } catch (error: any) {
      if (error instanceof RbacError) {
        res.status(error.statusCode).json({ success: false, message: error.message });
        return;
      }
      console.error('Reset employee overrides error:', error);
      res.status(500).json({ success: false, message: 'Failed to reset employee permissions' });
    }
  }

  /**
   * Copy effective access profile from another employee onto target employee (Super Admin Only)
   */
  static async copyEmployeeOverrides(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const targetUserId = String(req.params.userId || '');
      const sourceUserId = String(req.body?.sourceUserId || '');
      if (!sourceUserId) {
        res.status(400).json({ success: false, message: 'sourceUserId is required.' });
        return;
      }

      const { sourceUser, targetUser, changes, profile } = await RbacService.copyEmployeeOverrides(
        sourceUserId,
        targetUserId,
        req.user!.userId
      );

      await logAudit(
        req,
        'COPY_EMPLOYEE_OVERRIDES',
        'EMPLOYEE_ACCESS_POLICY',
        targetUser.id,
        null,
        {
          sourceUserId: sourceUser.id,
          sourceEmail: sourceUser.email,
          targetUserId: targetUser.id,
          targetEmail: targetUser.email,
          changedModulesCount: changes.length,
        }
      );

      res.json({
        success: true,
        message: `Copied access profile from ${sourceUser.name} to ${targetUser.name}.`,
        data: {
          ...profile,
          changedCount: changes.length,
        },
      });
    } catch (error: any) {
      if (error instanceof RbacError) {
        res.status(error.statusCode).json({ success: false, message: error.message });
        return;
      }
      console.error('Copy employee overrides error:', error);
      res.status(500).json({ success: false, message: 'Failed to copy employee permissions' });
    }
  }

  /**
   * Client Portal Role Policies & Modules (Super Admin Only — kept separate from staff RBAC)
   */
  static async getClientPolicies(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const [policies, auditLogs] = await Promise.all([
        ClientRbacService.loadClientRolePolicies(),
        import('../config/prisma').then(({ prisma }) =>
          prisma.auditLog.findMany({
            where: { entity: 'CLIENT_ACCESS_POLICY' },
            include: {
              user: { select: { id: true, name: true, email: true, role: true, employeeId: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 50,
          })
        ),
      ]);

      res.json({
        success: true,
        data: {
          modules: CLIENT_PORTAL_MODULES,
          policies,
          auditLogs: auditLogs.map((l) => ({
            ...l,
            oldValues: sanitizeStoredJsonString(l.oldValues),
            newValues: sanitizeStoredJsonString(l.newValues),
          })),
        },
      });
    } catch (error: any) {
      console.error('Get Client RBAC policies error:', error);
      res.status(500).json({ success: false, message: 'Failed to load Client Portal permissions' });
    }
  }

  static async saveClientPolicies(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { policies } = req.body || {};
      if (!policies || typeof policies !== 'object' || Array.isArray(policies)) {
        res.status(400).json({ success: false, message: 'Invalid Client Portal policy payload.' });
        return;
      }

      const { changes } = await ClientRbacService.saveClientRolePolicies(policies, req.user!.userId);

      if (changes.length > 0) {
        await logAudit(
          req,
          'UPDATE_CLIENT_POLICIES',
          'CLIENT_ACCESS_POLICY',
          'CLIENT',
          changes.map((c) => ({ moduleKey: c.moduleKey, ...c.before })),
          changes.map((c) => ({ moduleKey: c.moduleKey, ...c.after }))
        );
      }

      const updatedPolicies = await ClientRbacService.loadClientRolePolicies();
      res.json({
        success: true,
        message:
          changes.length > 0
            ? `Saved ${changes.length} Client Portal module policy update(s).`
            : 'Client Portal policies verified (no changes detected).',
        data: {
          policies: updatedPolicies,
          changedCount: changes.length,
        },
      });
    } catch (error: any) {
      console.error('Save Client RBAC policies error:', error);
      res.status(500).json({ success: false, message: error?.message || 'Failed to save Client Portal policies' });
    }
  }

  static async resetClientPolicies(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { resetModules } = await ClientRbacService.resetClientRolePolicies(req.user!.userId);

      await logAudit(req, 'RESET_CLIENT_POLICIES', 'CLIENT_ACCESS_POLICY', 'CLIENT', null, {
        resetModules,
      });

      const updatedPolicies = await ClientRbacService.loadClientRolePolicies();
      res.json({
        success: true,
        message: 'Client Portal permissions reset to default settings.',
        data: {
          policies: updatedPolicies,
          resetModules,
        },
      });
    } catch (error: any) {
      console.error('Reset Client RBAC policies error:', error);
      res.status(500).json({ success: false, message: error?.message || 'Failed to reset Client Portal policies' });
    }
  }

  static async listClientAccounts(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const clients = await ClientRbacService.listClientAccountsForRbac(search);
      res.json({
        success: true,
        data: { clients },
      });
    } catch (error: any) {
      console.error('List RBAC client accounts error:', error);
      res.status(500).json({ success: false, message: 'Failed to load Client Portal accounts' });
    }
  }

  static async getClientAccountAccess(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = String(req.params.userId || '');
      const profile = await ClientRbacService.getClientAccountAccessProfile(userId);
      res.json({ success: true, data: profile });
    } catch (error: any) {
      if (error instanceof RbacError) {
        res.status(error.statusCode).json({ success: false, message: error.message });
        return;
      }
      console.error('Get client account access error:', error);
      res.status(500).json({ success: false, message: 'Failed to load client account permissions' });
    }
  }

  static async saveClientAccountOverrides(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = String(req.params.userId || '');
      const { overrides } = req.body || {};
      if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
        res.status(400).json({ success: false, message: 'Invalid client overrides payload.' });
        return;
      }

      const { targetUser, changes, profile } = await ClientRbacService.saveClientAccountOverrides(
        userId,
        overrides,
        req.user!.userId
      );

      if (changes.length > 0) {
        await logAudit(
          req,
          'UPDATE_CLIENT_OVERRIDES',
          'CLIENT_ACCESS_POLICY',
          targetUser.id,
          changes.map((c) => ({
            clientEmail: targetUser.email,
            clientName: targetUser.name,
            moduleKey: c.moduleKey,
            ...c.before,
          })),
          changes.map((c) => ({
            clientEmail: targetUser.email,
            clientName: targetUser.name,
            moduleKey: c.moduleKey,
            ...c.after,
          }))
        );
      }

      res.json({
        success: true,
        message:
          changes.length > 0
            ? `Saved ${changes.length} Client Portal permission override(s) for ${targetUser.name}.`
            : `Verified permissions for ${targetUser.name} (no changes detected).`,
        data: {
          ...profile,
          changedCount: changes.length,
        },
      });
    } catch (error: any) {
      if (error instanceof RbacError) {
        res.status(error.statusCode).json({ success: false, message: error.message });
        return;
      }
      console.error('Save client account overrides error:', error);
      res.status(500).json({ success: false, message: 'Failed to save client permissions' });
    }
  }

  static async resetClientAccountOverrides(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = String(req.params.userId || '');
      const { targetUser, clearedCount, profile } = await ClientRbacService.resetClientAccountOverrides(userId);

      await logAudit(req, 'RESET_CLIENT_OVERRIDES', 'CLIENT_ACCESS_POLICY', targetUser.id, null, {
        clientName: targetUser.name,
        clientEmail: targetUser.email,
        clearedOverridesCount: clearedCount,
      });

      res.json({
        success: true,
        message: `Reset ${targetUser.name} back to default CLIENT role permissions.`,
        data: {
          ...profile,
          clearedCount,
        },
      });
    } catch (error: any) {
      if (error instanceof RbacError) {
        res.status(error.statusCode).json({ success: false, message: error.message });
        return;
      }
      console.error('Reset client account overrides error:', error);
      res.status(500).json({ success: false, message: 'Failed to reset client permissions' });
    }
  }
}
