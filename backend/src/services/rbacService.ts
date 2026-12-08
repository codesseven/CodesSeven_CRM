import { OverrideState, Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import {
  ActionOverrideFlags,
  ALL_FALSE,
  ALL_INHERIT,
  ALL_TRUE,
  EDITABLE_MATRIX_ROLES,
  getDefaultPermissionsForRole,
  ModuleKey,
  normalizeModulePermissions,
  normalizeOverrideFlags,
  PermissionAction,
  PermissionFlags,
  RBAC_MODULE_MAP,
  RBAC_MODULES,
  resolveEffectiveModulePermissions,
  ROLE_DISPLAY_INFO,
  SETTINGS_MODULE_KEYS,
  STAFF_MATRIX_ROLES,
} from '../config/rbacCatalog';

type RolePermissionMatrix = Record<Role, Record<ModuleKey, PermissionFlags>>;

const ACTIONS: PermissionAction[] = ['view', 'create', 'edit', 'delete', 'export', 'manage'];

export class RbacError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

const CACHE_TTL_MS = 0;

export class RbacService {
  private static cachedMatrix: RolePermissionMatrix | null = null;
  private static cacheExpiresAt = 0;
  private static userOverrideCache = new Map<
    string,
    { overrides: Record<ModuleKey, ActionOverrideFlags>; expiresAt: number }
  >();
  private static seededOnce = false;

  static invalidateCache(userId?: string): void {
    if (userId) {
      this.userOverrideCache.delete(userId);
      return;
    }
    this.cachedMatrix = null;
    this.cacheExpiresAt = 0;
    this.userOverrideCache.clear();
  }

  /**
   * Insert missing default (role, moduleKey) rows and sync PermissionModule catalog.
   */
  static async ensureDefaultPolicies(): Promise<void> {
    const rowsToCreate: Array<{
      role: Role;
      moduleKey: string;
      canView: boolean;
      canCreate: boolean;
      canEdit: boolean;
      canDelete: boolean;
      canExport: boolean;
      canManage: boolean;
    }> = [];

    for (const role of STAFF_MATRIX_ROLES) {
      const defaults = getDefaultPermissionsForRole(role);
      for (const mod of RBAC_MODULES) {
        const perm = normalizeModulePermissions(mod.key, defaults[mod.key], role);
        rowsToCreate.push({
          role,
          moduleKey: mod.key,
          canView: perm.view,
          canCreate: perm.create,
          canEdit: perm.edit,
          canDelete: perm.delete,
          canExport: perm.export,
          canManage: perm.manage,
        });
      }
    }

    await prisma.rolePermission.createMany({
      data: rowsToCreate,
      skipDuplicates: true,
    });

    await prisma.$transaction(
      RBAC_MODULES.map((mod, idx) =>
        prisma.permissionModule.upsert({
          where: { moduleKey: mod.key },
          update: {
            moduleName: mod.label,
            category: mod.groupLabel,
            subSection: mod.routePath,
            description: mod.description,
            availableActions: mod.applicableActions,
            isLocked: Boolean(mod.isLocked),
            isActive: true,
            displayOrder: idx + 1,
          },
          create: {
            moduleKey: mod.key,
            moduleName: mod.label,
            category: mod.groupLabel,
            subSection: mod.routePath,
            description: mod.description,
            availableActions: mod.applicableActions,
            isLocked: Boolean(mod.isLocked),
            isActive: true,
            displayOrder: idx + 1,
          },
        })
      )
    );

    this.seededOnce = true;
  }

  static async loadMatrix(): Promise<RolePermissionMatrix> {
    const now = Date.now();
    if (this.cachedMatrix && now < this.cacheExpiresAt) {
      return this.cachedMatrix;
    }

    if (!this.seededOnce) {
      await this.ensureDefaultPolicies();
    }

    const dbRows = await prisma.rolePermission.findMany();
    const rowMap = new Map<string, typeof dbRows[number]>();
    for (const row of dbRows) {
      rowMap.set(`${row.role}:${row.moduleKey}`, row);
    }

    const matrix = {} as RolePermissionMatrix;

    for (const role of Object.values(Role)) {
      const rolePerms = {} as Record<ModuleKey, PermissionFlags>;

      for (const mod of RBAC_MODULES) {
        if (role === Role.SUPER_ADMIN) {
          rolePerms[mod.key] = { ...ALL_TRUE };
          continue;
        }

        if (role === Role.CLIENT) {
          rolePerms[mod.key] = { ...ALL_FALSE };
          continue;
        }

        const stored = rowMap.get(`${role}:${mod.key}`);
        if (stored) {
          rolePerms[mod.key] = normalizeModulePermissions(
            mod.key,
            {
              view: stored.canView,
              create: stored.canCreate,
              edit: stored.canEdit,
              delete: stored.canDelete,
              export: stored.canExport,
              manage: stored.canManage,
            },
            role
          );
        } else {
          // Priority #5: Deny by default for non-Super Admin users when no permission record exists
          rolePerms[mod.key] = { ...ALL_FALSE };
        }
      }

      matrix[role] = rolePerms;
    }

    this.cachedMatrix = CACHE_TTL_MS > 0 ? matrix : null;
    this.cacheExpiresAt = CACHE_TTL_MS > 0 ? now + CACHE_TTL_MS : 0;
    return matrix;
  }

  static async getPermissionsForRole(role: Role): Promise<Record<ModuleKey, PermissionFlags>> {
    const matrix = await this.loadMatrix();
    if (matrix[role]) return matrix[role];
    const fallback = {} as Record<ModuleKey, PermissionFlags>;
    for (const mod of RBAC_MODULES) {
      fallback[mod.key] = role === Role.SUPER_ADMIN ? { ...ALL_TRUE } : { ...ALL_FALSE };
    }
    return fallback;
  }

  static async hasPermission(
    role: Role | undefined,
    moduleKey: ModuleKey,
    action: PermissionAction
  ): Promise<boolean> {
    if (!role) return false;
    if (role === Role.SUPER_ADMIN) return true;
    if (role === Role.CLIENT) return false;

    const perms = await this.getPermissionsForRole(role);
    return Boolean(perms[moduleKey]?.[action]);
  }

  static async hasAnySettingsView(role: Role | undefined): Promise<boolean> {
    if (!role) return false;
    if (role === Role.SUPER_ADMIN) return true;
    if (role === Role.CLIENT) return false;

    const perms = await this.getPermissionsForRole(role);
    return SETTINGS_MODULE_KEYS.some((k) => Boolean(perms[k]?.view));
  }

  static async loadUserOverrides(
    userId: string
  ): Promise<Record<ModuleKey, ActionOverrideFlags>> {
    const now = Date.now();
    const cached = this.userOverrideCache.get(userId);
    if (cached && now < cached.expiresAt) {
      return cached.overrides;
    }

    const rows = await prisma.employeePermissionOverride.findMany({
      where: { userId },
    });

    const rowMap = new Map<string, typeof rows[number]>();
    for (const r of rows) {
      rowMap.set(r.moduleKey, r);
    }

    const out = {} as Record<ModuleKey, ActionOverrideFlags>;
    for (const mod of RBAC_MODULES) {
      const row = rowMap.get(mod.key);
      if (row) {
        out[mod.key] = normalizeOverrideFlags(mod.key, {
          view: row.viewState,
          create: row.createState,
          edit: row.editState,
          delete: row.deleteState,
          export: row.exportState,
          manage: row.manageState,
        });
      } else {
        out[mod.key] = { ...ALL_INHERIT };
      }
    }

    this.userOverrideCache.set(userId, {
      overrides: out,
      expiresAt: now + CACHE_TTL_MS,
    });
    return out;
  }

  static async getEffectivePermissionsForUser(
    userId: string | undefined,
    role: Role
  ): Promise<{
    effective: Record<ModuleKey, PermissionFlags>;
    roleDefaults: Record<ModuleKey, PermissionFlags>;
    overrides: Record<ModuleKey, ActionOverrideFlags>;
    customizedModulesCount: number;
    customizedActionsCount: number;
  }> {
    const roleDefaults = await this.getPermissionsForRole(role);

    if (role === Role.SUPER_ADMIN || role === Role.CLIENT || !userId) {
      const emptyOverrides = {} as Record<ModuleKey, ActionOverrideFlags>;
      for (const mod of RBAC_MODULES) {
        emptyOverrides[mod.key] = { ...ALL_INHERIT };
      }
      return {
        effective: roleDefaults,
        roleDefaults,
        overrides: emptyOverrides,
        customizedModulesCount: 0,
        customizedActionsCount: 0,
      };
    }

    const overrides = await this.loadUserOverrides(userId);
    const effective = {} as Record<ModuleKey, PermissionFlags>;
    let customizedModulesCount = 0;
    let customizedActionsCount = 0;

    for (const mod of RBAC_MODULES) {
      const ov = normalizeOverrideFlags(mod.key, overrides[mod.key] || ALL_INHERIT, role);
      overrides[mod.key] = ov;
      effective[mod.key] = resolveEffectiveModulePermissions(
        mod.key,
        roleDefaults[mod.key],
        ov,
        role
      );

      let modCustomized = 0;
      for (const action of mod.applicableActions) {
        if (ov[action] !== 'INHERIT') {
          modCustomized += 1;
        }
      }
      if (modCustomized > 0) {
        customizedModulesCount += 1;
        customizedActionsCount += modCustomized;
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

  static async hasEffectivePermission(
    userId: string | undefined,
    role: Role | undefined,
    moduleKey: ModuleKey,
    action: PermissionAction
  ): Promise<boolean> {
    if (!role) return false;
    if (role === Role.SUPER_ADMIN) return true;
    if (role === Role.CLIENT) return false;

    const { effective } = await this.getEffectivePermissionsForUser(userId, role);
    return Boolean(effective[moduleKey]?.[action]);
  }

  static async hasAnyEffectiveSettingsView(
    userId: string | undefined,
    role: Role | undefined
  ): Promise<boolean> {
    if (!role) return false;
    if (role === Role.SUPER_ADMIN) return true;
    if (role === Role.CLIENT) return false;

    const { effective } = await this.getEffectivePermissionsForUser(userId, role);
    return SETTINGS_MODULE_KEYS.some((k) => Boolean(effective[k]?.view));
  }

  /**
   * Persist updated policies for editable roles (ADMIN, SALES_MANAGER, EMPLOYEE, ACCOUNTS).
   * SUPER_ADMIN and CLIENT are immutable.
   */
  static async savePolicies(
    updates: Record<string, Record<string, Partial<PermissionFlags>>>,
    updatedById: string
  ): Promise<{
    changes: Array<{
      role: Role;
      moduleKey: ModuleKey;
      before: PermissionFlags;
      after: PermissionFlags;
    }>;
  }> {
    const currentMatrix = await this.loadMatrix();
    const changes: Array<{
      role: Role;
      moduleKey: ModuleKey;
      before: PermissionFlags;
      after: PermissionFlags;
    }> = [];

    const ops: Array<{
      role: Role;
      moduleKey: ModuleKey;
      flags: PermissionFlags;
    }> = [];

    for (const [roleStr, modulesObj] of Object.entries(updates)) {
      const role = roleStr as Role;
      if (!EDITABLE_MATRIX_ROLES.includes(role)) {
        // Silently skip or reject Super Admin modification if attempted
        continue;
      }
      if (!modulesObj || typeof modulesObj !== 'object') continue;

      for (const [modKeyStr, rawFlags] of Object.entries(modulesObj)) {
        const moduleKey = modKeyStr as ModuleKey;
        if (!RBAC_MODULE_MAP.has(moduleKey)) continue;

        const before = currentMatrix[role][moduleKey];
        const after = normalizeModulePermissions(moduleKey, rawFlags || {}, role);

        if (
          before.view !== after.view ||
          before.create !== after.create ||
          before.edit !== after.edit ||
          before.delete !== after.delete ||
          before.export !== after.export ||
          before.manage !== after.manage
        ) {
          changes.push({ role, moduleKey, before, after });
        }

        ops.push({ role, moduleKey, flags: after });
      }
    }

    await prisma.$transaction(async (tx) => {
      for (const op of ops) {
        await tx.rolePermission.upsert({
          where: {
            role_moduleKey: {
              role: op.role,
              moduleKey: op.moduleKey,
            },
          },
          update: {
            canView: op.flags.view,
            canCreate: op.flags.create,
            canEdit: op.flags.edit,
            canDelete: op.flags.delete,
            canExport: op.flags.export,
            canManage: op.flags.manage,
            updatedById,
          },
          create: {
            role: op.role,
            moduleKey: op.moduleKey,
            canView: op.flags.view,
            canCreate: op.flags.create,
            canEdit: op.flags.edit,
            canDelete: op.flags.delete,
            canExport: op.flags.export,
            canManage: op.flags.manage,
            updatedById,
          },
        });
      }
    });

    this.invalidateCache();
    return { changes };
  }

  /**
   * Reset all editable roles (or a single specified role) back to sensible defaults.
   */
  static async resetToDefaults(
    targetRole: Role | undefined,
    updatedById: string
  ): Promise<{ resetRoles: Role[] }> {
    const rolesToReset = targetRole
      ? EDITABLE_MATRIX_ROLES.includes(targetRole)
        ? [targetRole]
        : []
      : [...EDITABLE_MATRIX_ROLES];

    if (rolesToReset.length === 0) {
      throw new Error('Cannot reset SUPER_ADMIN or invalid role permissions.');
    }

    await prisma.$transaction(async (tx) => {
      for (const role of rolesToReset) {
        const defaults = getDefaultPermissionsForRole(role);
        for (const mod of RBAC_MODULES) {
          const perm = normalizeModulePermissions(mod.key, defaults[mod.key], role);
          await tx.rolePermission.upsert({
            where: {
              role_moduleKey: {
                role,
                moduleKey: mod.key,
              },
            },
            update: {
              canView: perm.view,
              canCreate: perm.create,
              canEdit: perm.edit,
              canDelete: perm.delete,
              canExport: perm.export,
              canManage: perm.manage,
              updatedById,
            },
            create: {
              role,
              moduleKey: mod.key,
              canView: perm.view,
              canCreate: perm.create,
              canEdit: perm.edit,
              canDelete: perm.delete,
              canExport: perm.export,
              canManage: perm.manage,
              updatedById,
            },
          });
        }
      }
    });

    this.invalidateCache();
    return { resetRoles: rolesToReset };
  }

  static getControlCenterMetadata() {
    return {
      roles: STAFF_MATRIX_ROLES.map((r) => ({
        role: r,
        ...ROLE_DISPLAY_INFO[r],
      })),
      editableRoles: EDITABLE_MATRIX_ROLES,
      modules: RBAC_MODULES,
    };
  }

  private static computeSummary(
    effective: Record<ModuleKey, PermissionFlags>,
    overrides: Record<ModuleKey, ActionOverrideFlags>
  ) {
    let grantedModules = 0;
    let restrictedModules = 0;
    let customizedModulesCount = 0;
    let customizedActionsCount = 0;
    const enabledModuleKeys: ModuleKey[] = [];
    const disabledModuleKeys: ModuleKey[] = [];

    for (const mod of RBAC_MODULES) {
      if (effective[mod.key]?.view) {
        grantedModules += 1;
        enabledModuleKeys.push(mod.key);
      } else {
        restrictedModules += 1;
        disabledModuleKeys.push(mod.key);
      }

      const ov = overrides[mod.key] || ALL_INHERIT;
      let modCustom = 0;
      for (const action of mod.applicableActions) {
        if (ov[action] !== 'INHERIT') {
          modCustom += 1;
        }
      }
      if (modCustom > 0) {
        customizedModulesCount += 1;
        customizedActionsCount += modCustom;
      }
    }

    return {
      totalModules: RBAC_MODULES.length,
      grantedModules,
      restrictedModules,
      customizedModulesCount,
      customizedActionsCount,
      enabledModuleKeys,
      disabledModuleKeys,
    };
  }

  static async listEmployeesForRbac(filters?: { search?: string; role?: string }) {
    const matrix = await this.loadMatrix();
    const whereClause: Record<string, unknown> = {
      deletedAt: null,
      role: { in: STAFF_MATRIX_ROLES },
    };

    if (filters?.role && filters.role !== 'ALL') {
      const requestedRole = filters.role as Role;
      if (STAFF_MATRIX_ROLES.includes(requestedRole)) {
        whereClause.role = requestedRole;
      }
    }

    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim();
      whereClause.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
      ];
    }

    const users = await prisma.user.findMany({
      where: whereClause,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        employeeId: true,
        employeeProfile: {
          select: {
            department: true,
            designation: true,
          },
        },
      },
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
    });

    const userIds = users.map((u) => u.id);
    const allOverrides = userIds.length
      ? await prisma.employeePermissionOverride.findMany({
          where: { userId: { in: userIds } },
        })
      : [];

    const byUser = new Map<string, Map<string, typeof allOverrides[number]>>();
    for (const row of allOverrides) {
      if (!byUser.has(row.userId)) byUser.set(row.userId, new Map());
      byUser.get(row.userId)!.set(row.moduleKey, row);
    }

    return users.map((u) => {
      const roleDefaults = matrix[u.role] || getDefaultPermissionsForRole(u.role);
      const userMap = byUser.get(u.id);
      const overrides = {} as Record<ModuleKey, ActionOverrideFlags>;
      const effective = {} as Record<ModuleKey, PermissionFlags>;

      for (const mod of RBAC_MODULES) {
        const row = userMap?.get(mod.key);
        const ov = row
          ? normalizeOverrideFlags(
              mod.key,
              {
                view: row.viewState,
                create: row.createState,
                edit: row.editState,
                delete: row.deleteState,
                export: row.exportState,
                manage: row.manageState,
              },
              u.role
            )
          : { ...ALL_INHERIT };
        overrides[mod.key] = ov;
        effective[mod.key] =
          u.role === Role.SUPER_ADMIN
            ? roleDefaults[mod.key]
            : resolveEffectiveModulePermissions(mod.key, roleDefaults[mod.key], ov, u.role);
      }

      const summary = this.computeSummary(effective, overrides);
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        department: u.employeeProfile?.department || null,
        designation: u.employeeProfile?.designation || null,
        employeeCode: u.employeeId || null,
        isImmutable: u.role === Role.SUPER_ADMIN,
        summary,
      };
    });
  }

  static async getEmployeeAccessProfile(targetUserId: string) {
    const user = await prisma.user.findFirst({
      where: { id: targetUserId, deletedAt: null },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        employeeId: true,
        employeeProfile: {
          select: {
            department: true,
            designation: true,
          },
        },
      },
    });

    if (!user) {
      throw new RbacError('Employee not found.', 404);
    }
    if (user.role === Role.CLIENT) {
      throw new RbacError(
        'CLIENT accounts are isolated in the Client Portal and cannot receive internal staff permissions.',
        400
      );
    }

    const { effective, roleDefaults, overrides } = await this.getEffectivePermissionsForUser(
      user.id,
      user.role
    );
    const summary = this.computeSummary(effective, overrides);

    return {
      employee: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        department: user.employeeProfile?.department || null,
        designation: user.employeeProfile?.designation || null,
        employeeCode: user.employeeId || null,
        isImmutable: user.role === Role.SUPER_ADMIN,
      },
      roleDefaults,
      overrides,
      effective,
      summary,
    };
  }

  static async saveEmployeeOverrides(
    targetUserId: string,
    rawOverrides: Record<string, Partial<ActionOverrideFlags>>,
    updatedById: string
  ) {
    const targetUser = await prisma.user.findFirst({
      where: { id: targetUserId, deletedAt: null },
      select: { id: true, name: true, email: true, role: true },
    });

    if (!targetUser) {
      throw new RbacError('Target employee not found.', 404);
    }
    if (targetUser.id === updatedById) {
      throw new RbacError('You cannot modify your own permission overrides.', 403);
    }
    if (targetUser.role === Role.SUPER_ADMIN) {
      throw new RbacError('SUPER_ADMIN permissions are unrestricted and cannot be overridden.', 403);
    }
    if (targetUser.role === Role.CLIENT) {
      throw new RbacError('CLIENT accounts cannot receive internal staff permissions.', 400);
    }

    const existingOverrides = await this.loadUserOverrides(targetUserId);
    const changes: Array<{
      moduleKey: ModuleKey;
      before: ActionOverrideFlags;
      after: ActionOverrideFlags;
    }> = [];

    const toUpsert: Array<{ moduleKey: ModuleKey; flags: ActionOverrideFlags }> = [];
    const toDelete: ModuleKey[] = [];

    for (const [modKeyStr, rawFlags] of Object.entries(rawOverrides || {})) {
      const moduleKey = modKeyStr as ModuleKey;
      if (!RBAC_MODULE_MAP.has(moduleKey)) continue;

      const before = existingOverrides[moduleKey] || { ...ALL_INHERIT };
      const after = normalizeOverrideFlags(moduleKey, rawFlags || {}, targetUser.role);

      const changed = ACTIONS.some((a) => before[a] !== after[a]);
      if (changed) {
        changes.push({ moduleKey, before, after });
      }

      const isAllInherit = ACTIONS.every((a) => after[a] === 'INHERIT');
      if (isAllInherit) {
        toDelete.push(moduleKey);
      } else {
        toUpsert.push({ moduleKey, flags: after });
      }
    }

    await prisma.$transaction(async (tx) => {
      if (toDelete.length > 0) {
        await tx.employeePermissionOverride.deleteMany({
          where: {
            userId: targetUserId,
            moduleKey: { in: toDelete },
          },
        });
      }

      for (const item of toUpsert) {
        await tx.employeePermissionOverride.upsert({
          where: {
            userId_moduleKey: {
              userId: targetUserId,
              moduleKey: item.moduleKey,
            },
          },
          update: {
            viewState: item.flags.view as OverrideState,
            createState: item.flags.create as OverrideState,
            editState: item.flags.edit as OverrideState,
            deleteState: item.flags.delete as OverrideState,
            exportState: item.flags.export as OverrideState,
            manageState: item.flags.manage as OverrideState,
            updatedById,
          },
          create: {
            userId: targetUserId,
            moduleKey: item.moduleKey,
            viewState: item.flags.view as OverrideState,
            createState: item.flags.create as OverrideState,
            editState: item.flags.edit as OverrideState,
            deleteState: item.flags.delete as OverrideState,
            exportState: item.flags.export as OverrideState,
            manageState: item.flags.manage as OverrideState,
            updatedById,
          },
        });
      }
    });

    this.invalidateCache(targetUserId);
    const profile = await this.getEmployeeAccessProfile(targetUserId);
    return { targetUser, changes, profile };
  }

  static async resetEmployeeOverrides(targetUserId: string, updatedById: string) {
    const targetUser = await prisma.user.findFirst({
      where: { id: targetUserId, deletedAt: null },
      select: { id: true, name: true, email: true, role: true },
    });

    if (!targetUser) {
      throw new RbacError('Target employee not found.', 404);
    }
    if (targetUser.id === updatedById) {
      throw new RbacError('You cannot reset your own permission overrides.', 403);
    }
    if (targetUser.role === Role.SUPER_ADMIN) {
      throw new RbacError('SUPER_ADMIN permissions are unrestricted and cannot be modified.', 403);
    }
    if (targetUser.role === Role.CLIENT) {
      throw new RbacError('CLIENT accounts are isolated from internal staff RBAC.', 400);
    }

    const result = await prisma.employeePermissionOverride.deleteMany({
      where: { userId: targetUserId },
    });

    this.invalidateCache(targetUserId);
    const profile = await this.getEmployeeAccessProfile(targetUserId);
    return { targetUser, clearedCount: result.count, profile };
  }

  static async copyEmployeeOverrides(
    sourceUserId: string,
    targetUserId: string,
    updatedById: string
  ) {
    if (sourceUserId === targetUserId) {
      throw new RbacError('Source and target employees must be different.', 400);
    }

    const [sourceUser, targetUser] = await Promise.all([
      prisma.user.findFirst({
        where: { id: sourceUserId, deletedAt: null },
        select: { id: true, name: true, email: true, role: true },
      }),
      prisma.user.findFirst({
        where: { id: targetUserId, deletedAt: null },
        select: { id: true, name: true, email: true, role: true },
      }),
    ]);

    if (!sourceUser || !targetUser) {
      throw new RbacError('Source or target employee not found.', 404);
    }
    if (targetUser.id === updatedById) {
      throw new RbacError('You cannot modify your own permissions.', 403);
    }
    if (targetUser.role === Role.SUPER_ADMIN) {
      throw new RbacError('Cannot overwrite SUPER_ADMIN permissions.', 403);
    }
    if (sourceUser.role === Role.CLIENT || targetUser.role === Role.CLIENT) {
      throw new RbacError('CLIENT accounts cannot participate in internal permission copying.', 400);
    }

    const [sourceAccess, targetRoleDefaults] = await Promise.all([
      this.getEffectivePermissionsForUser(sourceUser.id, sourceUser.role),
      this.getPermissionsForRole(targetUser.role),
    ]);

    const computedOverrides = {} as Record<string, Partial<ActionOverrideFlags>>;
    for (const mod of RBAC_MODULES) {
      if (mod.isLocked) continue;
      const srcEff = sourceAccess.effective[mod.key];
      const tgtDef = targetRoleDefaults[mod.key];
      const modOv: Partial<ActionOverrideFlags> = {};

      for (const action of mod.applicableActions) {
        const desired = Boolean(srcEff[action]);
        const roleHas = Boolean(tgtDef[action]);
        modOv[action] = desired === roleHas ? 'INHERIT' : desired ? 'ALLOW' : 'DENY';
      }
      computedOverrides[mod.key] = modOv;
    }

    const saved = await this.saveEmployeeOverrides(targetUserId, computedOverrides, updatedById);
    return {
      sourceUser,
      targetUser,
      changes: saved.changes,
      profile: saved.profile,
    };
  }
}
