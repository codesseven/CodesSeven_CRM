import request from 'supertest';
import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import app from '../src/server';
import { prisma } from '../src/config/prisma';
import { RbacService } from '../src/services/rbacService';
import { RBAC_MODULES } from '../src/config/rbacCatalog';

describe('Super Admin Advanced Employee Access Management & 3-State RBAC', () => {
  let superAdminToken = '';
  let superAdminId = '';
  let adminToken = '';
  let adminId = '';
  let employeeToken = '';
  let employeeId = '';
  let clientId = '';
  let peerEmployeeToken = '';
  let peerEmployeeId = '';
  let createdAuditEntityIds: string[] = [];

  const peerEmail = `peer.employee.rbac.${Date.now()}@codesseven.com`;

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash('Password@123', 10);
    const peerUser = await prisma.user.create({
      data: {
        name: 'Peer Test Employee',
        email: peerEmail,
        passwordHash,
        role: Role.EMPLOYEE,
        isActive: true,
        employeeId: `EMP-TEST-${Date.now()}`,
      },
    });
    peerEmployeeId = peerUser.id;

    const loginUser = async (email: string) => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'Password@123' });
      return {
        token: res.body?.data?.accessToken || '',
        id: res.body?.data?.user?.id || '',
      };
    };

    const sa = await loginUser('admin@codesseven.com');
    superAdminToken = sa.token;
    superAdminId = sa.id;

    const adm = await loginUser('operations@codesseven.com');
    adminToken = adm.token;
    adminId = adm.id;

    const emp = await loginUser('employee@codesseven.com');
    employeeToken = emp.token;
    employeeId = emp.id;

    const peer = await loginUser(peerEmail);
    peerEmployeeToken = peer.token;

    const client = await prisma.user.findFirst({ where: { role: Role.CLIENT } });
    clientId = client?.id || '';

    createdAuditEntityIds = [employeeId, adminId, peerEmployeeId].filter(Boolean);
  });

  afterAll(async () => {
    await prisma.employeePermissionOverride.deleteMany({
      where: { userId: { in: [employeeId, adminId, peerEmployeeId].filter(Boolean) } },
    });
    if (createdAuditEntityIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: {
          entity: 'EMPLOYEE_ACCESS_POLICY',
          entityId: { in: createdAuditEntityIds },
        },
      });
    }
    if (peerEmployeeId) {
      await prisma.refreshToken.deleteMany({ where: { userId: peerEmployeeId } });
      await prisma.user.delete({ where: { id: peerEmployeeId } }).catch(() => {});
    }
    await RbacService.resetToDefaults(undefined, 'test-cleanup');
    RbacService.invalidateCache();
    await prisma.$disconnect();
  });

  test('1. PermissionModule table syncs all real CRM & Settings modules cleanly', async () => {
    await RbacService.ensureDefaultPolicies();
    const count = await prisma.permissionModule.count({ where: { isActive: true } });
    expect(count).toBeGreaterThanOrEqual(RBAC_MODULES.length);

    const lockedPolicyMod = await prisma.permissionModule.findUnique({
      where: { moduleKey: 'ROLE_ACCESS_POLICY' },
    });
    expect(lockedPolicyMod).toBeTruthy();
    expect(lockedPolicyMod?.isLocked).toBe(true);
  });

  test('2. Staff RBAC directory supports search/role filtering and blocks non-Super-Admin access', async () => {
    const forbidden = await request(app)
      .get('/api/rbac/employees')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(forbidden.status).toBe(403);

    const res = await request(app)
      .get('/api/rbac/employees?role=EMPLOYEE&search=employee')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(res.status).toBe(200);
    const list = res.body.data.employees as Array<{ id: string; role: string }>;
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(list.every((u) => u.role === 'EMPLOYEE')).toBe(true);
    expect(list.some((u) => u.id === employeeId)).toBe(true);
  });

  test('3. Granting ALLOW override to one EMPLOYEE grants API access without affecting peer EMPLOYEE', async () => {
    // Baseline: neither employee has SETTINGS_BRANDING or COMMUNICATIONS view
    const empBefore = await request(app)
      .get('/api/integrations/logs')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(empBefore.status).toBe(403);

    // Grant employee@codesseven.com COMMUNICATIONS (view) + SETTINGS_BRANDING (view, edit)
    const saveRes = await request(app)
      .put(`/api/rbac/employees/${employeeId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        overrides: {
          COMMUNICATIONS: { view: 'ALLOW' },
          SETTINGS_BRANDING: { view: 'ALLOW', edit: 'ALLOW' },
        },
      });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.data.changedCount).toBe(2);
    expect(saveRes.body.data.effective.COMMUNICATIONS.view).toBe(true);
    expect(saveRes.body.data.effective.SETTINGS_BRANDING.edit).toBe(true);

    // Target employee now succeeds on /api/integrations/logs and /api/settings
    const empLogsAfter = await request(app)
      .get('/api/integrations/logs')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(empLogsAfter.status).toBe(200);

    const empSettingsAfter = await request(app)
      .get('/api/settings')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(empSettingsAfter.status).toBe(200);
    expect(empSettingsAfter.body.sectionPermissions.SETTINGS_BRANDING.edit).toBe(true);

    // Target employee /rbac/my-permissions reflects effective permissions
    const myPerms = await request(app)
      .get('/api/rbac/my-permissions')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(myPerms.status).toBe(200);
    expect(myPerms.body.data.permissions.COMMUNICATIONS.view).toBe(true);
    expect(myPerms.body.data.customizedModulesCount).toBe(2);

    // Peer EMPLOYEE with identical role remains restricted!
    const peerLogs = await request(app)
      .get('/api/integrations/logs')
      .set('Authorization', `Bearer ${peerEmployeeToken}`);
    expect(peerLogs.status).toBe(403);

    const peerSettings = await request(app)
      .get('/api/settings')
      .set('Authorization', `Bearer ${peerEmployeeToken}`);
    expect(peerSettings.status).toBe(403);
  });

  test('4. Explicit DENY override restricts an ADMIN user on REPORTS & EMPLOYEES without altering ADMIN role policy', async () => {
    const adminReportsBefore = await request(app)
      .get('/api/reports/master-export/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminReportsBefore.status).toBe(200);

    const denyRes = await request(app)
      .put(`/api/rbac/employees/${adminId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        overrides: {
          REPORTS: { view: 'DENY' },
          LEADS: { delete: 'DENY' },
        },
      });
    expect(denyRes.status).toBe(200);
    expect(denyRes.body.data.effective.REPORTS.view).toBe(false);
    expect(denyRes.body.data.effective.REPORTS.export).toBe(false);
    expect(denyRes.body.data.effective.LEADS.delete).toBe(false);
    expect(denyRes.body.data.effective.LEADS.view).toBe(true);

    const adminReportsAfter = await request(app)
      .get('/api/reports/master-export/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminReportsAfter.status).toBe(403);
  });

  test('5. Copy Permissions & Reset to Role Defaults work cleanly and preserve security guards', async () => {
    // Copy from ADMIN (operations@codesseven.com) to peerEmployeeId
    const copyRes = await request(app)
      .post(`/api/rbac/employees/${peerEmployeeId}/copy-from`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ sourceUserId: adminId });
    expect(copyRes.status).toBe(200);
    // Peer employee inherits ADMIN's effective CLIENTS.delete=true & REPORTS.view=false (since admin had DENY)
    expect(copyRes.body.data.effective.CLIENTS.delete).toBe(true);
    expect(copyRes.body.data.effective.REPORTS.view).toBe(false);
    // Locked governance module remains false
    expect(copyRes.body.data.effective.ROLE_ACCESS_POLICY.view).toBe(false);

    // Reset peerEmployee back to EMPLOYEE role defaults
    const resetRes = await request(app)
      .post(`/api/rbac/employees/${peerEmployeeId}/reset`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data.summary.customizedActionsCount).toBe(0);
    expect(resetRes.body.data.effective.CLIENTS.delete).toBe(false);
    expect(resetRes.body.data.effective.REPORTS.view).toBe(true);

    // Security guards: cannot modify self, cannot modify SUPER_ADMIN, cannot modify CLIENT
    const selfEdit = await request(app)
      .put(`/api/rbac/employees/${superAdminId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ overrides: { LEADS: { view: 'DENY' } } });
    expect(selfEdit.status).toBe(403);

    if (clientId) {
      const clientEdit = await request(app)
        .put(`/api/rbac/employees/${clientId}`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({ overrides: { LEADS: { view: 'ALLOW' } } });
      expect(clientEdit.status).toBe(400);
    }

    // Attempt to grant ROLE_ACCESS_POLICY to EMPLOYEE stays blocked
    const escalateRes = await request(app)
      .put(`/api/rbac/employees/${employeeId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ overrides: { ROLE_ACCESS_POLICY: { view: 'ALLOW', edit: 'ALLOW' } } });
    expect(escalateRes.status).toBe(200);
    expect(escalateRes.body.data.effective.ROLE_ACCESS_POLICY.view).toBe(false);

    // Audit trail captures EMPLOYEE_ACCESS_POLICY logs
    const policyRes = await request(app)
      .get('/api/rbac/policies')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(policyRes.status).toBe(200);
    const logs = policyRes.body.data.auditLogs as Array<{ entity: string; action: string }>;
    expect(logs.some((l) => l.entity === 'EMPLOYEE_ACCESS_POLICY' && l.action === 'UPDATE_EMPLOYEE_OVERRIDES')).toBe(true);
    expect(logs.some((l) => l.entity === 'EMPLOYEE_ACCESS_POLICY' && l.action === 'COPY_EMPLOYEE_OVERRIDES')).toBe(true);
    expect(logs.some((l) => l.entity === 'EMPLOYEE_ACCESS_POLICY' && l.action === 'RESET_EMPLOYEE_OVERRIDES')).toBe(true);
  });
});
