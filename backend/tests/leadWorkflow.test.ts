import request from 'supertest';
import app from '../src/server';
import { prisma } from '../src/config/prisma';

describe('Lead & Client Conversion Workflow', () => {
  let adminToken: string;

  beforeAll(async () => {
    // Login as Super Admin
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@codesseven.com', password: 'Password@123' });

    adminToken = res.body.data.accessToken;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  test('POST /api/leads - should create lead with automatic CS-LD-YYYY ID', async () => {
    const res = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        companyName: 'Test Resort & Spa',
        contactPerson: 'Ramesh Kulkarni',
        phone: '+91 9988776655',
        industryName: 'Resort',
        serviceRequirement: 'Hotel Management Software',
        budget: 90000,
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.leadId).toMatch(/^CS-LD-\d{4}-\d{6}$/);
    expect(res.body.data.industryName).toBe('Resort');
  });

  test('GET /api/leads?industry=Hotel - should filter leads strictly by industry', async () => {
    const res = await request(app)
      .get('/api/leads?industry=Hotel')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    res.body.data.forEach((lead: any) => {
      expect(lead.industryName.toLowerCase()).toBe('hotel');
    });
  });
});
