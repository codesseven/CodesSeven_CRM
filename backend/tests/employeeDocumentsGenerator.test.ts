import request from 'supertest';
import fs from 'fs';
import JSZip from 'jszip';
import app from '../src/server';
import { prisma } from '../src/config/prisma';
import { RbacService } from '../src/services/rbacService';
import { EmployeeDocumentService } from '../src/services/employeeDocumentService';
import { resolvePrivateEmployeeDocPath } from '../src/services/employeeDocumentPdfService';

describe('Smart Auto Template & One-Click Employee Document Generator', () => {
  let superAdminToken = '';
  let adminToken = '';
  let employeeToken = '';
  let salesManagerToken = '';
  let accountsToken = '';
  let clientToken = '';

  let testEmployeeId = '';
  let testEmployeeUserId = '';
  let testEmployeeToken = '';
  const createdDocIds: string[] = [];

  const testEmpEmail = `hr.doc.test.${Date.now()}@codesseven.com`;

  beforeAll(async () => {
    await RbacService.ensureDefaultPolicies();
    await EmployeeDocumentService.ensureDefaultTemplates();

    const loginUser = async (email: string, password = 'Password@123') => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email, password });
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
    // Clean up generated PDF files and DB test rows
    if (createdDocIds.length > 0) {
      const docs = await prisma.employeeGeneratedDocument.findMany({
        where: { id: { in: createdDocIds } },
      });
      for (const d of docs) {
        const abs = resolvePrivateEmployeeDocPath(d.pdfPath);
        if (abs && fs.existsSync(abs)) {
          try {
            fs.unlinkSync(abs);
          } catch {
            // ignore
          }
        }
      }
      await prisma.employeeGeneratedDocument.deleteMany({
        where: { id: { in: createdDocIds } },
      });
    }

    if (testEmployeeUserId) {
      const empDocs = await prisma.employeeGeneratedDocument.findMany({
        where: { employeeUserId: testEmployeeUserId },
      });
      for (const d of empDocs) {
        const abs = resolvePrivateEmployeeDocPath(d.pdfPath);
        if (abs && fs.existsSync(abs)) {
          try {
            fs.unlinkSync(abs);
          } catch {
            // ignore
          }
        }
      }
      await prisma.employeeGeneratedDocument.deleteMany({
        where: { employeeUserId: testEmployeeUserId },
      });
      await prisma.user.deleteMany({ where: { id: testEmployeeUserId } });
    }

    await prisma.$disconnect();
  });

  test('1. All 16 HR document templates are seeded & EMPLOYEE_DOCUMENTS exists in RBAC', async () => {
    const res = await request(app)
      .get('/api/employee-documents/templates')
      .set('Authorization', `Bearer ${superAdminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(16);

    const keys = res.body.data.map((t: { templateKey: string }) => t.templateKey);
    expect(keys).toEqual(
      expect.arrayContaining([
        'ID_CARD',
        'OFFER_LETTER',
        'APPOINTMENT_LETTER',
        'INTERNSHIP_OFFER_LETTER',
        'INTERNSHIP_COMPLETION_CERT',
        'EXPERIENCE_LETTER',
        'RELIEVING_LETTER',
        'SALARY_CERTIFICATE',
        'MONTHLY_SALARY_SLIP',
        'INCREMENT_LETTER',
        'PROMOTION_LETTER',
        'NOC_LETTER',
        'APPRECIATION_CERTIFICATE',
        'EMPLOYMENT_VERIFICATION_LETTER',
        'INTERNSHIP_EXTENSION_LETTER',
        'CONFIDENTIALITY_AGREEMENT',
      ])
    );

    const rbacCount = await prisma.rolePermission.count({
      where: { moduleKey: 'EMPLOYEE_DOCUMENTS' },
    });
    expect(rbacCount).toBe(5);
  });

  test('2. Quick registration creates single User+EmployeeProfile record & auto-maps placeholders in preview', async () => {
    const createRes = await request(app)
      .post('/api/users/employees')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'Rajesh Test Kumar',
        email: testEmpEmail,
        personalEmail: 'rajesh.personal@example.com',
        phone: '+91 98220 99887',
        role: 'EMPLOYEE',
        designation: 'Senior Backend Engineer',
        department: 'Engineering',
        employmentType: 'FULL_TIME',
        joiningDate: '2025-02-01',
        workLocation: 'Pune, Maharashtra',
        monthlySalary: 75000,
        ctcAnnual: 900000,
        probationPeriod: '3 Months',
        bloodGroup: 'B+',
        address: 'Baner Road, Pune',
        password: 'Password@123',
      });

    expect(createRes.status).toBe(201);
    testEmployeeUserId = createRes.body.data.id;
    testEmployeeId = createRes.body.data.employeeId;

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: testEmpEmail, password: 'Password@123' });
    testEmployeeToken = loginRes.body?.data?.accessToken || '';
    expect(testEmployeeToken).toBeTruthy();

    // Preview Offer Letter
    const previewOffer = await request(app)
      .post('/api/employee-documents/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: testEmployeeUserId,
        templateKey: 'OFFER_LETTER',
      });

    expect(previewOffer.status).toBe(200);
    expect(previewOffer.body.data.pageFormat).toBe('A4');
    expect(previewOffer.body.data.isIssued).toBe(false);
    expect(previewOffer.body.data.resolvedBody).toContain('Rajesh Test Kumar');
    expect(previewOffer.body.data.resolvedBody).toContain('Senior Backend Engineer');
    expect(previewOffer.body.data.resolvedBody).toContain('Engineering');

    // Preview CR80 ID Card with QR
    const previewId = await request(app)
      .post('/api/employee-documents/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: testEmployeeUserId,
        templateKey: 'ID_CARD',
      });

    expect(previewId.status).toBe(200);
    expect(previewId.body.data.pageFormat).toBe('CR80');
    expect(previewId.body.data.qrDataUrl).toMatch(/^data:image\/png;base64,/);
  });

  test('3. Official letter Draft -> Approve -> Issue lifecycle enforces RBAC & generates real PDFs + Audit logs', async () => {
    // Generate Offer Letter Draft
    const genOfferRes = await request(app)
      .post('/api/employee-documents/generate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: testEmployeeUserId,
        templateKey: 'OFFER_LETTER',
      });

    expect(genOfferRes.status).toBe(201);
    const offerDoc = genOfferRes.body.data;
    createdDocIds.push(offerDoc.id);
    expect(offerDoc.status).toBe('DRAFT');
    expect(offerDoc.isIssued).toBe(false);
    expect(offerDoc.documentNumber).toMatch(/^CS-HRD-/);

    // Target employee CANNOT see or download DRAFT doc before approval
    const myBefore = await request(app)
      .get('/api/employee-documents/my')
      .set('Authorization', `Bearer ${testEmployeeToken}`);
    expect(myBefore.status).toBe(200);
    expect(myBefore.body.data.find((d: { id: string }) => d.id === offerDoc.id)).toBeUndefined();

    const draftPdfAttempt = await request(app)
      .get(`/api/employee-documents/${offerDoc.id}/pdf`)
      .set('Authorization', `Bearer ${testEmployeeToken}`);
    expect(draftPdfAttempt.status).toBe(403);

    // Submit & Approve + Issue
    const submitRes = await request(app)
      .post(`/api/employee-documents/${offerDoc.id}/submit`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.status).toBe('SUBMITTED');

    const approveRes = await request(app)
      .post(`/api/employee-documents/${offerDoc.id}/approve`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ comments: 'Verified compensation terms' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('APPROVED');
    expect(approveRes.body.data.isIssued).toBe(true);

    // Now target employee CAN see in /my and download official PDF
    const myAfter = await request(app)
      .get('/api/employee-documents/my')
      .set('Authorization', `Bearer ${testEmployeeToken}`);
    expect(myAfter.status).toBe(200);
    expect(myAfter.body.data.find((d: { id: string }) => d.id === offerDoc.id)).toBeDefined();

    const issuedPdfRes = await request(app)
      .get(`/api/employee-documents/${offerDoc.id}/pdf`)
      .set('Authorization', `Bearer ${testEmployeeToken}`);
    expect(issuedPdfRes.status).toBe(200);
    expect(issuedPdfRes.headers['content-type']).toContain('application/pdf');
    expect(issuedPdfRes.body.slice(0, 4).toString()).toBe('%PDF');

    // Another employee still CANNOT access Rajesh's Offer Letter
    const otherEmpAttempt = await request(app)
      .get(`/api/employee-documents/${offerDoc.id}/pdf`)
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(otherEmpAttempt.status).toBe(403);

    // ACCOUNTS cannot access another employee's non-financial Offer Letter
    const accountsOfferAttempt = await request(app)
      .get(`/api/employee-documents/${offerDoc.id}/pdf`)
      .set('Authorization', `Bearer ${accountsToken}`);
    expect(accountsOfferAttempt.status).toBe(403);

    // Audit trail contains generation, approval & download entries
    const auditLogs = await prisma.auditLog.findMany({
      where: { entity: 'HR_DOCUMENT', entityId: offerDoc.documentNumber },
    });
    const actions = auditLogs.map((l) => l.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'GENERATE_HR_DOCUMENT',
        'SUBMIT_HR_DOCUMENT',
        'APPROVE_ISSUE_HR_DOCUMENT',
        'DOWNLOAD_HR_DOCUMENT',
      ])
    );
  });

  test('4. ACCOUNTS accesses only approved financial HR docs; CLIENT & EMPLOYEE blocked from HR admin endpoints', async () => {
    // Generate & Approve Salary Certificate for test employee
    const genSalary = await request(app)
      .post('/api/employee-documents/generate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeId: testEmployeeUserId,
        templateKey: 'SALARY_CERTIFICATE',
        extraData: { certificate_purpose: 'Housing Loan Application' },
      });
    expect(genSalary.status).toBe(201);
    const salaryDocId = genSalary.body.data.id;
    createdDocIds.push(salaryDocId);

    await request(app)
      .post(`/api/employee-documents/${salaryDocId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);

    // ACCOUNTS CAN view/download issued financial Salary Certificate
    const accPdf = await request(app)
      .get(`/api/employee-documents/${salaryDocId}/pdf`)
      .set('Authorization', `Bearer ${accountsToken}`);
    expect(accPdf.status).toBe(200);
    expect(accPdf.body.slice(0, 4).toString()).toBe('%PDF');

    // CLIENT blocked on all endpoints
    const clientTemplates = await request(app)
      .get('/api/employee-documents/templates')
      .set('Authorization', `Bearer ${clientToken}`);
    expect(clientTemplates.status).toBe(403);

    const clientMy = await request(app)
      .get('/api/employee-documents/my')
      .set('Authorization', `Bearer ${clientToken}`);
    expect(clientMy.status).toBe(403);

    // EMPLOYEE & SALES_MANAGER blocked from generating documents or editing templates
    for (const tok of [employeeToken, salesManagerToken]) {
      const genDenied = await request(app)
        .post('/api/employee-documents/generate')
        .set('Authorization', `Bearer ${tok}`)
        .send({ employeeId: testEmployeeUserId, templateKey: 'NOC_LETTER' });
      expect(genDenied.status).toBe(403);

      const editTplDenied = await request(app)
        .put('/api/employee-documents/templates/NOC_LETTER')
        .set('Authorization', `Bearer ${tok}`)
        .send({ name: 'Hacked NOC' });
      expect(editTplDenied.status).toBe(403);
    }
  });

  test('5. Bulk Generate Eligible skips Internship docs for FULL_TIME and creates valid ZIP archive', async () => {
    const bulkRes = await request(app)
      .post('/api/employee-documents/bulk-generate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ employeeId: testEmployeeUserId });

    expect(bulkRes.status).toBe(201);
    const generatedDocs = bulkRes.body.data.documents as Array<{ id: string; templateKey: string }>;
    const skipped = bulkRes.body.data.skippedTemplates as Array<{ templateKey: string }>;

    generatedDocs.forEach((d) => createdDocIds.push(d.id));

    const genKeys = generatedDocs.map((d) => d.templateKey);
    const skippedKeys = skipped.map((s) => s.templateKey);

    expect(genKeys).toContain('ID_CARD');
    expect(genKeys).toContain('OFFER_LETTER');
    expect(skippedKeys).toEqual(
      expect.arrayContaining([
        'INTERNSHIP_OFFER_LETTER',
        'INTERNSHIP_COMPLETION_CERT',
        'INTERNSHIP_EXTENSION_LETTER',
      ])
    );

    const zipRes = await request(app)
      .post('/api/employee-documents/bulk/zip')
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .send({ documentIds: generatedDocs.slice(0, 3).map((d) => d.id) });

    expect(zipRes.status).toBe(200);
    expect(zipRes.headers['content-type']).toContain('application/zip');
    expect(Buffer.isBuffer(zipRes.body)).toBe(true);
    expect((zipRes.body as Buffer).subarray(0, 2).toString()).toBe('PK');
  });

  test('6. Template Editor saves reusable changes, previews sample, and resets cleanly to factory default', async () => {
    const editRes = await request(app)
      .put('/api/employee-documents/templates/NOC_LETTER')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        subjectLine: 'Custom NOC Subject for {{employee_name}}',
      });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.subjectLine).toBe('Custom NOC Subject for {{employee_name}}');

    const sampleRes = await request(app)
      .post('/api/employee-documents/templates/NOC_LETTER/sample-preview')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ employeeId: testEmployeeUserId });
    expect(sampleRes.status).toBe(200);
    expect(sampleRes.body.data.resolvedSubject).toBe('Custom NOC Subject for Rajesh Test Kumar');

    const resetRes = await request(app)
      .post('/api/employee-documents/templates/NOC_LETTER/reset')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data.subjectLine).not.toContain('Custom NOC Subject');
  });

  test('7. Direct PDF Download (CR80 ID Card + A4 Offer Letter) & One-Click Bulk Download ZIP emit valid PDFs', async () => {
    // Direct CR80 ID Card PDF download
    const idCardRes = await request(app)
      .post('/api/employee-documents/direct-pdf')
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .send({ employeeId: testEmployeeUserId, templateKey: 'ID_CARD' });

    expect(idCardRes.status).toBe(200);
    expect(idCardRes.headers['content-type']).toContain('application/pdf');
    expect(idCardRes.headers['content-disposition']).toMatch(/attachment; filename=".*\.pdf"/);
    const idDocId = idCardRes.headers['x-document-id'];
    expect(idDocId).toBeTruthy();
    createdDocIds.push(idDocId);

    const idPdfStr = (idCardRes.body as Buffer).toString('latin1');
    expect(idPdfStr.startsWith('%PDF-')).toBe(true);
    expect(idPdfStr.trim().endsWith('%%EOF')).toBe(true);
    // Exact CR80 dimensions: 85.60 x 53.98 mm -> [0 0 242.65 153.01] pt
    expect(idPdfStr).toContain('/MediaBox [0 0 242.65 153.01]');

    // Direct A4 Offer Letter PDF download
    const a4Res = await request(app)
      .post('/api/employee-documents/direct-pdf')
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .send({ employeeId: testEmployeeUserId, templateKey: 'OFFER_LETTER' });

    expect(a4Res.status).toBe(200);
    expect(a4Res.headers['content-type']).toContain('application/pdf');
    expect(a4Res.headers['content-disposition']).toMatch(/attachment; filename=".*\.pdf"/);
    const a4DocId = a4Res.headers['x-document-id'];
    createdDocIds.push(a4DocId);

    const a4PdfStr = (a4Res.body as Buffer).toString('latin1');
    expect(a4PdfStr.startsWith('%PDF-')).toBe(true);
    expect(a4PdfStr.trim().endsWith('%%EOF')).toBe(true);
    expect(a4PdfStr).toContain('/MediaBox [0 0 595.28 841.89]');

    // Verify POST alias /:id/pdf works cleanly alongside GET /:id/pdf
    const postAliasRes = await request(app)
      .post(`/api/employee-documents/${a4DocId}/pdf`)
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(postAliasRes.status).toBe(200);
    expect((postAliasRes.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

    // One-Click Download All Documents (ZIP)
    const bulkZipRes = await request(app)
      .post('/api/employee-documents/bulk-download-zip')
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .send({ employeeId: testEmployeeUserId });

    expect(bulkZipRes.status).toBe(200);
    expect(bulkZipRes.headers['content-type']).toContain('application/zip');
    expect(bulkZipRes.headers['content-disposition']).toMatch(/attachment; filename=".*\.zip"/);
    const zip = await JSZip.loadAsync(bulkZipRes.body as Buffer);
    const entryNames = Object.keys(zip.files);
    expect(entryNames.length).toBeGreaterThanOrEqual(10);

    for (const name of entryNames) {
      const pdfBytes = await zip.files[name].async('nodebuffer');
      const head = pdfBytes.subarray(0, 5).toString('latin1');
      const tail = pdfBytes.toString('latin1').trim().slice(-5);
      expect(head).toBe('%PDF-');
      expect(tail).toBe('%%EOF');
    }
  });
});
