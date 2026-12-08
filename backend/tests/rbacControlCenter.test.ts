import request from 'supertest';
import app from '../src/server';
import { prisma } from '../src/config/prisma';
import { RbacService } from '../src/services/rbacService';
import { RBAC_MODULES, SETTINGS_MODULE_KEYS } from '../src/config/rbacCatalog';

describe('Role Access Policy Control Center & Settings RBAC Integration', () => {
  let superAdminToken = '';
  let adminToken = '';
  let salesManagerToken = '';
  let employeeToken = '';
  let accountsToken = '';
  let clientToken = '';

  beforeAll(async () => {
    const loginUser = async (email: string) => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'Password@123' });
      return res.body?.data?.accessToken || '';
    };

    superAdminToken = await loginUser('admin@codesseven.com');
    adminToken = await loginUser('operations@codesseven.com');
    salesManagerToken = await loginUser('sales@codesseven.com');
    employeeToken = await loginUser('employee@codesseven.com');
    accountsToken = await loginUser('accounts@codesseven.com');
    clientToken = await loginUser('client@hotelakshaypalace.com');
  });

  afterAll(async () => {
    // Always restore default policies after RBAC test mutations
    await RbacService.resetToDefaults(undefined, 'test-cleanup');
    await prisma.$disconnect();
  });

  test('1. RBAC matrix contains all CRM modules and all 6 Settings sections in PostgreSQL', async () => {
    const res = await request(app)
      .get('/api/rbac/policies')
      .set('Authorization', `Bearer ${superAdminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const modules = res.body.data.modules as Array<{ key: string; group: string }>;
    expect(modules.length).toBe(RBAC_MODULES.length);

    for (const settingsKey of SETTINGS_MODULE_KEYS) {
      const found = modules.find((m) => m.key === settingsKey);
      expect(found).toBeDefined();
      expect(found?.group).toBe('SYSTEM_CONFIGURATION_BACKUP');
    }

    const dbCount = await prisma.rolePermission.count();
    expect(dbCount).toBeGreaterThanOrEqual(5 * RBAC_MODULES.length);
  });

  test('2. Only SUPER_ADMIN can view, save, or reset RBAC policies; SUPER_ADMIN remains unrestricted', async () => {
    for (const tok of [adminToken, salesManagerToken, employeeToken, accountsToken, clientToken]) {
      const getRes = await request(app)
        .get('/api/rbac/policies')
        .set('Authorization', `Bearer ${tok}`);
      expect(getRes.status).toBe(403);

      const putRes = await request(app)
        .put('/api/rbac/policies')
        .set('Authorization', `Bearer ${tok}`)
        .send({ matrix: {} });
      expect(putRes.status).toBe(403);
    }

    // Attempt to strip SUPER_ADMIN permissions should not affect SUPER_ADMIN access
    await request(app)
      .put('/api/rbac/policies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        matrix: {
          SUPER_ADMIN: {
            SETTINGS_BACKUPS: { view: false, create: false, edit: false, delete: false, export: false, manage: false },
          },
        },
      });

    const superBkp = await request(app)
      .get('/api/backups')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(superBkp.status).toBe(200);
  });

  test('3. View-only vs Edit enforcement for SALES_MANAGER on Identity & Branding', async () => {
    // By default SALES_MANAGER has no settings access
    const deniedBefore = await request(app)
      .get('/api/settings')
      .set('Authorization', `Bearer ${salesManagerToken}`);
    expect(deniedBefore.status).toBe(403);

    // Grant View Only (no Edit) on SETTINGS_BRANDING
    const saveViewOnly = await request(app)
      .put('/api/rbac/policies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        matrix: {
          SALES_MANAGER: {
            SETTINGS_BRANDING: { view: true, edit: false, delete: false, manage: false },
          },
        },
      });
    expect(saveViewOnly.status).toBe(200);

    // Immediate effect: SALES_MANAGER can view Branding settings ONLY, not GST/WhatsApp/SMTP
    const viewRes = await request(app)
      .get('/api/settings')
      .set('Authorization', `Bearer ${salesManagerToken}`);
    expect(viewRes.status).toBe(200);
    expect(viewRes.body.data.COMPANY_NAME).toBeDefined();
    expect(viewRes.body.data.COMPANY_GSTIN).toBeUndefined();
    expect(viewRes.body.data.WHATSAPP_PHONE_ID).toBeUndefined();
    expect(viewRes.body.sectionPermissions.SETTINGS_BRANDING.view).toBe(true);
    expect(viewRes.body.sectionPermissions.SETTINGS_BRANDING.edit).toBe(false);

    // Editing must be blocked on backend (403)
    const editAttempt = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${salesManagerToken}`)
      .send({ COMPANY_TAGLINE: 'Unauthorized Edit Attempt' });
    expect(editAttempt.status).toBe(403);
  });

  test('4. Granular WhatsApp Cloud API permissions for ADMIN (Edit without Manage vs Manage)', async () => {
    // Grant ADMIN view + edit on SETTINGS_WHATSAPP, without manage
    const grantEdit = await request(app)
      .put('/api/rbac/policies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        matrix: {
          ADMIN: {
            SETTINGS_WHATSAPP: { view: true, edit: true, manage: false },
          },
        },
      });
    expect(grantEdit.status).toBe(200);

    const adminSettings = await request(app)
      .get('/api/settings')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminSettings.status).toBe(200);
    expect(adminSettings.body.data.WHATSAPP_ENABLED).toBeDefined();

    // Edit allowed
    const saveWa = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ WHATSAPP_ENABLED: 'false' });
    expect(saveWa.status).toBe(200);

    // Test connection requires Manage Configuration -> 403
    const testDenied = await request(app)
      .post('/api/settings/whatsapp/test')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(testDenied.status).toBe(403);
  });

  test('5. Granular Backup & Recovery permissions for ACCOUNTS and GST View for EMPLOYEE', async () => {
    await request(app)
      .put('/api/rbac/policies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        matrix: {
          ACCOUNTS: {
            SETTINGS_BACKUPS: { view: true, create: false, delete: false, export: true, manage: false },
          },
          EMPLOYEE: {
            SETTINGS_GST_BANKING: { view: true, edit: false, manage: false },
          },
        },
      });

    // ACCOUNTS can list backups (View), cannot create (403) or restore (403)
    const accList = await request(app)
      .get('/api/backups')
      .set('Authorization', `Bearer ${accountsToken}`);
    expect(accList.status).toBe(200);

    const accCreate = await request(app)
      .post('/api/backups')
      .set('Authorization', `Bearer ${accountsToken}`);
    expect(accCreate.status).toBe(403);

    const accRestore = await request(app)
      .post('/api/backups/nonexistent.json/restore')
      .set('Authorization', `Bearer ${accountsToken}`)
      .send({ confirmPhrase: 'RESTORE' });
    expect(accRestore.status).toBe(403);

    // EMPLOYEE can view GST & Banking ONLY, cannot save
    const empSettings = await request(app)
      .get('/api/settings')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(empSettings.status).toBe(200);
    expect(empSettings.body.data.COMPANY_GSTIN).toBeDefined();
    expect(empSettings.body.data.COMPANY_NAME).toBeUndefined();

    const empEdit = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ DEFAULT_GST_RATE: '12' });
    expect(empEdit.status).toBe(403);

    // CLIENT remains isolated from staff RBAC & settings
    const cliSettings = await request(app)
      .get('/api/settings')
      .set('Authorization', `Bearer ${clientToken}`);
    expect(cliSettings.status).toBe(403);
  });

  test('6. Reset individual role & Reset all roles restore defaults and log audit trail', async () => {
    const resetOne = await request(app)
      .post('/api/rbac/policies/reset')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ role: 'SALES_MANAGER' });
    expect(resetOne.status).toBe(200);

    // SALES_MANAGER settings access is revoked back to default (403)
    const smAfterReset = await request(app)
      .get('/api/settings')
      .set('Authorization', `Bearer ${salesManagerToken}`);
    expect(smAfterReset.status).toBe(403);

    const resetAll = await request(app)
      .post('/api/rbac/policies/reset')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({});
    expect(resetAll.status).toBe(200);

    const policyAudits = await prisma.auditLog.findMany({
      where: { entity: 'ROLE_ACCESS_POLICY' },
      take: 5,
    });
    expect(policyAudits.length).toBeGreaterThan(0);
  });
});
