import fs from 'fs';
import path from 'path';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { DocumentStatus, Role } from '@prisma/client';
import app from '../src/server';
import { prisma } from '../src/config/prisma';
import { ClientRbacService } from '../src/services/clientRbacService';
import { CLIENT_PORTAL_MODULES } from '../src/config/clientRbacCatalog';

describe('Client Role Access Permission Configuration & Multi-Client Isolation', () => {
  let superAdminToken = '';
  let superAdminId = '';
  let adminToken = '';
  let employeeToken = '';

  let clientAUserId = '';
  let clientAId = '';
  let clientAToken = '';

  let clientBUserId = '';
  let clientBId = '';
  let clientBToken = '';

  const createdIds = {
    proposals: [] as string[],
    quotations: [] as string[],
    invoices: [] as string[],
    payments: [] as string[],
    projects: [] as string[],
    documents: [] as string[],
    tickets: [] as string[],
    activities: [] as string[],
  };

  let proposalAId = '';
  let proposalBId = '';
  let quotationAId = '';
  let quotationBId = '';
  let invoiceAId = '';
  let invoiceBId = '';
  let paymentAId = '';
  let paymentBId = '';
  let projectAId = '';
  let projectBId = '';
  let docBId = '';
  let ticketAId = '';
  let ticketBId = '';

  const ts = Date.now();
  const clientAEmail = `client.alpha.${ts}@testclient.com`;
  const clientBEmail = `client.beta.${ts}@testclient.com`;

  beforeAll(async () => {
    await ClientRbacService.ensureDefaultClientPolicies();

    const login = async (email: string) => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'Password@123' });
      return {
        token: res.body?.data?.accessToken || '',
        id: res.body?.data?.user?.id || '',
      };
    };

    const sa = await login('admin@codesseven.com');
    superAdminToken = sa.token;
    superAdminId = sa.id;
    adminToken = (await login('operations@codesseven.com')).token;
    employeeToken = (await login('employee@codesseven.com')).token;

    const passwordHash = await bcrypt.hash('Password@123', 10);

    // Create Client Account A
    const userA = await prisma.user.create({
      data: {
        name: 'Alpha Client Rep',
        email: clientAEmail,
        passwordHash,
        role: Role.CLIENT,
        phone: '+91 9000011111',
        isActive: true,
      },
    });
    clientAUserId = userA.id;

    const cA = await prisma.client.create({
      data: {
        clientId: `CS-CL-TA-${ts}`,
        companyName: 'Alpha Hospitality Pvt Ltd',
        contactPerson: 'Alpha Client Rep',
        phone: '+91 9000011111',
        email: clientAEmail,
        gstin: '27AAAAA1111A1Z5',
        userId: clientAUserId,
        createdById: superAdminId,
      },
    });
    clientAId = cA.id;

    // Create Client Account B
    const userB = await prisma.user.create({
      data: {
        name: 'Beta Client Rep',
        email: clientBEmail,
        passwordHash,
        role: Role.CLIENT,
        phone: '+91 9000022222',
        isActive: true,
      },
    });
    clientBUserId = userB.id;

    const cB = await prisma.client.create({
      data: {
        clientId: `CS-CL-TB-${ts}`,
        companyName: 'Beta Logistics Ltd',
        contactPerson: 'Beta Client Rep',
        phone: '+91 9000022222',
        email: clientBEmail,
        gstin: '27BBBBB2222B1Z5',
        userId: clientBUserId,
        createdById: superAdminId,
      },
    });
    clientBId = cB.id;

    clientAToken = (await login(clientAEmail)).token;
    clientBToken = (await login(clientBEmail)).token;

    // Seed isolated records for Client A & Client B
    const propA = await prisma.proposal.create({
      data: {
        proposalId: `CS-PRO-TA-${ts}`,
        title: 'Alpha Portal Proposal',
        clientId: clientAId,
        totalAmount: 50000,
        status: DocumentStatus.SENT,
        createdById: superAdminId,
      },
    });
    proposalAId = propA.id;

    const propB = await prisma.proposal.create({
      data: {
        proposalId: `CS-PRO-TB-${ts}`,
        title: 'Beta Secret Proposal',
        clientId: clientBId,
        totalAmount: 95000,
        status: DocumentStatus.SENT,
        createdById: superAdminId,
      },
    });
    proposalBId = propB.id;
    createdIds.proposals.push(proposalAId, proposalBId);

    const quoA = await prisma.quotation.create({
      data: {
        quotationId: `CS-QUO-TA-${ts}`,
        title: 'Alpha Commercial Quote',
        clientId: clientAId,
        subtotal: 40000,
        totalAmount: 47200,
        status: DocumentStatus.SENT,
        createdById: superAdminId,
      },
    });
    quotationAId = quoA.id;

    const quoB = await prisma.quotation.create({
      data: {
        quotationId: `CS-QUO-TB-${ts}`,
        title: 'Beta Confidential Quote',
        clientId: clientBId,
        subtotal: 80000,
        totalAmount: 94400,
        status: DocumentStatus.SENT,
        createdById: superAdminId,
      },
    });
    quotationBId = quoB.id;
    createdIds.quotations.push(quotationAId, quotationBId);

    const invA = await prisma.invoice.create({
      data: {
        invoiceId: `CS-INV-TA-${ts}`,
        clientId: clientAId,
        dueDate: new Date(Date.now() + 86400000 * 10),
        subtotal: 10000,
        totalAmount: 11800,
        paidAmount: 5000,
        balanceAmount: 6800,
        status: 'PARTIALLY_PAID',
        createdById: superAdminId,
      },
    });
    invoiceAId = invA.id;

    const invB = await prisma.invoice.create({
      data: {
        invoiceId: `CS-INV-TB-${ts}`,
        clientId: clientBId,
        dueDate: new Date(Date.now() + 86400000 * 10),
        subtotal: 20000,
        totalAmount: 23600,
        paidAmount: 10000,
        balanceAmount: 13600,
        status: 'PARTIALLY_PAID',
        createdById: superAdminId,
      },
    });
    invoiceBId = invB.id;
    createdIds.invoices.push(invoiceAId, invoiceBId);

    const payA = await prisma.payment.create({
      data: {
        paymentId: `CS-PAY-TA-${ts}`,
        invoiceId: invoiceAId,
        clientId: clientAId,
        amount: 5000,
        utrNumber: `UTR-A-${ts}`,
        status: 'CONFIRMED',
        recordedById: superAdminId,
      },
    });
    paymentAId = payA.id;

    const payB = await prisma.payment.create({
      data: {
        paymentId: `CS-PAY-TB-${ts}`,
        invoiceId: invoiceBId,
        clientId: clientBId,
        amount: 10000,
        utrNumber: `UTR-B-${ts}`,
        status: 'CONFIRMED',
        recordedById: superAdminId,
      },
    });
    paymentBId = payB.id;
    createdIds.payments.push(paymentAId, paymentBId);

    const prjA = await prisma.project.create({
      data: {
        projectId: `CS-PRJ-TA-${ts}`,
        title: 'Alpha Website Build',
        clientId: clientAId,
        managerId: superAdminId,
        progressPercent: 45,
      },
    });
    projectAId = prjA.id;

    const prjB = await prisma.project.create({
      data: {
        projectId: `CS-PRJ-TB-${ts}`,
        title: 'Beta ERP Integration',
        clientId: clientBId,
        managerId: superAdminId,
        progressPercent: 75,
      },
    });
    projectBId = prjB.id;
    createdIds.projects.push(projectAId, projectBId);

    // Create a physical deliverable file for Project B to verify download isolation
    const projectDir = path.resolve(__dirname, '../private_storage/projects', projectBId);
    fs.mkdirSync(projectDir, { recursive: true });
    const sampleFile = path.join(projectDir, 'beta-deliverable.txt');
    fs.writeFileSync(sampleFile, 'BETA_CONFIDENTIAL_DELIVERABLE');

    const docB = await prisma.document.create({
      data: {
        title: 'Beta Approved Architecture Spec',
        fileName: 'beta-deliverable.txt',
        filePath: path.join(projectBId, 'beta-deliverable.txt'),
        fileSize: 29,
        mimeType: 'text/plain',
        category: 'SPEC',
        isClientVisible: true,
        clientId: clientBId,
        projectId: projectBId,
        uploadedById: superAdminId,
      },
    });
    docBId = docB.id;
    createdIds.documents.push(docBId);

    const tckA = await prisma.supportTicket.create({
      data: {
        ticketId: `CS-TCK-TA-${ts}`,
        clientId: clientAId,
        subject: 'Alpha DNS Inquiry',
        description: 'Need SPF record help',
        createdById: clientAUserId,
      },
    });
    ticketAId = tckA.id;

    const tckB = await prisma.supportTicket.create({
      data: {
        ticketId: `CS-TCK-TB-${ts}`,
        clientId: clientBId,
        subject: 'Beta Payroll API Issue',
        description: 'Confidential Beta issue',
        createdById: clientBUserId,
      },
    });
    ticketBId = tckB.id;
    createdIds.tickets.push(ticketAId, ticketBId);
  });

  afterAll(async () => {
    await ClientRbacService.resetClientRolePolicies(superAdminId || 'test-cleanup').catch(() => {});
    await prisma.clientPermissionOverride
      .deleteMany({ where: { userId: { in: [clientAUserId, clientBUserId].filter(Boolean) } } })
      .catch(() => {});
    await prisma.clientProfileChangeRequest
      .deleteMany({ where: { clientId: { in: [clientAId, clientBId].filter(Boolean) } } })
      .catch(() => {});
    await prisma.approvalLog
      .deleteMany({
        where: {
          OR: [
            { proposalId: { in: createdIds.proposals } },
            { quotationId: { in: createdIds.quotations } },
          ],
        },
      })
      .catch(() => {});
    await prisma.activity
      .deleteMany({ where: { clientId: { in: [clientAId, clientBId].filter(Boolean) } } })
      .catch(() => {});
    await prisma.supportTicket
      .deleteMany({ where: { id: { in: createdIds.tickets } } })
      .catch(() => {});
    await prisma.document
      .deleteMany({ where: { id: { in: createdIds.documents } } })
      .catch(() => {});
    await prisma.project
      .deleteMany({ where: { id: { in: createdIds.projects } } })
      .catch(() => {});
    await prisma.payment
      .deleteMany({ where: { id: { in: createdIds.payments } } })
      .catch(() => {});
    await prisma.bankTransaction
      .deleteMany({ where: { utrNumber: { startsWith: `UTR-PORTAL-${ts}` } } })
      .catch(() => {});
    await prisma.invoice
      .deleteMany({ where: { id: { in: createdIds.invoices } } })
      .catch(() => {});
    await prisma.quotation
      .deleteMany({ where: { id: { in: createdIds.quotations } } })
      .catch(() => {});
    await prisma.proposal
      .deleteMany({ where: { id: { in: createdIds.proposals } } })
      .catch(() => {});
    await prisma.client
      .deleteMany({ where: { id: { in: [clientAId, clientBId].filter(Boolean) } } })
      .catch(() => {});
    await prisma.refreshToken
      .deleteMany({ where: { userId: { in: [clientAUserId, clientBUserId].filter(Boolean) } } })
      .catch(() => {});
    await prisma.user
      .deleteMany({ where: { id: { in: [clientAUserId, clientBUserId].filter(Boolean) } } })
      .catch(() => {});

    const projectDir = path.resolve(__dirname, '../private_storage/projects', projectBId);
    if (projectBId && fs.existsSync(projectDir)) {
      fs.rmSync(projectDir, { recursive: true, force: true });
    }

    await prisma.$disconnect();
  });

  test('1. All 11 Client Portal modules and default permissions are registered separately in RBAC', async () => {
    const res = await request(app)
      .get('/api/rbac/client-policies')
      .set('Authorization', `Bearer ${superAdminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.modules.length).toBe(11);
    expect(res.body.data.modules.length).toBe(CLIENT_PORTAL_MODULES.length);

    const policies = res.body.data.policies;
    expect(policies.PORTAL_OVERVIEW.permissions.view).toBe('ALLOW');
    expect(policies.PORTAL_PROPOSALS.permissions.delete).toBe('DENY');
    expect(policies.PORTAL_PROPOSALS.permissions.acceptReject).toBe('ALLOW');
    expect(policies.PORTAL_QUOTATIONS.permissions.requestRevision).toBe('ALLOW');
    expect(policies.PORTAL_INVOICES_PAYMENTS.permissions.editPaymentRecords).toBe('DENY');
    expect(policies.PORTAL_INVOICES_PAYMENTS.permissions.deletePaymentRecords).toBe('DENY');
    expect(policies.PORTAL_PROJECTS.permissions.modifyInternalRecords).toBe('DENY');
    expect(policies.PORTAL_SUPPORT_TICKETS.permissions.deleteTickets).toBe('DENY');
    expect(policies.PORTAL_PROFILE.permissions.changeLegalGstInfo).toBe('REQUIRE_ADMIN_APPROVAL');

    const registeredInDb = await prisma.permissionModule.count({
      where: { category: 'CLIENT_PORTAL', isActive: true },
    });
    expect(registeredInDb).toBe(11);
  });

  test('2. Only SUPER_ADMIN can manage Client permissions; CLIENT cannot access CRM RBAC', async () => {
    for (const tok of [adminToken, employeeToken, clientAToken]) {
      const getRes = await request(app)
        .get('/api/rbac/client-policies')
        .set('Authorization', `Bearer ${tok}`);
      expect(getRes.status).toBe(403);

      const putRes = await request(app)
        .put('/api/rbac/client-policies')
        .set('Authorization', `Bearer ${tok}`)
        .send({ policies: {} });
      expect(putRes.status).toBe(403);

      const resetRes = await request(app)
        .post('/api/rbac/client-policies/reset')
        .set('Authorization', `Bearer ${tok}`);
      expect(resetRes.status).toBe(403);
    }

    // CLIENT cannot access internal CRM RBAC management
    const clientStaffRbac = await request(app)
      .get('/api/rbac/policies')
      .set('Authorization', `Bearer ${clientAToken}`);
    expect(clientStaffRbac.status).toBe(403);

    const clientStaffUsers = await request(app)
      .get('/api/rbac/employees')
      .set('Authorization', `Bearer ${clientAToken}`);
    expect(clientStaffUsers.status).toBe(403);
  });

  test('3. Strict data isolation between Client A and Client B across all portal resources', async () => {
    // Client A dashboard & endpoints only return Client A records
    const dashA = await request(app)
      .get('/api/portal/dashboard')
      .set('Authorization', `Bearer ${clientAToken}`);
    expect(dashA.status).toBe(200);
    expect(dashA.body.data.proposals.map((p: any) => p.id)).toEqual([proposalAId]);
    expect(dashA.body.data.quotations.map((q: any) => q.id)).toEqual([quotationAId]);
    expect(dashA.body.data.invoices.map((i: any) => i.id)).toEqual([invoiceAId]);
    expect(dashA.body.data.payments.map((p: any) => p.id)).toEqual([paymentAId]);
    expect(dashA.body.data.projects.map((p: any) => p.id)).toEqual([projectAId]);
    expect(dashA.body.data.tickets.map((t: any) => t.id)).toEqual([ticketAId]);

    // Client B cannot see Client A records, even if supplying ?clientId=<clientAId>
    const invListB = await request(app)
      .get(`/api/portal/invoices?clientId=${clientAId}`)
      .set('Authorization', `Bearer ${clientBToken}`);
    expect(invListB.status).toBe(200);
    expect(invListB.body.data.map((i: any) => i.id)).toEqual([invoiceBId]);

    // Cross-tenant URL ID tampering blocked on all endpoints
    const crossChecks = await Promise.all([
      request(app).get(`/api/portal/proposals/${proposalBId}`).set('Authorization', `Bearer ${clientAToken}`),
      request(app).post(`/api/portal/proposals/${proposalBId}/respond`).set('Authorization', `Bearer ${clientAToken}`).send({ action: 'ACCEPT' }),
      request(app).get(`/api/portal/quotations/${quotationBId}`).set('Authorization', `Bearer ${clientAToken}`),
      request(app).post(`/api/portal/quotations/${quotationBId}/approve`).set('Authorization', `Bearer ${clientAToken}`),
      request(app).get(`/api/portal/invoices/${invoiceBId}`).set('Authorization', `Bearer ${clientAToken}`),
      request(app).post(`/api/portal/invoices/${invoiceBId}/submit-utr`).set('Authorization', `Bearer ${clientAToken}`).send({ amount: 100, utrNumber: `UTR-HACK-${ts}` }),
      request(app).post(`/api/portal/payments/${paymentBId}/generate-pdf`).set('Authorization', `Bearer ${clientAToken}`),
      request(app).get(`/api/portal/projects/${projectBId}`).set('Authorization', `Bearer ${clientAToken}`),
      request(app).get(`/api/portal/projects/${projectBId}/deliverables/${docBId}/download`).set('Authorization', `Bearer ${clientAToken}`),
      request(app).post(`/api/portal/projects/${projectBId}/feedback`).set('Authorization', `Bearer ${clientAToken}`).send({ feedback: 'Tamper' }),
      request(app).get(`/api/portal/tickets/${ticketBId}`).set('Authorization', `Bearer ${clientAToken}`),
      request(app).post(`/api/portal/tickets/${ticketBId}/replies`).set('Authorization', `Bearer ${clientAToken}`).send({ message: 'Tamper' }),
    ]);

    for (const resp of crossChecks) {
      expect([403, 404]).toContain(resp.status);
    }

    // Client B CAN download its own approved deliverable
    const ownDelivB = await request(app)
      .get(`/api/portal/projects/${projectBId}/deliverables/${docBId}/download`)
      .set('Authorization', `Bearer ${clientBToken}`);
    expect(ownDelivB.status).toBe(200);
    expect(ownDelivB.text).toContain('BETA_CONFIDENTIAL_DELIVERABLE');
  });

  test('4. Default Deny actions, UTR submission, and Admin Approval for GST/Legal changes', async () => {
    // Default DENY actions must return 403
    const denied = await Promise.all([
      request(app).delete(`/api/portal/proposals/${proposalAId}`).set('Authorization', `Bearer ${clientAToken}`),
      request(app).put(`/api/portal/payments/${paymentAId}`).set('Authorization', `Bearer ${clientAToken}`),
      request(app).delete(`/api/portal/payments/${paymentAId}`).set('Authorization', `Bearer ${clientAToken}`),
      request(app).put(`/api/portal/projects/${projectAId}`).set('Authorization', `Bearer ${clientAToken}`),
      request(app).delete(`/api/portal/tickets/${ticketAId}`).set('Authorization', `Bearer ${clientAToken}`),
    ]);
    for (const r of denied) {
      expect(r.status).toBe(403);
    }

    // Submit UTR on own invoice
    const utrRes = await request(app)
      .post(`/api/portal/invoices/${invoiceAId}/submit-utr`)
      .set('Authorization', `Bearer ${clientAToken}`)
      .send({
        amount: 1000,
        method: 'UPI',
        utrNumber: `UTR-PORTAL-${ts}`,
      });
    expect(utrRes.status).toBe(201);
    expect(utrRes.body.data.clientId).toBe(clientAId);
    expect(utrRes.body.data.status).toBe('PENDING_VERIFICATION');
    createdIds.payments.push(utrRes.body.data.id);

    // Request GST/Legal change -> Require Admin Approval (202, does NOT mutate live GSTIN)
    const gstReq = await request(app)
      .post('/api/portal/profile/legal-info-request')
      .set('Authorization', `Bearer ${clientAToken}`)
      .send({
        gstin: '27CCCCC3333C1Z5',
        reason: 'Updated corporate GSTIN',
      });
    expect(gstReq.status).toBe(202);
    expect(gstReq.body.requiresAdminApproval).toBe(true);

    const clientARec = await prisma.client.findUnique({ where: { id: clientAId } });
    expect(clientARec?.gstin).toBe('27AAAAA1111A1Z5');
  });

  test('5. Super Admin toggling modules/permissions and per-client overrides enforces immediately & resets cleanly', async () => {
    // Disable PORTAL_PROPOSAL_RESPONSE globally -> Proposal Accept/Reject blocked
    const disableRespMod = await request(app)
      .put('/api/rbac/client-policies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        policies: {
          PORTAL_PROPOSAL_RESPONSE: { enabled: false, permissions: { acceptReject: 'DENY' } },
        },
      });
    expect(disableRespMod.status).toBe(200);

    const blockedProposalResp = await request(app)
      .post(`/api/portal/proposals/${proposalAId}/respond`)
      .set('Authorization', `Bearer ${clientAToken}`)
      .send({ action: 'ACCEPT' });
    expect(blockedProposalResp.status).toBe(403);

    // Override Client A ONLY to deny PORTAL_SUPPORT_TICKETS createTickets; Client B unaffected
    const overrideA = await request(app)
      .put(`/api/rbac/clients/${clientAUserId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        overrides: {
          PORTAL_SUPPORT_TICKETS: {
            enabledOverride: 'INHERIT',
            actionOverrides: { createTickets: 'DENY' },
          },
        },
      });
    expect(overrideA.status).toBe(200);

    const createTicketA = await request(app)
      .post('/api/portal/tickets')
      .set('Authorization', `Bearer ${clientAToken}`)
      .send({ subject: 'Blocked Ticket', description: 'Should be denied' });
    expect(createTicketA.status).toBe(403);

    const createTicketB = await request(app)
      .post('/api/portal/tickets')
      .set('Authorization', `Bearer ${clientBToken}`)
      .send({ subject: 'Beta Allowed Ticket', description: 'Should succeed' });
    expect(createTicketB.status).toBe(201);
    createdIds.tickets.push(createTicketB.body.data.id);

    // Reset Client Portal policies back to defaults -> Proposal Accept/Reject works again
    const resetRes = await request(app)
      .post('/api/rbac/client-policies/reset')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(resetRes.status).toBe(200);

    const allowedProposalResp = await request(app)
      .post(`/api/portal/proposals/${proposalAId}/respond`)
      .set('Authorization', `Bearer ${clientAToken}`)
      .send({ action: 'ACCEPT' });
    expect(allowedProposalResp.status).toBe(200);
    expect(allowedProposalResp.body.data.status).toBe('ACCEPTED');
  });
});
