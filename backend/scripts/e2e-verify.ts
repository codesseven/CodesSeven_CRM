import axios from 'axios';
import fs from 'fs';
import path from 'path';

const API = 'http://localhost:5050/api';

async function runE2E() {
  console.log('====================================================');
  console.log('🧪 Starting CodesSeven CRM Comprehensive E2E Verification');
  console.log('====================================================\n');

  try {
    // 1. Health check
    console.log('[1/8] Verifying Health Check...');
    const health = await axios.get(`${API}/health`);
    console.log('✅ Health OK:', health.data.status, health.data.service);

    // 2. Authentication (Super Admin)
    console.log('\n[2/8] Authenticating as Super Admin (admin@codesseven.com)...');
    const loginRes = await axios.post(`${API}/auth/login`, {
      email: 'admin@codesseven.com',
      password: 'Password@123'
    });
    const adminToken = loginRes.data.data.accessToken;
    const adminUser = loginRes.data.data.user;
    console.log(`✅ Logged in successfully: ${adminUser.name} (${adminUser.role})`);

    const authHeaders = { headers: { Authorization: `Bearer ${adminToken}` } };

    // 3. Lead Creation & Industry Filtering
    console.log('\n[3/8] Testing Lead Lifecycle & ID Generation...');
    const newLead = await axios.post(`${API}/leads`, {
      companyName: 'Grand Heritage Palace Udaipur',
      contactPerson: 'Vikram Singh',
      email: 'vikram@grandheritage.com',
      phone: '+91 98765 43210',
      industryName: 'Hotel',
      leadSource: 'Website',
      city: 'Udaipur',
      state: 'Rajasthan',
      serviceRequirement: 'Custom Enterprise ERP & Booking Engine with AI Concierge',
      budget: 850000,
      priority: 'HIGH'
    }, authHeaders);

    const leadData = newLead.data.data;
    console.log(`✅ Lead created: ${leadData.leadId} - ${leadData.companyName}`);
    if (!leadData.leadId.startsWith('CS-LD-')) {
      throw new Error(`Invalid Lead ID format: ${leadData.leadId}`);
    }

    // 4. Lead Conversion to Client
    console.log('\n[4/8] Converting Lead to Official Client...');
    const convertRes = await axios.post(`${API}/leads/${leadData.id}/convert`, {
      billingAddress: 'Lake Pichola Road, Udaipur, Rajasthan 313001',
      gstin: '08AAAAA0000A1Z5'
    }, authHeaders);
    const clientData = convertRes.data.data.client;
    console.log(`✅ Converted to Client: ${clientData.clientId} - ${clientData.companyName}`);
    if (!clientData.clientId.startsWith('CS-CL-')) {
      throw new Error(`Invalid Client ID format: ${clientData.clientId}`);
    }

    // 5. Quotation Generation with GST Engine
    console.log('\n[5/8] Creating Quotation with GST Engine & Calculating Totals...');
    const quoteRes = await axios.post(`${API}/quotations`, {
      clientId: clientData.id,
      title: 'Enterprise ERP & Cloud AI Solution',
      isInterState: true, // Inter-state -> 18% IGST
      taxRate: 18,
      items: [
        {
          title: 'Core ERP Architecture & Implementation',
          description: 'Multi-property hotel management system with inventory & finance',
          quantity: 1,
          unitPrice: 500000,
        },
        {
          title: 'Cloud Infrastructure & High-Availability Setup',
          description: 'AWS multi-AZ automated deployment with auto-scaling',
          quantity: 1,
          unitPrice: 150000,
        }
      ]
    }, authHeaders);

    const quote = quoteRes.data.data;
    console.log(`✅ Quotation created: ${quote.quotationId} | Subtotal: ₹${quote.subtotal} | IGST: ₹${quote.igstAmount} | Total: ₹${quote.totalAmount}`);

    // Approve Quotation
    console.log('   Approving Quotation via Approval Workflow...');
    await axios.post(`${API}/quotations/${quote.id}/review`, { action: 'APPROVE', comments: 'Approved by Super Admin' }, authHeaders);
    console.log(`✅ Quotation ${quote.quotationId} APPROVED`);

    // Verify PDF Generation
    console.log('   Testing Server-side PDF Generator for Quotation...');
    const quotePdfRes = await axios.post(`${API}/quotations/${quote.id}/generate-pdf`, {}, authHeaders);
    console.log(`✅ Quotation PDF generated successfully: ${quotePdfRes.data.filename}`);

    const quoteDownloadRes = await axios.get(`http://localhost:5050${quotePdfRes.data.downloadUrl}`, {
      ...authHeaders,
      responseType: 'arraybuffer'
    });
    console.log(`✅ Quotation PDF binary downloaded (${quoteDownloadRes.data.length} bytes, Application/PDF)`);

    // 6. Tax Invoice & Payment Workflow
    console.log('\n[6/8] Generating Tax Invoice & Recording Payment...');
    const invRes = await axios.post(`${API}/finance/invoices`, {
      clientId: clientData.id,
      quotationId: quote.id,
      isInterState: true,
      taxRate: 18,
      dueDate: new Date(Date.now() + 15 * 86400000).toISOString(),
      items: [
        {
          description: 'Initial deposit for Sprint 1 & 2 development (Core ERP)',
          hsnSac: '998313',
          quantity: 1,
          unitPrice: 250000,
        }
      ]
    }, authHeaders);

    const invoice = invRes.data.data;
    console.log(`✅ Tax Invoice created: ${invoice.invoiceId} | Total: ₹${invoice.totalAmount} | Status: ${invoice.status}`);

    // Generate Invoice PDF
    const invPdfGen = await axios.post(`${API}/finance/invoices/${invoice.id}/generate-pdf`, {}, authHeaders);
    console.log(`✅ Tax Invoice PDF generated: ${invPdfGen.data.filename}`);

    const invPdfDownload = await axios.get(`http://localhost:5050${invPdfGen.data.downloadUrl}`, {
      ...authHeaders,
      responseType: 'arraybuffer'
    });
    console.log(`✅ Tax Invoice binary downloaded (${invPdfDownload.data.length} bytes)`);

    // Record Payment
    console.log('   Recording Client Payment with UTR Reference...');
    const payRes = await axios.post(`${API}/finance/invoices/${invoice.id}/payments`, {
      amount: invoice.totalAmount,
      method: 'BANK_TRANSFER',
      referenceNumber: 'HDFC-NEFT-9847291823',
      utrNumber: 'UTR20261118009823',
      notes: 'Full payment received via NEFT'
    }, authHeaders);
    const payment = payRes.data.data;
    console.log(`✅ Payment logged: ${payment.paymentId} (₹${payment.amount}) | Invoice is now fully PAID`);

    // 7. Client Portal Security & Data Scoping
    console.log('\n[7/8] Verifying Client Portal Authentication & Strict Isolation...');
    const clientLogin = await axios.post(`${API}/auth/login`, {
      email: 'client@hotelakshaypalace.com',
      password: 'Password@123'
    });
    const clientToken = clientLogin.data.data.accessToken;
    const clientHeaders = { headers: { Authorization: `Bearer ${clientToken}` } };

    const clientDash = await axios.get(`${API}/portal/dashboard`, clientHeaders);
    console.log(`✅ Client Portal authenticated: ${clientLogin.data.data.user.name}`);
    console.log(`   Client portal documents: ${clientDash.data.data.invoices.length} invoices, ${clientDash.data.data.projects.length} projects`);

    // Security check: Client attempting to access Admin leads endpoint
    try {
      await axios.get(`${API}/leads`, clientHeaders);
      throw new Error('SECURITY BREACH: Client was able to access /api/leads!');
    } catch (secErr: any) {
      if (secErr.response?.status === 403) {
        console.log('🛡️  SECURITY TEST PASSED: Client is strictly forbidden (403 Forbidden) from accessing Admin Leads');
      } else {
        throw secErr;
      }
    }

    // 8. System Backup & Excel Export
    console.log('\n[8/8] Testing Relational Backup & Excel Export...');
    const backupRes = await axios.post(`${API}/backups`, {}, authHeaders);
    console.log(`✅ Database Backup Snapshot created: ${backupRes.data.data.filename} (${backupRes.data.data.recordCount} total records)`);

    const exportRes = await axios.get(`${API}/leads/export`, {
      ...authHeaders,
      responseType: 'arraybuffer'
    });
    console.log(`✅ Lead Excel Export generated successfully (${exportRes.data.length} bytes)`);

    console.log('\n====================================================');
    console.log('🎉 ALL 8 E2E PRODUCTION VERIFICATION TESTS PASSED!');
    console.log('====================================================\n');
  } catch (err: any) {
    console.error('\n❌ E2E VERIFICATION ERROR:', err.response?.data || err.message);
    process.exit(1);
  }
}

runE2E();
