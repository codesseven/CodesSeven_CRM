import { PrismaClient, Role, Priority, LeadStatus, ClientStatus, FollowUpStatus, FollowUpType, TaskStatus, DocumentStatus, ApprovalStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('--- Starting CodesSeven CRM Database Seed ---');

  // 1. Password Hashing
  const defaultPasswordHash = await bcrypt.hash('Password@123', 10);

  // 2. Users & Roles
  const users = [
    {
      employeeId: 'CS-EMP-000001',
      email: 'admin@codesseven.com',
      name: 'Super Administrator',
      role: Role.SUPER_ADMIN,
      phone: '+91 9999900001',
      passwordHash: defaultPasswordHash,
      isActive: true,
      isEmailVerified: true,
      designation: 'Managing Director & Principal Architect',
      department: 'Executive Management',
    },
    {
      employeeId: 'CS-EMP-000002',
      email: 'operations@codesseven.com',
      name: 'Operations Administrator',
      role: Role.ADMIN,
      phone: '+91 9999900002',
      passwordHash: defaultPasswordHash,
      isActive: true,
      isEmailVerified: true,
      designation: 'Operations Head',
      department: 'Operations',
    },
    {
      employeeId: 'CS-EMP-000003',
      email: 'sales@codesseven.com',
      name: 'Vikram Patil',
      role: Role.SALES_MANAGER,
      phone: '+91 9999900003',
      passwordHash: defaultPasswordHash,
      isActive: true,
      isEmailVerified: true,
      designation: 'Senior Sales Manager',
      department: 'Sales & Business Development',
    },
    {
      employeeId: 'CS-EMP-000004',
      email: 'employee@codesseven.com',
      name: 'Rahul Sharma',
      role: Role.EMPLOYEE,
      phone: '+91 9999900004',
      passwordHash: defaultPasswordHash,
      isActive: true,
      isEmailVerified: true,
      designation: 'Business Development Executive',
      department: 'Sales',
    },
    {
      employeeId: 'CS-EMP-000005',
      email: 'accounts@codesseven.com',
      name: 'Pooja Deshmukh',
      role: Role.ACCOUNTS,
      phone: '+91 9999900005',
      passwordHash: defaultPasswordHash,
      isActive: true,
      isEmailVerified: true,
      designation: 'Finance & Accounts Officer',
      department: 'Finance',
    },
  ];

  for (const u of users) {
    const existing = await prisma.user.findUnique({ where: { email: u.email } });
    if (!existing) {
      const user = await prisma.user.create({
        data: {
          employeeId: u.employeeId,
          email: u.email,
          name: u.name,
          role: u.role,
          phone: u.phone,
          passwordHash: u.passwordHash,
          isActive: u.isActive,
          isEmailVerified: u.isEmailVerified,
          employeeProfile: {
            create: {
              designation: u.designation,
              department: u.department,
              joiningDate: new Date('2026-01-01'),
            },
          },
        },
      });
      console.log(`Created User: ${user.name} (${user.role})`);
    }
  }

  // 3. Initialize Sequence Trackers
  const currentYear = new Date().getFullYear();
  const sequences = [
    { entityType: 'EMPLOYEE', prefix: 'CS-EMP', year: null, currentValue: 5 },
    { entityType: 'LEAD', prefix: 'CS-LD', year: currentYear, currentValue: 2 },
    { entityType: 'CLIENT', prefix: 'CS-CL', year: null, currentValue: 1 },
    { entityType: 'PROPOSAL', prefix: 'CS-PRO', year: currentYear, currentValue: 1 },
    { entityType: 'QUOTATION', prefix: 'CS-QUO', year: currentYear, currentValue: 1 },
    { entityType: 'INVOICE', prefix: 'CS-INV', year: currentYear, currentValue: 1 },
    { entityType: 'PROJECT', prefix: 'CS-PRJ', year: null, currentValue: 1 },
    { entityType: 'PAYMENT', prefix: 'CS-PAY', year: currentYear, currentValue: 1 },
    { entityType: 'FOLLOWUP', prefix: 'CS-FUP', year: null, currentValue: 3 },
    { entityType: 'TASK', prefix: 'CS-TSK', year: null, currentValue: 3 },
    { entityType: 'ACTIVITY', prefix: 'CS-ACT', year: null, currentValue: 3 },
    { entityType: 'RESEARCH', prefix: 'CS-RES', year: null, currentValue: 2 },
    { entityType: 'TICKET', prefix: 'CS-TCK', year: null, currentValue: 0 },
  ];

  for (const seq of sequences) {
    await prisma.sequenceTracker.upsert({
      where: {
        entityType_year: {
          entityType: seq.entityType,
          year: seq.year || 0,
        },
      },
      update: {
        currentValue: seq.currentValue,
        prefix: seq.prefix,
      },
      create: {
        entityType: seq.entityType,
        prefix: seq.prefix,
        year: seq.year || 0,
        currentValue: seq.currentValue,
      },
    });
  }
  console.log('Sequence Trackers initialized.');

  // 4. Seed Industries (Comprehensive as requested in Section 6)
  const industries = [
    'Hotel', 'Resort', 'Restaurant', 'Cafe', 'School', 'College', 'University',
    'Coaching Institute', 'Hospital', 'Clinic', 'Medical Store', 'Pharmacy',
    'Diagnostic Lab', 'Architecture', 'Interior Design', 'Construction', 'Real Estate',
    'Manufacturing', 'Retail', 'Wholesale', 'IT', 'Software', 'Digital Marketing',
    'Finance', 'Banking', 'Insurance', 'Travel', 'Tourism', 'Transport', 'Logistics',
    'Agriculture', 'Dairy', 'Food Processing', 'Salon', 'Spa', 'Gym', 'Automobile',
    'NGO', 'Government', 'Event Management', 'Security Services', 'Professional Services', 'Other'
  ];

  for (const ind of industries) {
    await prisma.industry.upsert({
      where: { name: ind },
      update: {},
      create: {
        name: ind,
        code: ind.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8),
        isSystem: true,
      },
    });
  }
  console.log(`Seeded ${industries.length} Industries.`);

  // 5. Seed Services (Comprehensive as requested in Section 8)
  const services = [
    { name: 'Static Website', category: 'Web Development', basePrice: 15000 },
    { name: 'Dynamic Website', category: 'Web Development', basePrice: 28000 },
    { name: 'Business Website', category: 'Web Development', basePrice: 35000 },
    { name: 'Portfolio Website', category: 'Web Development', basePrice: 18000 },
    { name: 'E-commerce Website', category: 'Web Development', basePrice: 55000 },
    { name: 'Mobile Application', category: 'App Development', basePrice: 75000 },
    { name: 'CRM Software', category: 'Enterprise Software', basePrice: 85000 },
    { name: 'ERP Software', category: 'Enterprise Software', basePrice: 150000 },
    { name: 'Hotel Management Software', category: 'Industry Software', basePrice: 65000 },
    { name: 'School Management Software', category: 'Industry Software', basePrice: 60000 },
    { name: 'Hospital Management Software', category: 'Industry Software', basePrice: 120000 },
    { name: 'Pharmacy Software', category: 'Industry Software', basePrice: 45000 },
    { name: 'Custom Software', category: 'Enterprise Software', basePrice: 100000 },
    { name: 'Digital Marketing', category: 'Marketing', basePrice: 25000 },
    { name: 'SEO', category: 'Marketing', basePrice: 15000 },
    { name: 'Maintenance & Support', category: 'Support', basePrice: 12000 },
    { name: 'Cloud Solutions', category: 'Cloud & DevOps', basePrice: 40000 },
  ];

  for (const s of services) {
    await prisma.serviceCatalog.upsert({
      where: { name: s.name },
      update: { basePrice: s.basePrice, category: s.category },
      create: {
        name: s.name,
        category: s.category,
        basePrice: s.basePrice,
        isSystem: true,
      },
    });
  }
  console.log(`Seeded ${services.length} Services.`);

  // 6. Pre-seeded Document Templates (16+ Templates)
  const templates = [
    {
      name: 'Static Website',
      type: 'PROPOSAL',
      category: 'Web Development',
      basePrice: 15000,
      defaultTimeline: '7 - 10 Business Days',
      defaultScope: 'Design and deployment of a modern, fast, responsive corporate static website with clean SEO semantics and SSL encryption.',
      defaultFeatures: '• Mobile-first responsive layout\n• Fast loading static generation\n• Contact Form with instant notifications\n• Free SSL certification\n• Social media links & WhatsApp button integration',
      defaultDeliverables: '• Source code repository\n• Production deployment on cloud CDN\n• Domain & DNS configuration\n• 30-day post-launch warranty',
      defaultTerms: '• 50% advance upon contract signing\n• 50% upon final acceptance & deployment\n• All content and branding provided by client within 3 days',
    },
    {
      name: 'Dynamic Website',
      type: 'PROPOSAL',
      category: 'Web Development',
      basePrice: 28000,
      defaultTimeline: '14 - 21 Business Days',
      defaultScope: 'Development of an interactive dynamic website powered by a modern CMS or admin panel for effortless content and inquiry management.',
      defaultFeatures: '• Dynamic content publishing & editing\n• Custom Admin Portal\n• Lead collection and automated email responder\n• Search engine optimized structure\n• Comprehensive analytics tracking',
      defaultDeliverables: '• Full responsive web application\n• Secure admin dashboard\n• Cloud hosting deployment\n• Admin walkthrough training session',
      defaultTerms: '• 40% initial deposit\n• 40% upon beta staging approval\n• 20% on final handover',
    },
    {
      name: 'E-commerce Website',
      type: 'PROPOSAL',
      category: 'Web Development',
      basePrice: 55000,
      defaultTimeline: '21 - 30 Business Days',
      defaultScope: 'End-to-end e-commerce store with product catalog, cart, multi-gateway online payment processing, and order fulfillment tracking.',
      defaultFeatures: '• Product catalog with variations & inventory control\n• Secure UPI, Cards & NetBanking integration\n• Order tracking & customer accounts\n• Automated invoice generation\n• Coupon codes & discount engine',
      defaultDeliverables: '• Complete e-commerce platform\n• Payment gateway integration\n• Shipping partner webhook configuration\n• 60-day post-launch bug support',
      defaultTerms: '• 35% advance\n• 35% milestone 1 (catalog & cart ready)\n• 30% final deployment',
    },
    {
      name: 'Hotel Management Software',
      type: 'PROPOSAL',
      category: 'Industry Software',
      basePrice: 65000,
      defaultTimeline: '25 - 35 Business Days',
      defaultScope: 'Comprehensive hospitality management system with room reservations, front-desk check-in/out, restaurant POS, billing, and housekeeping dispatch.',
      defaultFeatures: '• Real-time room availability matrix\n• Front-desk guest registration & ID scanning\n• Restaurant / In-room dining POS & KOT\n• GST compliant tax invoice generation\n• Room service and maintenance tracking',
      defaultDeliverables: '• Cloud-based hotel management software\n• Staff multi-user role management\n• Thermal receipt printer compatibility\n• On-site/remote staff training',
      defaultTerms: '• 40% project kickoff\n• 40% system installation & data setup\n• 20% staff sign-off',
    },
    {
      name: 'CRM Software',
      type: 'PROPOSAL',
      category: 'Enterprise Software',
      basePrice: 85000,
      defaultTimeline: '30 - 45 Business Days',
      defaultScope: 'Tailored enterprise Customer Relationship Management system with lead pipelines, team quotas, quotation automation, and multi-channel messaging.',
      defaultFeatures: '• Multi-stage visual sales pipeline\n• Official WhatsApp & Email automation\n• Quotation & Invoice PDF generator\n• Team role permissions & audit trails\n• Performance analytics & revenue forecasts',
      defaultDeliverables: '• Enterprise CRM deployment\n• Automated daily backup configuration\n• Custom domain & SSL setup\n• Full documentation & API guide',
      defaultTerms: '• 30% kickoff\n• 40% core module delivery\n• 30% production cutover',
    },
    {
      name: 'Hospital Management Software',
      type: 'PROPOSAL',
      category: 'Industry Software',
      basePrice: 120000,
      defaultTimeline: '45 - 60 Business Days',
      defaultScope: 'Healthcare information management suite covering patient registration, OPD/IPD queues, doctor scheduling, electronic medical records (EMR), and pharmacy billing.',
      defaultFeatures: '• OPD/IPD admissions & bed management\n• Electronic Medical Records & doctor notes\n• Laboratory test order tracking\n• Pharmacy inventory & dispensing\n• Secure patient portal for lab reports',
      defaultDeliverables: '• Hospital management system\n• Multi-department local/cloud deployment\n• Barcode prescription integration\n• Staff certification training',
      defaultTerms: '• 30% kickoff\n• 30% OPD/Billing delivery\n• 20% IPD/EMR delivery\n• 20% final sign-off',
    },
    {
      name: 'Pharmacy Software',
      type: 'PROPOSAL',
      category: 'Industry Software',
      basePrice: 45000,
      defaultTimeline: '15 - 20 Business Days',
      defaultScope: 'Retail and wholesale pharmacy billing software with batch tracking, expiry alerts, GST calculation, and distributor purchasing.',
      defaultFeatures: '• Fast barcode POS billing\n• Batch number & expiry date enforcement\n• Schedule H & H1 drug register compliance\n• Automated low-stock reorder warnings\n• Multi-counter billing support',
      defaultDeliverables: '• Pharmacy POS application\n• Medicine master database seed\n• Thermal printer setup\n• 1-year software maintenance',
      defaultTerms: '• 50% advance\n• 50% on installation and handover',
    },
    {
      name: 'Custom Software',
      type: 'PROPOSAL',
      category: 'Enterprise Software',
      basePrice: 100000,
      defaultTimeline: '40 - 60 Business Days',
      defaultScope: 'Bespoke software architecture engineered specifically to client operational requirements, cloud native, scalable, and secure.',
      defaultFeatures: '• Tailored database & workflow schema\n• High performance REST/GraphQL APIs\n• Automated CI/CD deployment\n• Granular role-based security\n• Real-time dashboards and analytics',
      defaultDeliverables: '• Full source code repository\n• Cloud infrastructure architecture\n• Post-deployment support agreement',
      defaultTerms: '• Milestone-based payments: 25% * 4 phases',
    },
    {
      name: 'Mobile Application',
      type: 'PROPOSAL',
      category: 'App Development',
      basePrice: 75000,
      defaultTimeline: '30 - 45 Business Days',
      defaultScope: 'Cross-platform native iOS & Android mobile application with cloud backend synchronization, push notifications, and offline caching.',
      defaultFeatures: '• React Native / Flutter dual-platform build\n• Push notifications (FCM & APNs)\n• Biometric login (Face ID / Fingerprint)\n• Offline mode with automatic sync\n• App Store & Google Play Store release',
      defaultDeliverables: '• Android APK/AAB & iOS build\n• Store publishing support\n• Backend API endpoints',
      defaultTerms: '• 40% kickoff\n• 40% TestFlight/APK build\n• 20% Store publishing',
    },
  ];

  for (const t of templates) {
    await prisma.documentTemplate.upsert({
      where: { name: t.name },
      update: {
        category: t.category,
        basePrice: t.basePrice,
        defaultTimeline: t.defaultTimeline,
        defaultScope: t.defaultScope,
        defaultFeatures: t.defaultFeatures,
        defaultDeliverables: t.defaultDeliverables,
        defaultTerms: t.defaultTerms,
      },
      create: {
        name: t.name,
        type: t.type,
        category: t.category,
        basePrice: t.basePrice,
        defaultTimeline: t.defaultTimeline,
        defaultScope: t.defaultScope,
        defaultFeatures: t.defaultFeatures,
        defaultDeliverables: t.defaultDeliverables,
        defaultTerms: t.defaultTerms,
        isSystem: true,
      },
    });
  }
  console.log(`Seeded ${templates.length} Document Templates.`);

  // 7. Seed Dropdown Options
  const dropdowns = [
    { category: 'LEAD_SOURCE', label: 'Website', value: 'Website', sortOrder: 1 },
    { category: 'LEAD_SOURCE', label: 'Google Search', value: 'Google Search', sortOrder: 2 },
    { category: 'LEAD_SOURCE', label: 'Google Maps', value: 'Google Maps', sortOrder: 3 },
    { category: 'LEAD_SOURCE', label: 'WhatsApp', value: 'WhatsApp', sortOrder: 4 },
    { category: 'LEAD_SOURCE', label: 'Phone Call', value: 'Phone Call', sortOrder: 5 },
    { category: 'LEAD_SOURCE', label: 'LinkedIn', value: 'LinkedIn', sortOrder: 6 },
    { category: 'LEAD_SOURCE', label: 'Instagram', value: 'Instagram', sortOrder: 7 },
    { category: 'LEAD_SOURCE', label: 'Facebook', value: 'Facebook', sortOrder: 8 },
    { category: 'LEAD_SOURCE', label: 'Referral', value: 'Referral', sortOrder: 9 },
    { category: 'LEAD_SOURCE', label: 'Market Research', value: 'Market Research', sortOrder: 10 },
    { category: 'LEAD_SOURCE', label: 'Walk-in', value: 'Walk-in', sortOrder: 11 },
    { category: 'LEAD_SOURCE', label: 'Other', value: 'Other', sortOrder: 12 },

    { category: 'PRIORITY', label: 'High', value: 'HIGH', sortOrder: 1 },
    { category: 'PRIORITY', label: 'Medium', value: 'MEDIUM', sortOrder: 2 },
    { category: 'PRIORITY', label: 'Low', value: 'LOW', sortOrder: 3 },
    { category: 'PRIORITY', label: 'Urgent', value: 'URGENT', sortOrder: 4 },

    { category: 'LEAD_STATUS', label: 'New', value: 'NEW', sortOrder: 1 },
    { category: 'LEAD_STATUS', label: 'Contacted', value: 'CONTACTED', sortOrder: 2 },
    { category: 'LEAD_STATUS', label: 'Interested', value: 'INTERESTED', sortOrder: 3 },
    { category: 'LEAD_STATUS', label: 'Follow-up', value: 'FOLLOW_UP', sortOrder: 4 },
    { category: 'LEAD_STATUS', label: 'Proposal Sent', value: 'PROPOSAL_SENT', sortOrder: 5 },
    { category: 'LEAD_STATUS', label: 'Negotiation', value: 'NEGOTIATION', sortOrder: 6 },
    { category: 'LEAD_STATUS', label: 'Won', value: 'WON', sortOrder: 7 },
    { category: 'LEAD_STATUS', label: 'Lost', value: 'LOST', sortOrder: 8 },
    { category: 'LEAD_STATUS', label: 'On Hold', value: 'ON_HOLD', sortOrder: 9 },
  ];

  for (const d of dropdowns) {
    await prisma.dropdownOption.upsert({
      where: {
        category_value: {
          category: d.category,
          value: d.value,
        },
      },
      update: { label: d.label, sortOrder: d.sortOrder },
      create: {
        category: d.category,
        label: d.label,
        value: d.value,
        sortOrder: d.sortOrder,
        isSystem: true,
      },
    });
  }
  console.log(`Seeded ${dropdowns.length} Dropdown Options.`);

  // 8. Seed System Settings
  const settings = [
    { key: 'COMPANY_NAME', value: 'CodesSeven Technologies', category: 'BRAND', isPublic: true },
    { key: 'COMPANY_TAGLINE', value: 'We Engineer Scalable Software, Cloud & AI Systems.', category: 'BRAND', isPublic: true },
    { key: 'COMPANY_WEBSITE', value: 'https://codesseven.com', category: 'BRAND', isPublic: true },
    { key: 'CRM_PORTAL_URL', value: 'https://crm.codesseven.com', category: 'BRAND', isPublic: true },
    { key: 'COMPANY_EMAIL', value: 'info@codesseven.com', category: 'BRAND', isPublic: true },
    { key: 'COMPANY_PHONE', value: '+91 98765 43210', category: 'BRAND', isPublic: true },
    { key: 'COMPANY_ADDRESS', value: 'CodesSeven Tech Hub, Pune, Maharashtra 411001', category: 'BRAND', isPublic: true },
    { key: 'COMPANY_GSTIN', value: '27AAAAA0000A1Z5', category: 'TAX', isPublic: true },
    { key: 'COMPANY_PAN', value: 'AAAAA0000A', category: 'TAX', isPublic: true },
    { key: 'DEFAULT_GST_RATE', value: '18', category: 'TAX', isPublic: true },
    { key: 'BANK_NAME', value: 'HDFC Bank', category: 'PAYMENT', isPublic: true },
    { key: 'BANK_ACCOUNT_NAME', value: 'CodesSeven Technologies', category: 'PAYMENT', isPublic: true },
    { key: 'BANK_ACCOUNT_NUMBER', value: '50200012345678', category: 'PAYMENT', isPublic: true },
    { key: 'BANK_IFSC', value: 'HDFC0001234', category: 'PAYMENT', isPublic: true },
    { key: 'BANK_BRANCH', value: 'Pune Central Branch', category: 'PAYMENT', isPublic: true },
    { key: 'UPI_ID', value: 'codesseven@upi', category: 'PAYMENT', isPublic: true },
    { key: 'WHATSAPP_ENABLED', value: 'false', category: 'WHATSAPP', isPublic: false },
    { key: 'WHATSAPP_PHONE_ID', value: '', category: 'WHATSAPP', isPublic: false },
    { key: 'WHATSAPP_WABA_ID', value: '', category: 'WHATSAPP', isPublic: false },
    { key: 'EMAIL_PROVIDER', value: 'resend', category: 'EMAIL', isPublic: false },
  ];

  for (const s of settings) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      update: { value: s.value, category: s.category, isPublic: s.isPublic },
      create: {
        key: s.key,
        value: s.value,
        category: s.category,
        isPublic: s.isPublic,
      },
    });
  }
  console.log(`Seeded ${settings.length} System Settings.`);

  // 9. Seed Working Starter Data (Leads, Client, Follow-up, Project)
  const superAdmin = await prisma.user.findUnique({ where: { email: 'admin@codesseven.com' } });
  const employee = await prisma.user.findUnique({ where: { email: 'employee@codesseven.com' } });

  if (superAdmin && employee) {
    // Hotel Lead
    const hotelLead = await prisma.lead.upsert({
      where: { leadId: 'CS-LD-2026-000001' },
      update: {},
      create: {
        leadId: 'CS-LD-2026-000001',
        companyName: 'Hotel Grand Residency',
        contactPerson: 'Sunil Jagtap',
        phone: '+91 98220 12345',
        whatsappNumber: '+91 98220 12345',
        email: 'info@hotelgrandresidency.in',
        website: 'https://hotelgrandresidency.in',
        address: 'Station Road, Pune',
        city: 'Pune',
        state: 'Maharashtra',
        industryName: 'Hotel',
        serviceRequirement: 'Hotel Management Software',
        leadSource: 'Google Maps',
        budget: 75000,
        priority: Priority.HIGH,
        status: LeadStatus.INTERESTED,
        assignedToId: employee.id,
        createdById: superAdmin.id,
        nextFollowUpDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
        notes: 'Requested demo for 40-room inventory, front desk check-in, and dining POS.',
      },
    });

    // School Lead
    const schoolLead = await prisma.lead.upsert({
      where: { leadId: 'CS-LD-2026-000002' },
      update: {},
      create: {
        leadId: 'CS-LD-2026-000002',
        companyName: 'St. Xavier Public School',
        contactPerson: 'Fr. David Lobo',
        phone: '+91 98221 67890',
        whatsappNumber: '+91 98221 67890',
        email: 'contact@stxavierschool.edu',
        address: 'MG Road, Nashik',
        city: 'Nashik',
        state: 'Maharashtra',
        industryName: 'School',
        serviceRequirement: 'School Management Software',
        leadSource: 'Referral',
        budget: 65000,
        priority: Priority.HIGH,
        status: LeadStatus.PROPOSAL_SENT,
        assignedToId: employee.id,
        createdById: superAdmin.id,
        nextFollowUpDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000),
        notes: 'Proposal sent for student fee billing, attendance, and exam marks cards.',
      },
    });

    // Seed Follow-up
    await prisma.followUp.upsert({
      where: { followupId: 'CS-FUP-000001' },
      update: {},
      create: {
        followupId: 'CS-FUP-000001',
        leadId: hotelLead.id,
        type: FollowUpType.CALL,
        scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        status: FollowUpStatus.PENDING,
        assignedToId: employee.id,
        createdById: superAdmin.id,
        remarks: 'Follow up on software demo schedule with General Manager.',
      },
    });

    // Seed Client (converted from previous won lead)
    const client = await prisma.client.upsert({
      where: { clientId: 'CS-CL-000001' },
      update: {},
      create: {
        clientId: 'CS-CL-000001',
        companyName: 'Akshay Palace Hotel & Banquets',
        contactPerson: 'Akshay Shinde',
        phone: '+91 98230 45678',
        whatsappNumber: '+91 98230 45678',
        email: 'client@hotelakshaypalace.com',
        billingAddress: 'Highway Junction, Ahmednagar Road',
        city: 'Ahmednagar',
        state: 'Maharashtra',
        country: 'India',
        postalCode: '414001',
        gstin: '27AABCH1234F1Z1',
        status: ClientStatus.ACTIVE,
        assignedToId: employee.id,
        createdById: superAdmin.id,
        notes: 'Contract signed for custom website & banquet booking portal.',
      },
    });

    // Link client user for Client Portal
    const clientUser = await prisma.user.upsert({
      where: { email: 'client@hotelakshaypalace.com' },
      update: {},
      create: {
        email: 'client@hotelakshaypalace.com',
        name: 'Akshay Shinde (Client Rep)',
        role: Role.CLIENT,
        passwordHash: defaultPasswordHash,
        phone: '+91 98230 45678',
        isActive: true,
        isEmailVerified: true,
      },
    });

    await prisma.client.update({
      where: { id: client.id },
      data: { userId: clientUser.id },
    });

    // Seed Project
    const project = await prisma.project.upsert({
      where: { projectId: 'CS-PRJ-000001' },
      update: {},
      create: {
        projectId: 'CS-PRJ-000001',
        title: 'Akshay Palace Website & Banquet Booking Portal',
        description: 'Responsive luxury hotel website with real-time banquet hall reservation and virtual room preview.',
        clientId: client.id,
        managerId: superAdmin.id,
        progressPercent: 65,
        status: 'IN_PROGRESS',
        budget: 65000,
        spent: 35000,
        stagingUrl: 'https://staging.hotelakshaypalace.codesseven.com',
        targetEndDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      },
    });

    // Seed Milestone
    await prisma.projectMilestone.createMany({
      data: [
        { projectId: project.id, title: 'UI/UX Mockups & Brand Design', status: 'COMPLETED', order: 1 },
        { projectId: project.id, title: 'Frontend Responsive Development', status: 'COMPLETED', order: 2 },
        { projectId: project.id, title: 'Banquet Hall Reservation API & Calendar', status: 'IN_PROGRESS', order: 3 },
        { projectId: project.id, title: 'Payment Gateway Integration & UAT', status: 'PENDING', order: 4 },
      ],
      skipDuplicates: true,
    });

    // Seed Invoice
    const invoice = await prisma.invoice.upsert({
      where: { invoiceId: 'CS-INV-2026-000001' },
      update: {},
      create: {
        invoiceId: 'CS-INV-2026-000001',
        clientId: client.id,
        projectId: project.id,
        invoiceDate: new Date(),
        dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
        subtotal: 50000,
        discount: 0,
        taxRate: 18,
        cgst: 4500,
        sgst: 4500,
        igst: 0,
        isInterState: false,
        totalAmount: 59000,
        paidAmount: 29500,
        balanceAmount: 29500,
        status: 'PARTIALLY_PAID',
        notes: '50% Advance for Akshay Palace Hotel Website & Banquet Portal.',
        terms: 'Payment due within 15 days of invoice date. 18% p.a. interest applicable on delayed payments.',
      },
    });

    // Seed Invoice Item
    await prisma.invoiceItem.createMany({
      data: [
        {
          invoiceId: invoice.id,
          description: 'Design & Engineering of Luxury Hotel Website & Banquet Booking Portal',
          hsnSac: '998313',
          quantity: 1,
          unitPrice: 50000,
          amount: 50000,
          itemOrder: 1,
        },
      ],
      skipDuplicates: true,
    });

    // Seed Payment
    await prisma.payment.upsert({
      where: { paymentId: 'CS-PAY-2026-000001' },
      update: {},
      create: {
        paymentId: 'CS-PAY-2026-000001',
        invoiceId: invoice.id,
        clientId: client.id,
        amount: 29500,
        method: 'BANK_TRANSFER',
        referenceNumber: 'HDFC202602189912',
        utrNumber: 'HDFCR2026021899120',
        status: 'CONFIRMED',
        recordedById: superAdmin.id,
        confirmedById: superAdmin.id,
        notes: 'Advance 50% received via NEFT.',
      },
    });

    console.log('Starter Leads, Client, Project, and Invoice seeded successfully.');
  }

  console.log('--- Database Seed Complete! ---');
}

main()
  .catch((e) => {
    console.error('Error during seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
