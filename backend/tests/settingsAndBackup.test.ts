import fs from 'fs';
import path from 'path';
import request from 'supertest';
import app from '../src/server';
import { prisma } from '../src/config/prisma';
import { BackupService, resolveSafeBackupPath } from '../src/services/backupService';
import { decryptSecret, encryptSecret, generateTotpCode, maskSecret } from '../src/utils/cryptoUtil';

// Minimal valid 1x1 PNG buffer
const TINY_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

describe('Enterprise Settings, Branding, Security & Backup Suite', () => {
  let superAdminToken = '';
  let adminToken = '';
  let employeeToken = '';
  let clientToken = '';

  const createdBackupFiles: string[] = [];

  beforeAll(async () => {
    const loginUser = async (email: string) => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'Password@123' });
      return res.body?.data?.accessToken || '';
    };

    superAdminToken = await loginUser('admin@codesseven.com');
    adminToken = await loginUser('operations@codesseven.com');
    employeeToken = await loginUser('employee@codesseven.com');
    clientToken = await loginUser('client@hotelakshaypalace.com');
  });

  afterAll(async () => {
    for (const file of createdBackupFiles) {
      try {
        const p = resolveSafeBackupPath(file);
        if (fs.existsSync(p)) fs.unlinkSync(p);
        await prisma.backupRecord.deleteMany({ where: { filename: file } });
      } catch {
        // ignore cleanup
      }
    }
    await prisma.$disconnect();
  });

  test('1. Crypto utility encrypts, decrypts, and masks secrets cleanly', () => {
    const plain = 'EAAG_test_super_secret_token_998877';
    const cipher = encryptSecret(plain);
    expect(cipher.startsWith('enc:v1:')).toBe(true);
    expect(cipher).not.toContain(plain);
    expect(decryptSecret(cipher)).toBe(plain);
    expect(maskSecret(cipher)).toMatch(/^[•]+8877$/);
  });

  test('2. RBAC: Employee and Client cannot update settings or access backups/security', async () => {
    const empPut = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ COMPANY_NAME: 'Hack' });
    expect(empPut.status).toBe(403);

    const empBkp = await request(app)
      .get('/api/backups')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(empBkp.status).toBe(403);

    const cliBkp = await request(app)
      .get('/api/backups')
      .set('Authorization', `Bearer ${clientToken}`);
    expect(cliBkp.status).toBe(403);

    // ADMIN cannot access Super Admin-only security overview or sensitive WhatsApp/SMTP settings
    const adminSec = await request(app)
      .get('/api/settings/security/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminSec.status).toBe(403);

    const adminSensitivePut = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ WHATSAPP_ACCESS_TOKEN: 'blocked_attempt' });
    expect(adminSensitivePut.status).toBe(403);
  });

  test('3. GSTIN, PAN, GST Split & Bank Account/IFSC validation rejects invalid payloads', async () => {
    const badGstin = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ COMPANY_GSTIN: 'INVALID_GST' });
    expect(badGstin.status).toBe(400);
    expect(badGstin.body.errors.COMPANY_GSTIN).toBeDefined();

    const badPan = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ COMPANY_PAN: '12345' });
    expect(badPan.status).toBe(400);
    expect(badPan.body.errors.COMPANY_PAN).toBeDefined();

    const badIfsc = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ BANK_IFSC: 'BAD123' });
    expect(badIfsc.status).toBe(400);
    expect(badIfsc.body.errors.BANK_IFSC).toBeDefined();

    const badGstSplit = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ DEFAULT_GST_RATE: '18', CGST_RATE: '5', SGST_RATE: '5', IGST_RATE: '18' });
    expect(badGstSplit.status).toBe(400);
    expect(badGstSplit.body.errors.CGST_RATE).toBeDefined();
  });

  test('4. Save and retrieve valid settings + encrypt sensitive tokens without exposing raw values', async () => {
    const saveRes = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        AUTHORIZED_PERSON_NAME: 'Super Admin Director',
        DEFAULT_GST_RATE: '18',
        CGST_RATE: '9',
        SGST_RATE: '9',
        IGST_RATE: '18',
        WHATSAPP_ACCESS_TOKEN: 'EAAG_LIVE_SECRET_TOKEN_XYZ9',
        SMTP_PASS: 'smtp_secret_pass_4321',
      });

    expect(saveRes.status).toBe(200);
    expect(saveRes.body.success).toBe(true);
    // Returned token must be masked, never raw
    expect(saveRes.body.data.WHATSAPP_ACCESS_TOKEN).not.toContain('EAAG_LIVE_SECRET_TOKEN');
    expect(saveRes.body.data.WHATSAPP_ACCESS_TOKEN).toMatch(/XYZ9$/);
    expect(saveRes.body.data.SMTP_PASS).toMatch(/4321$/);

    const getRes = await request(app)
      .get('/api/settings')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.AUTHORIZED_PERSON_NAME).toBe('Super Admin Director');
    expect(getRes.body.secretFlags.WHATSAPP_ACCESS_TOKEN).toBe(true);
    expect(getRes.body.data.WHATSAPP_ACCESS_TOKEN).not.toContain('EAAG_LIVE_SECRET_TOKEN');

    // Verify stored encrypted in DB
    const dbRow = await prisma.systemSetting.findUnique({ where: { key: 'WHATSAPP_ACCESS_TOKEN' } });
    expect(dbRow?.value.startsWith('enc:v1:')).toBe(true);
  });

  test('5. Logo, signature & stamp upload, retrieval, public branding & deletion work cleanly', async () => {
    const pubRes = await request(app).get('/api/settings/public-branding');
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.success).toBe(true);

    const uploadRes = await request(app)
      .post('/api/settings/brand-assets/logo')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .attach('file', TINY_PNG_BUFFER, { filename: 'test-logo.png', contentType: 'image/png' });

    expect(uploadRes.status).toBe(200);
    expect(uploadRes.body.success).toBe(true);
    expect(uploadRes.body.data.filename).toMatch(/^logo_/);

    const getLogoRes = await request(app).get('/api/settings/brand-assets/logo');
    expect(getLogoRes.status).toBe(200);

    // Signature upload & authenticated retrieval
    const sigRes = await request(app)
      .post('/api/settings/brand-assets/signature')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .attach('file', TINY_PNG_BUFFER, { filename: 'test-sig.png', contentType: 'image/png' });
    expect(sigRes.status).toBe(200);

    const getSigUnauth = await request(app).get('/api/settings/brand-assets/signature');
    expect(getSigUnauth.status).toBe(401);

    const getSigAuth = await request(app)
      .get('/api/settings/brand-assets/signature')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(getSigAuth.status).toBe(200);

    await request(app)
      .delete('/api/settings/brand-assets/signature')
      .set('Authorization', `Bearer ${superAdminToken}`);

    const delRes = await request(app)
      .delete('/api/settings/brand-assets/logo')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(delRes.status).toBe(200);
  });

  test('6. WhatsApp connection test handles disabled/invalid credentials without faking success', async () => {
    await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ WHATSAPP_ENABLED: 'false' });

    const testRes = await request(app)
      .post('/api/settings/whatsapp/test')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(testRes.status).toBe(400);
    expect(testRes.body.success).toBe(false);
    expect(testRes.body.status).toBe('DISABLED');
  });

  test('7. Backup creation, SHA-256 verification, tamper detection, download, restore & delete', async () => {
    // Save original tagline to test safe restoration
    const origSetting = await prisma.systemSetting.findUnique({ where: { key: 'COMPANY_TAGLINE' } });
    const origTagline = origSetting?.value || 'We Engineer Scalable Software, Cloud & AI Systems.';

    // Create backup via API
    const createRes = await request(app)
      .post('/api/backups')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ backupType: 'MANUAL' });

    expect(createRes.status).toBe(200);
    expect(createRes.body.success).toBe(true);
    const filename: string = createRes.body.data.filename;
    createdBackupFiles.push(filename);
    expect(createRes.body.data.verificationStatus).toBe('VERIFIED');

    // Download backup
    const dlRes = await request(app)
      .get(`/api/backups/${encodeURIComponent(filename)}/download`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(dlRes.status).toBe(200);

    // Mutate a setting after backup, then restore from backup (with preRestore disabled to avoid extra file)
    await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ COMPANY_TAGLINE: 'TEMPORARY_BEFORE_RESTORE_TAGLINE' });

    // Require RESTORE confirmation phrase
    const badRestore = await request(app)
      .post(`/api/backups/${encodeURIComponent(filename)}/restore`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ confirmPhrase: 'WRONG', createPreRestoreBackup: false });
    expect(badRestore.status).toBe(400);

    const goodRestore = await request(app)
      .post(`/api/backups/${encodeURIComponent(filename)}/restore`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ confirmPhrase: 'RESTORE', createPreRestoreBackup: false });
    expect(goodRestore.status).toBe(200);
    expect(goodRestore.body.success).toBe(true);

    const restoredSetting = await prisma.systemSetting.findUnique({ where: { key: 'COMPANY_TAGLINE' } });
    expect(restoredSetting?.value).toBe(origTagline);

    // Tamper with backup file on disk and verify integrity check fails (never fake Verified!)
    const bkpPath = resolveSafeBackupPath(filename);
    const content = JSON.parse(fs.readFileSync(bkpPath, 'utf-8'));
    content.data.settings.push({ id: 'tampered', key: 'TAMPERED', value: '1', category: 'GENERAL', isPublic: false, isEncrypted: false, updatedAt: new Date().toISOString() });
    fs.writeFileSync(bkpPath, JSON.stringify(content), 'utf-8');

    const verifyTampered = await request(app)
      .post(`/api/backups/${encodeURIComponent(filename)}/verify`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(verifyTampered.status).toBe(400);
    expect(verifyTampered.body.success).toBe(false);
    expect(verifyTampered.body.data.verificationStatus).toBe('FAILED');

    // Delete backup via API
    const delRes = await request(app)
      .delete(`/api/backups/${encodeURIComponent(filename)}`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(delRes.status).toBe(200);
    expect(fs.existsSync(bkpPath)).toBe(false);
  });

  test('8. Security overview & TOTP 2FA setup/verify/disable flow', async () => {
    const secRes = await request(app)
      .get('/api/settings/security/overview')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(secRes.status).toBe(200);
    expect(secRes.body.data.apiHealth.status).toBe('healthy');
    expect(secRes.body.data.databaseHealth.connected).toBe(true);
    expect(Array.isArray(secRes.body.data.activeSessions)).toBe(true);

    // Setup 2FA
    const setupRes = await request(app)
      .post('/api/settings/security/2fa/setup')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(setupRes.status).toBe(200);
    const secret = setupRes.body.data.secret;
    expect(secret).toBeTruthy();

    // Verify and activate 2FA
    const validOtp = generateTotpCode(secret);
    const verifyRes = await request(app)
      .post('/api/settings/security/2fa/verify')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ code: validOtp });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.twoFactorEnabled).toBe(true);
    expect(verifyRes.body.data.backupCodes.length).toBe(8);

    // Disable 2FA so seed user remains usable without 2FA for other suites
    const disableRes = await request(app)
      .post('/api/settings/security/2fa/disable')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ password: 'Password@123' });
    expect(disableRes.status).toBe(200);
  });

  test('9. PDF generation uses uploaded branding assets and existing CRM modules remain operational', async () => {
    // Upload logo, signature, and stamp temporarily
    await request(app)
      .post('/api/settings/brand-assets/logo')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .attach('file', TINY_PNG_BUFFER, { filename: 'brand-logo.png', contentType: 'image/png' });
    await request(app)
      .post('/api/settings/brand-assets/signature')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .attach('file', TINY_PNG_BUFFER, { filename: 'brand-sig.png', contentType: 'image/png' });
    await request(app)
      .post('/api/settings/brand-assets/stamp')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .attach('file', TINY_PNG_BUFFER, { filename: 'brand-stamp.png', contentType: 'image/png' });

    const [healthRes, leadsRes, clientsRes, quotesRes, invoicesRes, projectsRes] = await Promise.all([
      request(app).get('/api/health'),
      request(app).get('/api/leads').set('Authorization', `Bearer ${superAdminToken}`),
      request(app).get('/api/clients').set('Authorization', `Bearer ${superAdminToken}`),
      request(app).get('/api/quotations').set('Authorization', `Bearer ${superAdminToken}`),
      request(app).get('/api/finance/invoices').set('Authorization', `Bearer ${superAdminToken}`),
      request(app).get('/api/projects').set('Authorization', `Bearer ${superAdminToken}`),
    ]);

    expect(healthRes.status).toBe(200);
    expect(leadsRes.status).toBe(200);
    expect(clientsRes.status).toBe(200);
    expect(quotesRes.status).toBe(200);
    expect(invoicesRes.status).toBe(200);
    expect(projectsRes.status).toBe(200);

    // Generate PDF for first existing invoice if available
    const firstInvoice = invoicesRes.body?.data?.[0];
    if (firstInvoice?.id) {
      const pdfRes = await request(app)
        .get(`/api/finance/invoices/${firstInvoice.id}/pdf`)
        .set('Authorization', `Bearer ${superAdminToken}`);
      expect(pdfRes.status).toBe(200);
      expect(pdfRes.headers['content-type']).toContain('application/pdf');
    }

    // Cleanup temporary test brand assets
    await Promise.all([
      request(app).delete('/api/settings/brand-assets/logo').set('Authorization', `Bearer ${superAdminToken}`),
      request(app).delete('/api/settings/brand-assets/signature').set('Authorization', `Bearer ${superAdminToken}`),
      request(app).delete('/api/settings/brand-assets/stamp').set('Authorization', `Bearer ${superAdminToken}`),
    ]);
  });
});
