import { OverrideState, Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import {
  CLIENT_PORTAL_MODULE_MAP,
  CLIENT_PORTAL_MODULES,
  ClientModuleKey,
  ClientModuleOverrideStateObj,
  ClientModulePolicyState,
  ClientPermissionDecision,
  getDefaultClientPortalPolicies,
  getEmptyClientOverrides,
  normalizeClientModulePolicy,
  normalizeClientOverride,
  resolveEffectiveClientModulePolicy,
} from '../config/clientRbacCatalog';
import { RbacError } from './rbacService';

export type ClientPolicyMatrix = Record<ClientModuleKey, ClientModulePolicyState>;

export class ClientRbacService {
  private static seededOnce = false;

  static invalidateCache(): void {
    // Queries run directly against PostgreSQL so Super Admin updates take effect immediately.
  }

  private static toBooleanSummaryFlags(policy: ClientModulePolicyState) {
    const perms = policy.permissions || {};
    const isAllow = (k: string) => perms[k] === 'ALLOW';
    return {
      canView:
        policy.enabled &&
        (isAllow('view') ||
          isAllow('viewOwnInvoices') ||
          isAllow('viewOwnProjects') ||
          isAllow('viewOwnTickets') ||
          isAllow('viewProfile') ||
          isAllow('acceptReject') ||
          isAllow('approve') ||
          isAllow('submitUtr') ||
          isAllow('downloadDeliverables')),
      canCreate:
        policy.enabled &&
        (isAllow('createTickets') || isAllow('submitUtr') || isAllow('replyTickets')),
      canEdit:
        policy.enabled &&
        (isAllow('editContactDetails') ||
          isAllow('changePassword') ||
          isAllow('requestRevision') ||
          isAllow('submitFeedback') ||
          isAllow('editPaymentRecords') ||
          isAllow('modifyInternalRecords')),
      canDelete:
        policy.enabled &&
        (isAllow('delete') || isAllow('deletePaymentRecords') || isAllow('deleteTickets')),
      canExport:
        policy.enabled &&
        (isAllow('downloadPdf') ||
          isAllow('downloadInvoices') ||
          isAllow('viewPaymentReceipts') ||
          isAllow('downloadDeliverables')),
      canManage:
        policy.enabled &&
        (isAllow('acceptReject') || isAllow('approve') || perms.changeLegalGstInfo === 'ALLOW'),
    };
  }

  /**
   * Seed missing default Client Portal policies in PostgreSQL and register all 11 modules
   * inside PermissionModule under category CLIENT_PORTAL (kept separate from staff modules).
   */
  static async ensureDefaultClientPolicies(): Promise<void> {
    const defaults = getDefaultClientPortalPolicies();

    await prisma.clientPortalPolicy.createMany({
      data: CLIENT_PORTAL_MODULES.map((mod) => ({
        moduleKey: mod.key,
        enabled: defaults[mod.key].enabled,
        permissions: defaults[mod.key].permissions,
      })),
      skipDuplicates: true,
    });

    await prisma.rolePermission.createMany({
      data: CLIENT_PORTAL_MODULES.map((mod) => ({
        role: Role.CLIENT,
        moduleKey: mod.key,
        ...this.toBooleanSummaryFlags(defaults[mod.key]),
      })),
      skipDuplicates: true,
    });

    await prisma.$transaction(
      CLIENT_PORTAL_MODULES.map((mod) =>
        prisma.permissionModule.upsert({
          where: { moduleKey: mod.key },
          update: {
            moduleName: mod.label,
            category: 'CLIENT_PORTAL',
            subSection: mod.routePath,
            description: mod.description,
            availableActions: mod.actions.map((a) => a.key),
            isLocked: false,
            isActive: true,
            displayOrder: 100 + mod.order,
          },
          create: {
            moduleKey: mod.key,
            moduleName: mod.label,
            category: 'CLIENT_PORTAL',
            subSection: mod.routePath,
            description: mod.description,
            availableActions: mod.actions.map((a) => a.key),
            isLocked: false,
            isActive: true,
            displayOrder: 100 + mod.order,
          },
        })
      )
    );

    this.seededOnce = true;
  }

  static async loadClientRolePolicies(): Promise<ClientPolicyMatrix> {
    if (!this.seededOnce) {
      await this.ensureDefaultClientPolicies();
    }

    const rows = await prisma.clientPortalPolicy.findMany();
    const rowMap = new Map<string, (typeof rows)[number]>(rows.map((r) => [r.moduleKey, r]));
    const defaults = getDefaultClientPortalPolicies();

    const matrix = {} as ClientPolicyMatrix;
    for (const mod of CLIENT_PORTAL_MODULES) {
      const stored = rowMap.get(mod.key);
      if (stored) {
        matrix[mod.key] = normalizeClientModulePolicy(mod.key, stored.enabled, stored.permissions);
      } else {
        matrix[mod.key] = defaults[mod.key];
      }
    }

    return matrix;
  }

  static async saveClientRolePolicies(
    updates: Record<string, { enabled?: boolean; permissions?: Record<string, unknown> }>,
    updatedById: string
  ) {
    const current = await this.loadClientRolePolicies();
    const changes: Array<{
      moduleKey: ClientModuleKey;
      before: ClientModulePolicyState;
      after: ClientModulePolicyState;
    }> = [];

    const ops: Array<{ moduleKey: ClientModuleKey; policy: ClientModulePolicyState }> = [];

    for (const [keyStr, rawVal] of Object.entries(updates || {})) {
      const moduleKey = keyStr as ClientModuleKey;
      if (!CLIENT_PORTAL_MODULE_MAP.has(moduleKey) || !rawVal || typeof rawVal !== 'object') {
        continue;
      }

      const before = current[moduleKey];
      const after = normalizeClientModulePolicy(
        moduleKey,
        rawVal.enabled !== undefined ? rawVal.enabled : before.enabled,
        rawVal.permissions !== undefined ? rawVal.permissions : before.permissions
      );

      const changed =
        before.enabled !== after.enabled ||
        JSON.stringify(before.permissions) !== JSON.stringify(after.permissions);

      if (changed) {
        changes.push({ moduleKey, before, after });
      }
      ops.push({ moduleKey, policy: after });
    }

    await prisma.$transaction(async (tx) => {
      for (const op of ops) {
        await tx.clientPortalPolicy.upsert({
          where: { moduleKey: op.moduleKey },
          update: {
            enabled: op.policy.enabled,
            permissions: op.policy.permissions,
            updatedById,
          },
          create: {
            moduleKey: op.moduleKey,
            enabled: op.policy.enabled,
            permissions: op.policy.permissions,
            updatedById,
          },
        });

        await tx.rolePermission.upsert({
          where: {
            role_moduleKey: {
              role: Role.CLIENT,
              moduleKey: op.moduleKey,
            },
          },
          update: {
            ...this.toBooleanSummaryFlags(op.policy),
            updatedById,
          },
          create: {
            role: Role.CLIENT,
            moduleKey: op.moduleKey,
            ...this.toBooleanSummaryFlags(op.policy),
            updatedById,
          },
        });
      }
    });

    return { changes };
  }

  static async resetClientRolePolicies(updatedById: string) {
    const defaults = getDefaultClientPortalPolicies();

    await prisma.$transaction(async (tx) => {
      for (const mod of CLIENT_PORTAL_MODULES) {
        const policy = defaults[mod.key];
        await tx.clientPortalPolicy.upsert({
          where: { moduleKey: mod.key },
          update: {
            enabled: policy.enabled,
            permissions: policy.permissions,
            updatedById,
          },
          create: {
            moduleKey: mod.key,
            enabled: policy.enabled,
            permissions: policy.permissions,
            updatedById,
          },
        });

        await tx.rolePermission.upsert({
          where: {
            role_moduleKey: {
              role: Role.CLIENT,
              moduleKey: mod.key,
            },
          },
          update: {
            ...this.toBooleanSummaryFlags(policy),
            updatedById,
          },
          create: {
            role: Role.CLIENT,
            moduleKey: mod.key,
            ...this.toBooleanSummaryFlags(policy),
            updatedById,
          },
        });
      }
    });

    return { resetModules: CLIENT_PORTAL_MODULES.map((m) => m.key) };
  }

  static async loadClientUserOverrides(
    userId: string
  ): Promise<Record<ClientModuleKey, ClientModuleOverrideStateObj>> {
    const rows = await prisma.clientPermissionOverride.findMany({
      where: { userId },
    });
    const rowMap = new Map(rows.map((r) => [r.moduleKey, r]));
    const out = getEmptyClientOverrides();

    for (const mod of CLIENT_PORTAL_MODULES) {
      const row = rowMap.get(mod.key);
      if (row) {
        out[mod.key] = normalizeClientOverride(mod.key, row.enabledOverride, row.actionOverrides);
      }
    }
    return out;
  }

  static async getEffectiveClientPermissions(userId?: string): Promise<{
    effective: ClientPolicyMatrix;
    roleDefaults: ClientPolicyMatrix;
    overrides: Record<ClientModuleKey, ClientModuleOverrideStateObj>;
    customizedModulesCount: number;
    customizedActionsCount: number;
  }> {
    const roleDefaults = await this.loadClientRolePolicies();
    const overrides = userId
      ? await this.loadClientUserOverrides(userId)
      : getEmptyClientOverrides();

    const effective = {} as ClientPolicyMatrix;
    let customizedModulesCount = 0;
    let customizedActionsCount = 0;

    for (const mod of CLIENT_PORTAL_MODULES) {
      const ov = overrides[mod.key];
      effective[mod.key] = resolveEffectiveClientModulePolicy(mod.key, roleDefaults[mod.key], ov);

      let modCustom = ov.enabledOverride !== 'INHERIT' ? 1 : 0;
      for (const act of mod.actions) {
        if (ov.actionOverrides[act.key] && ov.actionOverrides[act.key] !== 'INHERIT') {
          modCustom += 1;
        }
      }
      if (modCustom > 0) {
        customizedModulesCount += 1;
        customizedActionsCount += modCustom;
      }
    }

    return {
      effective,
      roleDefaults,
      overrides,
      customizedModulesCount,
      customizedActionsCount,
    };
  }

  static async getClientPermissionDecision(
    userId: string | undefined,
    role: Role | undefined,
    moduleKey: ClientModuleKey,
    actionKey: string
  ): Promise<ClientPermissionDecision> {
    if (!role) return 'DENY';
    if (role === Role.SUPER_ADMIN) return 'ALLOW';
    if (role !== Role.CLIENT || !userId) return 'DENY';

    const { effective } = await this.getEffectiveClientPermissions(userId);
    const modPolicy = effective[moduleKey];
    if (!modPolicy || !modPolicy.enabled) return 'DENY';
    return modPolicy.permissions[actionKey] || 'DENY';
  }

  static async hasClientPermission(
    userId: string | undefined,
    role: Role | undefined,
    moduleKey: ClientModuleKey,
    actionKey: string
  ): Promise<boolean> {
    const decision = await this.getClientPermissionDecision(userId, role, moduleKey, actionKey);
    return decision === 'ALLOW';
  }

  static async isClientModuleEnabled(
    userId: string | undefined,
    role: Role | undefined,
    moduleKey: ClientModuleKey
  ): Promise<boolean> {
    if (!role) return false;
    if (role === Role.SUPER_ADMIN) return true;
    if (role !== Role.CLIENT || !userId) return false;

    const { effective } = await this.getEffectiveClientPermissions(userId);
    return Boolean(effective[moduleKey]?.enabled);
  }

  private static computeClientSummary(
    effective: ClientPolicyMatrix,
    overrides: Record<ClientModuleKey, ClientModuleOverrideStateObj>
  ) {
    let enabledModules = 0;
    let disabledModules = 0;
    let customizedModulesCount = 0;
    let customizedActionsCount = 0;

    for (const mod of CLIENT_PORTAL_MODULES) {
      if (effective[mod.key]?.enabled) enabledModules += 1;
      else disabledModules += 1;

      const ov = overrides[mod.key];
      let modCustom = ov.enabledOverride !== 'INHERIT' ? 1 : 0;
      for (const act of mod.actions) {
        if (ov.actionOverrides[act.key] && ov.actionOverrides[act.key] !== 'INHERIT') {
          modCustom += 1;
        }
      }
      if (modCustom > 0) {
        customizedModulesCount += 1;
        customizedActionsCount += modCustom;
      }
    }

    return {
      totalModules: CLIENT_PORTAL_MODULES.length,
      enabledModules,
      disabledModules,
      customizedModulesCount,
      customizedActionsCount,
    };
  }

  static async listClientAccountsForRbac(search?: string) {
    const roleDefaults = await this.loadClientRolePolicies();
    const whereClause: Record<string, unknown> = {
      deletedAt: null,
      role: Role.CLIENT,
    };

    if (search && search.trim()) {
      const q = search.trim();
      whereClause.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { clientProfile: { companyName: { contains: q, mode: 'insensitive' } } },
        { clientProfile: { clientId: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const users = await prisma.user.findMany({
      where: whereClause,
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        clientProfile: {
          select: {
            id: true,
            clientId: true,
            companyName: true,
            contactPerson: true,
            status: true,
            city: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    const userIds = users.map((u) => u.id);
    const allOverrides = userIds.length
      ? await prisma.clientPermissionOverride.findMany({
          where: { userId: { in: userIds } },
        })
      : [];

    const byUser = new Map<string, Map<string, (typeof allOverrides)[number]>>();
    for (const row of allOverrides) {
      if (!byUser.has(row.userId)) byUser.set(row.userId, new Map());
      byUser.get(row.userId)!.set(row.moduleKey, row);
    }

    return users.map((u) => {
      const userMap = byUser.get(u.id);
      const overrides = getEmptyClientOverrides();
      const effective = {} as ClientPolicyMatrix;

      for (const mod of CLIENT_PORTAL_MODULES) {
        const row = userMap?.get(mod.key);
        const ov = row
          ? normalizeClientOverride(mod.key, row.enabledOverride, row.actionOverrides)
          : overrides[mod.key];
        overrides[mod.key] = ov;
        effective[mod.key] = resolveEffectiveClientModulePolicy(mod.key, roleDefaults[mod.key], ov);
      }

      return {
        id: u.id,
        name: u.name,
        email: u.email,
        isActive: u.isActive,
        clientProfile: u.clientProfile || null,
        summary: this.computeClientSummary(effective, overrides),
      };
    });
  }

  static async getClientAccountAccessProfile(targetUserId: string) {
    const user = await prisma.user.findFirst({
      where: { id: targetUserId, deletedAt: null },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        clientProfile: {
          select: {
            id: true,
            clientId: true,
            companyName: true,
            contactPerson: true,
            status: true,
            city: true,
          },
        },
      },
    });

    if (!user) {
      throw new RbacError('Client portal account not found.', 404);
    }
    if (user.role !== Role.CLIENT) {
      throw new RbacError(
        'Target user is not a CLIENT account. Use Employee Permissions for staff accounts.',
        400
      );
    }

    const { effective, roleDefaults, overrides } = await this.getEffectiveClientPermissions(user.id);
    const summary = this.computeClientSummary(effective, overrides);

    return {
      clientUser: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        clientProfile: user.clientProfile || null,
      },
      roleDefaults,
      overrides,
      effective,
      summary,
    };
  }

  static async saveClientAccountOverrides(
    targetUserId: string,
    rawOverrides: Record<
      string,
      { enabledOverride?: string; actionOverrides?: Record<string, unknown> }
    >,
    updatedById: string
  ) {
    const targetUser = await prisma.user.findFirst({
      where: { id: targetUserId, deletedAt: null },
      select: { id: true, name: true, email: true, role: true },
    });

    if (!targetUser) {
      throw new RbacError('Client portal account not found.', 404);
    }
    if (targetUser.role !== Role.CLIENT) {
      throw new RbacError('Client permission overrides can only be saved for CLIENT accounts.', 400);
    }

    const existingOverrides = await this.loadClientUserOverrides(targetUserId);
    const changes: Array<{
      moduleKey: ClientModuleKey;
      before: ClientModuleOverrideStateObj;
      after: ClientModuleOverrideStateObj;
    }> = [];

    const toUpsert: Array<{ moduleKey: ClientModuleKey; ov: ClientModuleOverrideStateObj }> = [];
    const toDelete: ClientModuleKey[] = [];

    for (const [modKeyStr, rawVal] of Object.entries(rawOverrides || {})) {
      const moduleKey = modKeyStr as ClientModuleKey;
      if (!CLIENT_PORTAL_MODULE_MAP.has(moduleKey) || !rawVal || typeof rawVal !== 'object') {
        continue;
      }

      const before = existingOverrides[moduleKey];
      const after = normalizeClientOverride(
        moduleKey,
        rawVal.enabledOverride,
        rawVal.actionOverrides
      );

      if (JSON.stringify(before) !== JSON.stringify(after)) {
        changes.push({ moduleKey, before, after });
      }

      const isAllInherit =
        after.enabledOverride === 'INHERIT' &&
        Object.values(after.actionOverrides).every((v) => v === 'INHERIT');

      if (isAllInherit) {
        toDelete.push(moduleKey);
      } else {
        toUpsert.push({ moduleKey, ov: after });
      }
    }

    await prisma.$transaction(async (tx) => {
      if (toDelete.length > 0) {
        await tx.clientPermissionOverride.deleteMany({
          where: {
            userId: targetUserId,
            moduleKey: { in: toDelete },
          },
        });
      }

      for (const item of toUpsert) {
        await tx.clientPermissionOverride.upsert({
          where: {
            userId_moduleKey: {
              userId: targetUserId,
              moduleKey: item.moduleKey,
            },
          },
          update: {
            enabledOverride: item.ov.enabledOverride as OverrideState,
            actionOverrides: item.ov.actionOverrides,
            updatedById,
          },
          create: {
            userId: targetUserId,
            moduleKey: item.moduleKey,
            enabledOverride: item.ov.enabledOverride as OverrideState,
            actionOverrides: item.ov.actionOverrides,
            updatedById,
          },
        });
      }
    });

    const profile = await this.getClientAccountAccessProfile(targetUserId);
    return { targetUser, changes, profile };
  }

  static async resetClientAccountOverrides(targetUserId: string) {
    const targetUser = await prisma.user.findFirst({
      where: { id: targetUserId, deletedAt: null },
      select: { id: true, name: true, email: true, role: true },
    });

    if (!targetUser) {
      throw new RbacError('Client portal account not found.', 404);
    }
    if (targetUser.role !== Role.CLIENT) {
      throw new RbacError('Client permission overrides can only be reset for CLIENT accounts.', 400);
    }

    const result = await prisma.clientPermissionOverride.deleteMany({
      where: { userId: targetUserId },
    });

    const profile = await this.getClientAccountAccessProfile(targetUserId);
    return { targetUser, clearedCount: result.count, profile };
  }
}
