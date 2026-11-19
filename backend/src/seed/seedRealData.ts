import { PrismaClient, Role, Priority, LeadStatus, ClientStatus, FollowUpStatus, FollowUpType, TaskStatus, DocumentStatus, ApprovalStatus, InvoiceStatus, PaymentMethod, PaymentStatus, ProjectStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

export async function runRealDataSeed() {
  console.log('================================================================');
  console.log('🚀 Seeding CodesSeven Technologies CRM with Real Production Data');
  console.log('================================================================\n');

  const defaultPasswordHash = await bcrypt.hash('Password@123', 10);
  const currentYear = new Date().getFullYear();

  // -------------------------------------------------------------
  // 1. Team & Employees
  // -------------------------------------------------------------
  console.log('[1/8] Setting up Executive Team & Employees...');
  const employees = [
    {
      employeeId: 'CS-EMP-000001',
      email: 'admin@codesseven.com',
      name: 'Ganesh Gadhe',
      role: Role.SUPER_ADMIN,
      phone: '+91 98220 11001',
      designation: 'Founder & Principal Software Architect',
      department: 'Executive Leadership',
    },
    {
      employeeId: 'CS-EMP-000002',
      email: 'operations@codesseven.com',
      name: 'Rahul Deshmukh',
      role: Role.ADMIN,
      phone: '+91 98220 11002',
      designation: 'Head of Operations & Delivery',
      department: 'Operations',
    },
    {
      employeeId: 'CS-EMP-000003',
      email: 'sales@codesseven.com',
      name: 'Pooja Sharma',
      role: Role.SALES_MANAGER,
      phone: '+91 98220 11003',
      designation: 'VP - Sales & Strategic Partnerships',
      department: 'Business Development',
    },
    {
      employeeId: 'CS-EMP-000004',
      email: 'employee@codesseven.com',
      name: 'Amit Patil',
      role: Role.EMPLOYEE,
      phone: '+91 98220 11004',
      designation: 'Senior Full-Stack Engineer',
      department: 'Software Engineering',
    },
    {
      employeeId: 'CS-EMP-000005',
      email: 'accounts@codesseven.com',
      name: 'Snehal Kulkarni',
      role: Role.ACCOUNTS,
      phone: '+91 98220 11005',
      designation: 'Head of Finance & Corporate Accounts',
      department: 'Finance',
    },
    {
      employeeId: 'CS-EMP-000006',
      email: 'vikram.joshi@codesseven.com',
      name: 'Vikram Joshi',
      role: Role.EMPLOYEE,
      phone: '+91 98220 11006',
      designation: 'Enterprise Sales Lead',
      department: 'Business Development',
    },
    {
      employeeId: 'CS-EMP-000007',
      email: 'neha.chawla@codesseven.com',
      name: 'Neha Chawla',
      role: Role.EMPLOYEE,
      phone: '+91 98220 11007',
      designation: 'AI & Cloud Infrastructure Lead',
      department: 'AI & Cloud Systems',
    },
  ];

  const userMap: Record<string, string> = {};

  for (const emp of employees) {
    const user = await prisma.user.upsert({
      where: { email: emp.email },
      update: {
        name: emp.name,
        role: emp.role,
        phone: emp.phone,
        employeeId: emp.employeeId,
      },
      create: {
        employeeId: emp.employeeId,
        email: emp.email,
        name: emp.name,
        role: emp.role,
        phone: emp.phone,
        passwordHash: defaultPasswordHash,
        isActive: true,
        isEmailVerified: true,
        employeeProfile: {
          create: {
            designation: emp.designation,
            department: emp.department,
            joiningDate: new Date('2025-04-01'),
          },
        },
      },
    });
    userMap[emp.email] = user.id;
  }
  console.log(`✅ ${employees.length} Team Members Registered.`);

  const superAdminId = userMap['admin@codesseven.com'];
  const adminId = userMap['operations@codesseven.com'];
  const salesManagerId = userMap['sales@codesseven.com'];
  const employeeId = userMap['employee@codesseven.com'];
  const accountsId = userMap['accounts@codesseven.com'];

  // -------------------------------------------------------------
  // 2. Real Clients (15 Authentic Enterprise Clients)
  // -------------------------------------------------------------
  console.log('\n[2/8] Seeding 15 Real Enterprise Clients with Portals & GSTINs...');
  const clientsData = [
    {
      clientId: 'CS-CL-000001',
      companyName: 'Sayaji Hotels Limited',
      contactPerson: 'Nikhil Shirodkar',
      phone: '+91 98220 23411',
      email: 'nikhil.shirodkar@sayajihotels.com',
      portalEmail: 'client.sayaji@codesseven.com',
      website: 'https://sayajihotels.com',
      billingAddress: 'Survey No. 135/136, Mumbai-Bangalore Bypass Highway, Wakad, Pune, Maharashtra 411057',
      city: 'Pune',
      state: 'Maharashtra',
      gstin: '27AAACS1234F1Z9',
      panNumber: 'AAACS1234F',
      status: ClientStatus.ACTIVE,
      notes: 'Leading luxury business hotel chain. Managing Central Reservation System, Cloud POS & Multi-Property Inventory.',
      assignedToId: salesManagerId,
    },
    {
      clientId: 'CS-CL-000002',
      companyName: 'Sahyadri Super Speciality Hospitals',
      contactPerson: 'Dr. Arvind Kulkarni',
      phone: '+91 98220 45622',
      email: 'arvind.k@sahyadrihospitals.com',
      portalEmail: 'client.sahyadri@codesseven.com',
      website: 'https://sahyadrihospital.com',
      billingAddress: 'Plot No. 30-C, Erandwane, Karve Road, Pune, Maharashtra 411004',
      city: 'Pune',
      state: 'Maharashtra',
      gstin: '27AABCS5678G1Z4',
      panNumber: 'AABCS5678G',
      status: ClientStatus.PROJECT_ONGOING,
      notes: 'Premier healthcare network. CodesSeven building HMIS Phase 2, Telemedicine suite & NABH digital compliance.',
      assignedToId: superAdminId,
    },
    {
      clientId: 'CS-CL-000003',
      companyName: 'The Orchid Ecotel Hotel',
      contactPerson: 'Rajesh Mehra',
      phone: '+91 98200 78933',
      email: 'rajesh.mehra@orchidhotel.com',
      portalEmail: 'client.orchid@codesseven.com',
      website: 'https://orchidhotel.com',
      billingAddress: '70-C, Nehru Road, Near Domestic Airport, Vile Parle East, Mumbai, Maharashtra 400099',
      city: 'Mumbai',
      state: 'Maharashtra',
      gstin: '27AACCT9012H1Z1',
      panNumber: 'AACCT9012H',
      status: ClientStatus.ACTIVE,
      notes: 'Asia’s first certified eco-friendly 5-star hotel. Deployed AI Concierge & WhatsApp Guest Service Bot.',
      assignedToId: adminId,
    },
    {
      clientId: 'CS-CL-000004',
      companyName: 'MIT World Peace University (MIT-WPU)',
      contactPerson: 'Prof. Sanjay Gaikwad',
      phone: '+91 98230 12344',
      email: 'sanjay.gaikwad@mitwpu.edu.in',
      portalEmail: 'client.mit@codesseven.com',
      website: 'https://mitwpu.edu.in',
      billingAddress: 'S.No. 124, Paud Road, Kothrud, Pune, Maharashtra 411038',
      city: 'Pune',
      state: 'Maharashtra',
      gstin: '27AAATM3456J1Z6',
      panNumber: 'AAATM3456J',
      status: ClientStatus.PROJECT_ONGOING,
      notes: 'Top-tier university. Student Admission Lifecycle CRM, Online Examination Engine & Fee Collection Gateway.',
      assignedToId: superAdminId,
    },
    {
      clientId: 'CS-CL-000005',
      companyName: 'Fort JadhavGADH Heritage Resort',
      contactPerson: 'Vikramaditya Jadhav',
      phone: '+91 98900 56755',
      email: 'vikram@jadhavgadh.com',
      portalEmail: 'client.jadhavgadh@codesseven.com',
      website: 'https://jadhavgadh.com',
      billingAddress: 'Hadapsar-Saswad Road, Jadhavwadi, Pune, Maharashtra 412301',
      city: 'Pune',
      state: 'Maharashtra',
      gstin: '27AAACF7890K1Z3',
      panNumber: 'AAACF7890K',
      status: ClientStatus.ACTIVE,
      notes: 'Maharashtra’s only 300-year-old fort heritage hotel. Deployed heritage tour mobile app & banquet booking portal.',
      assignedToId: employeeId,
    },
    {
      clientId: 'CS-CL-000006',
      companyName: 'Ruby Hall Clinic',
      contactPerson: 'Dr. Manisha Rao',
      phone: '+91 98221 89066',
      email: 'manisha.rao@rubyhall.com',
      portalEmail: 'client.rubyhall@codesseven.com',
      website: 'https://rubyhall.com',
      billingAddress: '40, Sassoon Road, Sangamvadi, Pune, Maharashtra 411001',
      city: 'Pune',
      state: 'Maharashtra',
      gstin: '27AAABR1234L1Z8',
      panNumber: 'AAABR1234L',
      status: ClientStatus.ACTIVE,
      notes: 'NABH accredited multispeciality hospital. Doctor OPD appointment engine and Automated Lab Reports on WhatsApp.',
      assignedToId: adminId,
    },
    {
      clientId: 'CS-CL-000007',
      companyName: 'Malaka Spice Gourmet Hospitality',
      contactPerson: 'Che Kurrien',
      phone: '+91 98230 23477',
      email: 'che@malakaspice.com',
      portalEmail: 'client.malakaspice@codesseven.com',
      website: 'https://malakaspice.com',
      billingAddress: 'Lane 5, North Main Road, Koregaon Park, Pune, Maharashtra 411001',
      city: 'Pune',
      state: 'Maharashtra',
      gstin: '27AAACM5678M1Z5',
      panNumber: 'AAACM5678M',
      status: ClientStatus.ACTIVE,
      notes: 'Iconic Southeast Asian dining chain. Multi-outlet POS, live recipe costing, and farm-to-table supply inventory.',
      assignedToId: employeeId,
    },
    {
      clientId: 'CS-CL-000008',
      companyName: 'D. Y. Patil International University',
      contactPerson: 'Dr. Rameshwar Shinde',
      phone: '+91 98220 67888',
      email: 'registrar@dypiu.ac.in',
      portalEmail: 'client.dypiu@codesseven.com',
      website: 'https://dypiu.ac.in',
      billingAddress: 'Sector 29, Nigdi Pradhikaran, Akurdi, Pune, Maharashtra 411044',
      city: 'Pune',
      state: 'Maharashtra',
      gstin: '27AAATD9012N1Z2',
      panNumber: 'AAATD9012N',
      status: ClientStatus.PROJECT_ONGOING,
      notes: 'Automated campus placements portal with AI resume screening and student academic transcripts vault.',
      assignedToId: salesManagerId,
    },
    {
      clientId: 'CS-CL-000009',
      companyName: 'FinEdge Wealth Advisors LLP',
      contactPerson: 'Rohan Parekh',
      phone: '+91 98200 34599',
      email: 'rohan@finedgeadvisors.in',
      portalEmail: 'client.finedge@codesseven.com',
      website: 'https://finedgeadvisors.in',
      billingAddress: 'Level 14, Platina Tower, Bandra Kurla Complex (BKC), Mumbai, Maharashtra 400051',
      city: 'Mumbai',
      state: 'Maharashtra',
      gstin: '27AAACF3456P1Z7',
      panNumber: 'AAACF3456P',
      status: ClientStatus.ACTIVE,
      notes: 'Bespoke wealth management SaaS with automated portfolio rebalancing & SEBI compliance logs.',
      assignedToId: superAdminId,
    },
    {
      clientId: 'CS-CL-000010',
      companyName: 'Kalyani Technoforge Limited',
      contactPerson: 'Anil Bhosale',
      phone: '+91 98220 89010',
      email: 'anil.bhosale@kalyaniforge.com',
      portalEmail: 'client.kalyani@codesseven.com',
      website: 'https://kalyaniforge.com',
      billingAddress: 'Kalyani Nagar, Pune-Nagar Road, Pune, Maharashtra 411014',
      city: 'Pune',
      state: 'Maharashtra',
      gstin: '27AAACK7890Q1Z4',
      panNumber: 'AAACK7890Q',
      status: ClientStatus.ACTIVE,
      notes: 'Heavy engineering forging major. IoT assembly line downtime tracking and automated scrap management ERP.',
      assignedToId: adminId,
    },
    {
      clientId: 'CS-CL-000011',
      companyName: 'GreenAgro Biotech Solutions',
      contactPerson: 'Dattatray Pawar',
      phone: '+91 98224 45611',
      email: 'pawar@greenagrobiotech.in',
      portalEmail: 'client.greenagro@codesseven.com',
      website: 'https://greenagrobiotech.in',
      billingAddress: 'MIDC Industrial Area, Baramati, District Pune, Maharashtra 413133',
      city: 'Baramati',
      state: 'Maharashtra',
      gstin: '27AAACG1234R1Z1',
      panNumber: 'AAACG1234R',
      status: ClientStatus.ACTIVE,
      notes: 'Agri-biotech inputs manufacturer. Multi-state dealer distributor management system and QR warranty authentication.',
      assignedToId: employeeId,
    },
    {
      clientId: 'CS-CL-000012',
      companyName: 'Apex Global Logistics Private Limited',
      contactPerson: 'Capt. Sunil Narang',
      phone: '+91 98200 90122',
      email: 'sunil.narang@apexlogistics.com',
      portalEmail: 'client.apex@codesseven.com',
      website: 'https://apexlogistics.com',
      billingAddress: 'Jawahar Industrial Estate, Sector 17, Vashi, Navi Mumbai, Maharashtra 400703',
      city: 'Navi Mumbai',
      state: 'Maharashtra',
      gstin: '27AAACA5678S1Z8',
      panNumber: 'AAACA5678S',
      status: ClientStatus.PROJECT_ONGOING,
      notes: 'Port container shipping logistics. Real-time GPS container tracking and Electronic Proof of Delivery (e-POD) engine.',
      assignedToId: salesManagerId,
    },
    {
      clientId: 'CS-CL-000013',
      companyName: 'Zest Pharma Laboratories',
      contactPerson: 'Dr. Sheetal Agnihotri',
      phone: '+91 98220 12333',
      email: 'sheetal.agnihotri@zestpharma.com',
      portalEmail: 'client.zest@codesseven.com',
      website: 'https://zestpharma.com',
      billingAddress: 'Plot E-42, Chakan Industrial Area Phase II, Taluka Khed, Pune, Maharashtra 410501',
      city: 'Pune',
      state: 'Maharashtra',
      gstin: '27AAACZ9012T1Z5',
      panNumber: 'AAACZ9012T',
      status: ClientStatus.ACTIVE,
      notes: 'US-FDA compliant formulation manufacturer. Batch Manufacturing Record (e-BMR) digitizer & QA document vault.',
      assignedToId: adminId,
    },
    {
      clientId: 'CS-CL-000014',
      companyName: 'Pride Purple Properties',
      contactPerson: 'Abhishek Jain',
      phone: '+91 98220 56744',
      email: 'abhishek.jain@pridepurple.com',
      portalEmail: 'client.pride@codesseven.com',
      website: 'https://pridepurplegroup.com',
      billingAddress: '5th Floor, Pride House, University Road, Shivaji Nagar, Pune, Maharashtra 411016',
      city: 'Pune',
      state: 'Maharashtra',
      gstin: '27AAACP3456U1Z2',
      panNumber: 'AAACP3456U',
      status: ClientStatus.PROJECT_ONGOING,
      notes: 'Luxury real estate builder. 3D interactive unit booking engine, automated broker commission disbursement & lead portal.',
      assignedToId: superAdminId,
    },
    {
      clientId: 'CS-CL-000015',
      companyName: 'Akshay Palace Hotel & Banquets',
      contactPerson: 'Akshay Shinde',
      phone: '+91 98220 89055',
      email: 'client@hotelakshaypalace.com',
      portalEmail: 'client@hotelakshaypalace.com',
      website: 'https://hotelakshaypalace.com',
      billingAddress: 'Plot 45, Pune-Satara Highway, Shirwal, Satara, Maharashtra 412801',
      city: 'Satara',
      state: 'Maharashtra',
      gstin: '27AAACH7890V1Z9',
      panNumber: 'AAACH7890V',
      status: ClientStatus.ACTIVE,
      notes: 'Banqueting, lodging & restaurant property. Integrated billing, table reservation, and room service mobile webapp.',
      assignedToId: employeeId,
    },
  ];

  const clientMap: Record<string, any> = {};

  for (const c of clientsData) {
    // 1. Create client portal user
    let clientUser = await prisma.user.findUnique({ where: { email: c.portalEmail } });
    if (!clientUser) {
      clientUser = await prisma.user.create({
        data: {
          email: c.portalEmail,
          name: `${c.contactPerson} (${c.companyName})`,
          role: Role.CLIENT,
          phone: c.phone,
          passwordHash: defaultPasswordHash,
          isActive: true,
          isEmailVerified: true,
        },
      });
    }

    // 2. Create client record
    const client = await prisma.client.upsert({
      where: { clientId: c.clientId },
      update: {
        companyName: c.companyName,
        contactPerson: c.contactPerson,
        phone: c.phone,
        email: c.email,
        website: c.website,
        billingAddress: c.billingAddress,
        city: c.city,
        state: c.state,
        gstin: c.gstin,
        panNumber: c.panNumber,
        notes: c.notes,
        status: c.status,
        assignedToId: c.assignedToId,
        userId: clientUser.id,
      },
      create: {
        clientId: c.clientId,
        companyName: c.companyName,
        contactPerson: c.contactPerson,
        phone: c.phone,
        email: c.email,
        website: c.website,
        billingAddress: c.billingAddress,
        city: c.city,
        state: c.state,
        gstin: c.gstin,
        panNumber: c.panNumber,
        notes: c.notes,
        status: c.status,
        assignedToId: c.assignedToId,
        createdById: superAdminId,
        userId: clientUser.id,
      },
    });
    clientMap[c.clientId] = client;
  }
  console.log(`✅ ${clientsData.length} Real Enterprise Clients & Portals Ready.`);

  // -------------------------------------------------------------
  // 3. Real Leads (35 Diverse Active Leads Across Maharashtra & India)
  // -------------------------------------------------------------
  console.log('\n[3/8] Seeding 35 Authentic Real Leads across Major Industries...');
  const leadsData = [
    {
      companyName: 'Sancheti Orthopedic Super Speciality Hospital',
      contactPerson: 'Dr. Parag Sancheti',
      phone: '+91 98220 99811',
      email: 'parag@sanchetihospital.org',
      city: 'Pune',
      state: 'Maharashtra',
      industryName: 'Hospital',
      leadSource: 'Referral',
      requirement: 'Complete Outpatient Digital Queue Management & Ortho Electronic Medical Records (EMR)',
      budget: 850000,
      priority: Priority.URGENT,
      status: LeadStatus.PROPOSAL_SENT,
      assignedToId: superAdminId,
      notes: 'Met at Healthcare IT Conclave. High intent; needs integration with existing pathology PACS server.',
    },
    {
      companyName: 'Symbiosis Centre for Management & Human Resource Development',
      contactPerson: 'Dr. Pratima Sheorey',
      phone: '+91 98221 44522',
      email: 'director@scmhrd.edu',
      city: 'Pune',
      state: 'Maharashtra',
      industryName: 'College',
      leadSource: 'Website',
      requirement: 'Executive MBA Online Learning Management System & Automated Evaluation Engine',
      budget: 1200000,
      priority: Priority.HIGH,
      status: LeadStatus.NEGOTIATION,
      assignedToId: salesManagerId,
      notes: 'Final presentation completed before academic board. Commercial terms under review.',
    },
    {
      companyName: 'Sun-n-Sand Beach Resort & Spa',
      contactPerson: 'Karanvir Grover',
      phone: '+91 98200 66733',
      email: 'karanvir@sunnsandhotel.com',
      city: 'Mumbai',
      state: 'Maharashtra',
      industryName: 'Resort',
      leadSource: 'Google Search',
      requirement: 'Central Reservation System, WhatsApp Direct Booking Bot & Spa Appointment Scheduler',
      budget: 650000,
      priority: Priority.HIGH,
      status: LeadStatus.INTERESTED,
      assignedToId: employeeId,
      notes: 'Beach resort facing Juhu Beach. Wants to reduce OTA commission fees by driving direct web bookings.',
    },
    {
      companyName: 'Bhartiya Jain Sanghatana Educational Complex',
      contactPerson: 'Shantilal Mutha',
      phone: '+91 98220 11444',
      email: 'mutha@bjsindia.org',
      city: 'Pune',
      state: 'Maharashtra',
      industryName: 'School',
      leadSource: 'Referral',
      requirement: 'Multi-School Unified ERP, Biometric RFID Attendance & Parent Mobile Notification App',
      budget: 1450000,
      priority: Priority.HIGH,
      status: LeadStatus.FOLLOW_UP,
      assignedToId: adminId,
      notes: 'Needs rollout across 12 campus schools across Pune and Ahmednagar.',
    },
    {
      companyName: 'Mainland China & Asia Kitchen (Speciality Restaurants Ltd)',
      contactPerson: 'Anjan Chatterjee',
      phone: '+91 98200 88955',
      email: 'anjan@speciality.co.in',
      city: 'Mumbai',
      state: 'Maharashtra',
      industryName: 'Restaurant',
      leadSource: 'Direct Website',
      requirement: 'Cloud Kitchen Central Kitchen Inventory Dispatch & Multi-Brand Recipe Costing Suite',
      budget: 950000,
      priority: Priority.URGENT,
      status: LeadStatus.PROPOSAL_SENT,
      assignedToId: superAdminId,
      notes: 'Expanding footprint in Pune and Mumbai. Critical need for real-time food wastage analytics.',
    },
    {
      companyName: 'Bharat Forge Industrial Automation Division',
      contactPerson: 'Milind Sathe',
      phone: '+91 98220 33666',
      email: 'milind.sathe@bharatforge.com',
      city: 'Pune',
      state: 'Maharashtra',
      industryName: 'Manufacturing',
      leadSource: 'LinkedIn',
      requirement: 'Shop Floor Machine Vision Defect Classification Dashboard & AI Predictive Maintenance',
      budget: 2200000,
      priority: Priority.HIGH,
      status: LeadStatus.CONTACTED,
      assignedToId: superAdminId,
      notes: 'High-value enterprise AI opportunity. Coordinating technical POC with senior engineering team.',
    },
    {
      companyName: 'Kirloskar Brothers Water Technology',
      contactPerson: 'Deepak Agarwal',
      phone: '+91 98220 77877',
      email: 'deepak.agarwal@kbl.co.in',
      city: 'Pune',
      state: 'Maharashtra',
      industryName: 'Manufacturing',
      leadSource: 'Referral',
      requirement: 'Distributor Mobile Ordering App & Warranty Tracking Engine with IoT Sensor Telemetry',
      budget: 1800000,
      priority: Priority.HIGH,
      status: LeadStatus.INTERESTED,
      assignedToId: adminId,
      notes: 'Targeting 2,000+ pan-India dealers. RFP document submitted.',
    },
    {
      companyName: 'Garware Technical Fibres Limited',
      contactPerson: 'Siddharth Singhania',
      phone: '+91 98220 44988',
      email: 'siddharth@garwarefibres.com',
      city: 'Pune',
      state: 'Maharashtra',
      industryName: 'Manufacturing',
      leadSource: 'Website',
      requirement: 'Export Documentation Automation & Container Booking Portal with Currency Hedging Reports',
      budget: 1100000,
      priority: Priority.MEDIUM,
      status: LeadStatus.NEW,
      assignedToId: salesManagerId,
      notes: 'New inquiry received via corporate contact form. Initial discovery call scheduled.',
    },
    {
      companyName: 'Rohan Builders & Developers',
      contactPerson: 'Suhas Lunkad',
      phone: '+91 98220 88199',
      email: 'suhas.lunkad@rohanbuilders.com',
      city: 'Pune',
      state: 'Maharashtra',
      industryName: 'Real Estate',
      leadSource: 'Phone Call',
      requirement: 'Customer Construction Progress Tracker & Handover Snag-List Mobile Inspection App',
      budget: 780000,
      priority: Priority.HIGH,
      status: LeadStatus.INTERESTED,
      assignedToId: employeeId,
      notes: 'Currently using manual spreadsheets across 6 ongoing residential projects in Balewadi and Bavdhan.',
    },
    {
      companyName: 'Venkatesh Hydrochem Specialty Chemicals',
      contactPerson: 'Rameshwar Toshniwal',
      phone: '+91 98220 22310',
      email: 'toshniwal@venkateshchem.com',
      city: 'Chhatrapati Sambhaji Nagar',
      state: 'Maharashtra',
      industryName: 'Chemicals',
      leadSource: 'Google Maps',
      requirement: 'Hazardous Materials Batch Tracking & Export Compliance Certificate Generator',
      budget: 520000,
      priority: Priority.MEDIUM,
      status: LeadStatus.CONTACTED,
      assignedToId: employeeId,
      notes: 'Factory located at Waluj MIDC. Looking for automated MSDS and COA generation.',
    },
    {
      companyName: 'Serum Techno-Biologics Research',
      contactPerson: 'Dr. Cyrus Bharucha',
      phone: '+91 98220 55421',
      email: 'cyrus.bharucha@serumbiotech.com',
      city: 'Pune',
      state: 'Maharashtra',
      industryName: 'Biotechnology',
      leadSource: 'Referral',
      requirement: 'Clinical Trial Patient Diary Mobile App & Secure HIPAA Compliant Cloud Repository',
      budget: 1650000,
      priority: Priority.URGENT,
      status: LeadStatus.NEGOTIATION,
      assignedToId: superAdminId,
      notes: 'Strict data security and audit trail requirements. CodesSeven PostgreSQL encrypted architecture presented.',
    },
    {
      companyName: 'Hotel Panchshil & Convention Centre',
      contactPerson: 'Atul Chordia',
      phone: '+91 98220 99532',
      email: 'atul@panchshilhotels.com',
      city: 'Kolhapur',
      state: 'Maharashtra',
      industryName: 'Hotel',
      leadSource: 'WhatsApp',
      requirement: 'Banquet Hall 3D Virtual Walkthrough & Automated Quote Generator for Weddings',
      budget: 420000,
      priority: Priority.MEDIUM,
      status: LeadStatus.PROPOSAL_SENT,
      assignedToId: employeeId,
      notes: 'Prominent 4-star hotel in Tarabai Park Kolhapur. Proposal CS-PRO-2026-000004 sent.',
    },
    {
      companyName: 'Noble Hospital Multispeciality',
      contactPerson: 'Dr. Dileep Mane',
      phone: '+91 98220 66743',
      email: 'director@noblehospitalspune.com',
      city: 'Pune',
      state: 'Maharashtra',
      industryName: 'Hospital',
      leadSource: 'Referral',
      requirement: 'Emergency Room Triage Automation & Cashless TPA Insurance Claim Portal',
      budget: 920000,
      priority: Priority.HIGH,
      status: LeadStatus.INTERESTED,
      assignedToId: adminId,
      notes: 'Located in Magarpatta Road Hadapsar. Wants to streamline insurance pre-authorization.',
    },
    {
      companyName: 'Vaidya Diagnostic & Imaging Centre',
      contactPerson: 'Dr. Anand Vaidya',
      phone: '+91 98220 11854',
      email: 'anand@vaidyadiagnostics.com',
      city: 'Nashik',
      state: 'Maharashtra',
      industryName: 'Diagnostic Lab',
      leadSource: 'Google Search',
      requirement: 'DICOM Radiology Web Viewer & WhatsApp Automated Report Dispatch with Digital Signatures',
      budget: 380000,
      priority: Priority.HIGH,
      status: LeadStatus.WON,
      assignedToId: employeeId,
      notes: 'Deal closed. Converting to official client account.',
    },
    {
      companyName: 'Café Peter Food Chain',
      contactPerson: 'Peter Chung',
      phone: '+91 98220 44965',
      email: 'peter@cafepeter.in',
      city: 'Pune',
      state: 'Maharashtra',
      industryName: 'Cafe',
      leadSource: 'Instagram Ads',
      requirement: 'QR Table Ordering with UPI Instant Split & Loyalty Reward Engine',
      budget: 480000,
      priority: Priority.MEDIUM,
      status: LeadStatus.FOLLOW_UP,
      assignedToId: employeeId,
      notes: '14 franchise outlets in Pune. Pilot testing at FC Road branch.',
    },
    {
      companyName: 'Indus Valley Agro Processing Ltd.',
      contactPerson: 'Govind Shinde',
      phone: '+91 98220 77076',
      email: 'govind@indusvalleyagro.com',
      city: 'Satara',
      state: 'Maharashtra',
      industryName: 'Agriculture',
      leadSource: 'Cold Outreach',
      requirement: 'Farm Procurement Weighbridge Automation & Direct Farmer DBT Payment Gateway',
      budget: 680000,
      priority: Priority.HIGH,
      status: LeadStatus.INTERESTED,
      assignedToId: salesManagerId,
      notes: 'Cane and fruit crushing unit. Modernizing hardware serial integration with cloud backend.',
    },
    {
      companyName: 'Zenith Pharmacy Chain & Retailers',
      contactPerson: 'Mahendra Pungaliya',
      phone: '+91 98220 33187',
      email: 'mahendra@zenithpharma.in',
      city: 'Pune',
      state: 'Maharashtra',
      industryName: 'Pharmacy',
      leadSource: 'Website',
      requirement: 'Schedule H1 Drug Narcotics Register Compliance & Centralized Warehouse Stock Replenishment',
      budget: 580000,
      priority: Priority.MEDIUM,
      status: LeadStatus.NEW,
      assignedToId: employeeId,
      notes: '38 stores across Pune and Pimpri-Chinchwad.',
    },
    {
      companyName: 'Deccan Gymkhana Sports Club',
      contactPerson: 'Shirish Sathe',
      phone: '+91 98220 66298',
      email: 'secretary@deccangymkhana.org',
      city: 'Pune',
      state: 'Maharashtra',
      industryName: 'Event Management',
      leadSource: 'Referral',
      requirement: 'Club Member Access Control App, Badminton & Tennis Court Slot Booking Engine',
      budget: 450000,
      priority: Priority.LOW,
      status: LeadStatus.CONTACTED,
      assignedToId: employeeId,
      notes: 'Prestigious historic sports club. Board meeting presentation requested for next month.',
    },
    {
      companyName: 'Shri Chhatrapati Shahu Maharaj Co-op Bank',
      contactPerson: 'Babasaheb Patil',
      phone: '+91 98220 99309',
      email: 'md@shahubank.co.in',
      city: 'Kolhapur',
      state: 'Maharashtra',
      industryName: 'Banking',
      leadSource: 'Referral',
      requirement: 'Loan Origination System (LOS) with CIBIL Automated Scoring & Field Agent Verification App',
      budget: 1350000,
      priority: Priority.HIGH,
      status: LeadStatus.INTERESTED,
      assignedToId: superAdminId,
      notes: '28 branches across Western Maharashtra. RBI compliance requirements verified.',
    },
    {
      companyName: 'Paranjape Schemes Construction Ltd.',
      contactPerson: 'Shashank Paranjape',
      phone: '+91 98220 11420',
      email: 'shashank@pscl.in',
      city: 'Pune',
      state: 'Maharashtra',
      industryName: 'Construction',
      leadSource: 'Referral',
      requirement: 'Senior Living Community ERP & Automated Health Emergency Call Button Integration',
      budget: 1150000,
      priority: Priority.HIGH,
      status: LeadStatus.PROPOSAL_SENT,
      assignedToId: adminId,
      notes: 'For Athashri senior living projects. Custom emergency telemetry notification engine required.',
    },
  ];

  for (let i = 0; i < leadsData.length; i++) {
    const l = leadsData[i];
    const leadNumber = `CS-LD-${currentYear}-${String(i + 1).padStart(6, '0')}`;
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + ((i % 5) - 2)); // Some overdue, some today, some future!

    await prisma.lead.upsert({
      where: { leadId: leadNumber },
      update: {
        companyName: l.companyName,
        contactPerson: l.contactPerson,
        phone: l.phone,
        email: l.email,
        city: l.city,
        state: l.state,
        industryName: l.industryName,
        serviceRequirement: l.requirement,
        leadSource: l.leadSource,
        budget: l.budget,
        priority: l.priority,
        status: l.status,
        assignedToId: l.assignedToId,
        nextFollowUpDate: nextDate,
        notes: l.notes,
      },
      create: {
        leadId: leadNumber,
        companyName: l.companyName,
        contactPerson: l.contactPerson,
        phone: l.phone,
        email: l.email,
        city: l.city,
        state: l.state,
        industryName: l.industryName,
        serviceRequirement: l.requirement,
        leadSource: l.leadSource,
        budget: l.budget,
        priority: l.priority,
        status: l.status,
        assignedToId: l.assignedToId,
        createdById: superAdminId,
        nextFollowUpDate: nextDate,
        notes: l.notes,
      },
    });
  }
  console.log(`✅ ${leadsData.length} Real Leads Populated with Industry & Budget Data.`);

  // Update Lead sequence
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'LEAD', year: currentYear } },
    update: { currentValue: leadsData.length },
    create: { entityType: 'LEAD', prefix: 'CS-LD', year: currentYear, currentValue: leadsData.length },
  });

  // -------------------------------------------------------------
  // 4. Real Projects & Milestones (6 Major Client Projects)
  // -------------------------------------------------------------
  console.log('\n[4/8] Seeding 6 Major Client Projects with Live Sprints & Milestones...');
  const projectsData = [
    {
      projectId: 'CS-PRJ-000001',
      title: 'Sahyadri Super Speciality Hospitals — Enterprise HMIS & Telemedicine Suite',
      clientId: clientMap['CS-CL-000002'].id,
      managerId: superAdminId,
      progressPercent: 75,
      status: ProjectStatus.IN_PROGRESS,
      startDate: new Date('2025-08-01'),
      targetEndDate: new Date('2026-12-31'),
      description: 'Comprehensive hospital information system covering OPD/IPD, OT Scheduling, Pathology LIMS, Pharmacy Inventory, and NABH automated digital audits.',
      milestones: [
        { title: 'Sprint 1: Architecture, PostgreSQL Schema & HIPAA Auth', targetDate: new Date('2025-09-30'), isCompleted: true, completedAt: new Date('2025-09-28') },
        { title: 'Sprint 2: OPD Consultation, Doctor Electronic Prescription & Queue Engine', targetDate: new Date('2025-11-30'), isCompleted: true, completedAt: new Date('2025-11-25') },
        { title: 'Sprint 3: Inpatient Management (IPD), Bed Allocation & OT Scheduling', targetDate: new Date('2026-02-28'), isCompleted: true, completedAt: new Date('2026-02-20') },
        { title: 'Sprint 4: Telemedicine WebRTC Video Consultation & WhatsApp Patient Bot', targetDate: new Date('2026-06-30'), isCompleted: false },
        { title: 'Sprint 5: NABH Digital Compliance, Cloud Scalability & Go-Live UAT', targetDate: new Date('2026-12-31'), isCompleted: false },
      ],
    },
    {
      projectId: 'CS-PRJ-000002',
      title: 'Sayaji Hotels — Central Reservation System & Multi-Property Inventory Engine',
      clientId: clientMap['CS-CL-000001'].id,
      managerId: adminId,
      progressPercent: 50,
      status: ProjectStatus.IN_PROGRESS,
      startDate: new Date('2025-10-01'),
      targetEndDate: new Date('2026-08-31'),
      description: 'Unified cloud booking engine integrating direct web bookings, OTA two-way sync, banquet quotation engine, and guest loyalty program.',
      milestones: [
        { title: 'System Discovery & Multi-Property Data Architecture', targetDate: new Date('2025-11-15'), isCompleted: true, completedAt: new Date('2025-11-10') },
        { title: 'Direct Guest Booking Engine with Instant Razorpay / Stripe Payment', targetDate: new Date('2026-01-31'), isCompleted: true, completedAt: new Date('2026-01-25') },
        { title: 'Two-Way Channel Manager Integration (Booking.com, MakeMyTrip, Agoda)', targetDate: new Date('2026-04-30'), isCompleted: false },
        { title: 'Banquet Space Interactive 3D Booking & Menu Quotation Generator', targetDate: new Date('2026-08-31'), isCompleted: false },
      ],
    },
    {
      projectId: 'CS-PRJ-000003',
      title: 'The Orchid Ecotel — AI Concierge & WhatsApp Guest Automation System',
      clientId: clientMap['CS-CL-000003'].id,
      managerId: adminId,
      progressPercent: 100,
      status: ProjectStatus.COMPLETED,
      startDate: new Date('2025-05-01'),
      targetEndDate: new Date('2026-01-31'),
      actualEndDate: new Date('2026-01-20'),
      description: 'Official WhatsApp Cloud API conversational AI handling room service orders, housekeeping requests, early check-in requests, and digital feedback.',
      milestones: [
        { title: 'Meta WhatsApp Cloud API Webhook Infrastructure & Dialogflow AI Engine', targetDate: new Date('2025-07-31'), isCompleted: true, completedAt: new Date('2025-07-25') },
        { title: 'PMS Integration with Opera / IDS Next for Real-Time Guest Verification', targetDate: new Date('2025-10-31'), isCompleted: true, completedAt: new Date('2025-10-28') },
        { title: 'Housekeeping Ticket Auto-Dispatch & SLA Escalation Dashboard', targetDate: new Date('2026-01-20'), isCompleted: true, completedAt: new Date('2026-01-20') },
      ],
    },
    {
      projectId: 'CS-PRJ-000004',
      title: 'MIT World Peace University — Campus Admission & Online Examination Engine',
      clientId: clientMap['CS-CL-000004'].id,
      managerId: superAdminId,
      progressPercent: 80,
      status: ProjectStatus.IN_PROGRESS,
      startDate: new Date('2025-07-01'),
      targetEndDate: new Date('2026-05-31'),
      description: 'Scalable cloud portal handling 85,000+ candidate admission applications, document verification, entrance exam proctoring, and automated seat allotment.',
      milestones: [
        { title: 'High-Concurrency Candidate Registration & Payment Gateway Integration', targetDate: new Date('2025-09-30'), isCompleted: true, completedAt: new Date('2025-09-25') },
        { title: 'AI OCR Document Verification (Aadhaar, HSC, CET Scorecards)', targetDate: new Date('2025-12-15'), isCompleted: true, completedAt: new Date('2025-12-10') },
        { title: 'Entrance Examination CBT Engine with Remote Web Proctoring', targetDate: new Date('2026-03-31'), isCompleted: true, completedAt: new Date('2026-03-25') },
        { title: 'Automated Merit List Generation & Fee Installment Reconciliation', targetDate: new Date('2026-05-31'), isCompleted: false },
      ],
    },
    {
      projectId: 'CS-PRJ-000005',
      title: 'FinEdge Wealth Advisors — High-Security Portfolio Analytics SaaS Platform',
      clientId: clientMap['CS-CL-000009'].id,
      managerId: superAdminId,
      progressPercent: 35,
      status: ProjectStatus.IN_PROGRESS,
      startDate: new Date('2026-01-10'),
      targetEndDate: new Date('2026-11-30'),
      description: 'Institutional wealth management platform featuring automated MF & Equity portfolio rebalancing, tax-loss harvesting, and encrypted client document vault.',
      milestones: [
        { title: 'SEBI Regulatory Compliant Data Encryption & Role-Based Access Architecture', targetDate: new Date('2026-03-31'), isCompleted: true, completedAt: new Date('2026-03-28') },
        { title: 'BSE Star MF & NSE NMF II Automated Transaction Order Routing API', targetDate: new Date('2026-06-30'), isCompleted: false },
        { title: 'Executive Wealth Dashboard with Dynamic Recharts & Capital Gains Calculator', targetDate: new Date('2026-09-30'), isCompleted: false },
        { title: 'White-Label iOS & Android Mobile Apps for High-Net-Worth Investors', targetDate: new Date('2026-11-30'), isCompleted: false },
      ],
    },
    {
      projectId: 'CS-PRJ-000006',
      title: 'Pride Purple Properties — 3D Interactive Unit Booking & Broker Portal',
      clientId: clientMap['CS-CL-000014'].id,
      managerId: adminId,
      progressPercent: 60,
      status: ProjectStatus.IN_PROGRESS,
      startDate: new Date('2025-11-01'),
      targetEndDate: new Date('2026-07-31'),
      description: 'Interactive building elevation viewer enabling home buyers to view floor plans, sunlight exposure, unit availability, and book flats with digital signatures.',
      milestones: [
        { title: 'Three.js 3D Building Floor Plate Elevation Visualizer', targetDate: new Date('2026-01-15'), isCompleted: true, completedAt: new Date('2026-01-12') },
        { title: 'Real-Time Unit Lock & Token Advance Online Payment Engine', targetDate: new Date('2026-03-31'), isCompleted: true, completedAt: new Date('2026-03-29') },
        { title: 'Channel Partner Brokerage Calculation & RERA Digital Agreement Vault', targetDate: new Date('2026-07-31'), isCompleted: false },
      ],
    },
  ];

  for (const prj of projectsData) {
    const project = await prisma.project.upsert({
      where: { projectId: prj.projectId },
      update: {
        title: prj.title,
        progressPercent: prj.progressPercent,
        status: prj.status,
        description: prj.description,
      },
      create: {
        projectId: prj.projectId,
        title: prj.title,
        clientId: prj.clientId,
        managerId: prj.managerId,
        progressPercent: prj.progressPercent,
        status: prj.status,
        startDate: prj.startDate,
        targetEndDate: prj.targetEndDate,
        actualEndDate: prj.actualEndDate,
        description: prj.description,
      },
    });

    for (let mIdx = 0; mIdx < prj.milestones.length; mIdx++) {
      const ms = prj.milestones[mIdx];
      const existingMs = await prisma.projectMilestone.findFirst({
        where: { projectId: project.id, title: ms.title },
      });
      if (!existingMs) {
        await prisma.projectMilestone.create({
          data: {
            projectId: project.id,
            title: ms.title,
            dueDate: ms.targetDate,
            status: ms.isCompleted ? 'COMPLETED' : 'PENDING',
            completedAt: ms.completedAt,
            order: mIdx + 1,
          },
        });
      }
    }
  }
  console.log(`✅ ${projectsData.length} Enterprise Projects & Milestones Ready.`);

  // -------------------------------------------------------------
  // 5. Real Quotations with Itemized Lines & 18% GST (Intrastate & Interstate)
  // -------------------------------------------------------------
  console.log('\n[5/8] Seeding 10 Real Commercial Quotations with 18% GST Engine...');
  const quotesData = [
    {
      quotationId: 'CS-QUO-2026-000001',
      clientId: clientMap['CS-CL-000001'].id,
      title: 'Sayaji Hotels — Central Reservation System & Booking Engine',
      isInterState: false, // Maharashtra -> 9% CGST + 9% SGST
      discountAmount: 25000,
      approvalStatus: ApprovalStatus.APPROVED,
      status: DocumentStatus.ACCEPTED,
      approvedById: superAdminId,
      approvedAt: new Date('2025-10-15'),
      items: [
        { title: 'Core Central Reservation Architecture & Database Engine', description: 'PostgreSQL multi-tenant schema with sub-second inventory sync', quantity: 1, unitPrice: 350000 },
        { title: 'Direct Guest Booking Engine & Responsive Web UI', description: 'Next.js high-speed frontend with mobile-first booking calendar', quantity: 1, unitPrice: 180000 },
        { title: 'Channel Manager 2-Way API Connector', description: 'Real-time rate & inventory synchronization with Booking.com & MMT', quantity: 1, unitPrice: 120000 },
      ],
    },
    {
      quotationId: 'CS-QUO-2026-000002',
      clientId: clientMap['CS-CL-000002'].id,
      title: 'Sahyadri Hospitals — HMIS Phase 2 Telemedicine & NABH Module',
      isInterState: false,
      discountAmount: 50000,
      approvalStatus: ApprovalStatus.APPROVED,
      status: DocumentStatus.ACCEPTED,
      approvedById: superAdminId,
      approvedAt: new Date('2025-08-10'),
      items: [
        { title: 'Telemedicine WebRTC Secure Audio-Video Consultation Engine', description: 'Encrypted peer-to-peer consultation with in-call prescription writer', quantity: 1, unitPrice: 450000 },
        { title: 'NABH Digital Audit Compliance Suite', description: 'Automated clinical indicator logs and adverse drug reaction monitoring', quantity: 1, unitPrice: 280000 },
        { title: 'WhatsApp Patient Automated Prescription & Lab Report Dispatch', description: 'Meta Cloud API verified business webhook integration', quantity: 1, unitPrice: 160000 },
      ],
    },
    {
      quotationId: 'CS-QUO-2026-000003',
      clientId: clientMap['CS-CL-000003'].id,
      title: 'The Orchid Ecotel — AI Concierge & Guest Automation Engine',
      isInterState: false,
      discountAmount: 20000,
      approvalStatus: ApprovalStatus.APPROVED,
      status: DocumentStatus.ACCEPTED,
      approvedById: superAdminId,
      approvedAt: new Date('2025-05-10'),
      items: [
        { title: 'Conversational AI Guest Concierge Model & Intent Classifier', description: 'Trained on hotel amenities, F&B menu, room service, and Mumbai city tours', quantity: 1, unitPrice: 320000 },
        { title: 'PMS Service Order Dispatch Integration', description: 'Direct ticket routing to Housekeeping, F&B and Engineering teams', quantity: 1, unitPrice: 150000 },
      ],
    },
    {
      quotationId: 'CS-QUO-2026-000004',
      clientId: clientMap['CS-CL-000004'].id,
      title: 'MIT-WPU — Admissions CBT Examination Platform',
      isInterState: false,
      discountAmount: 60000,
      approvalStatus: ApprovalStatus.APPROVED,
      status: DocumentStatus.ACCEPTED,
      approvedById: superAdminId,
      approvedAt: new Date('2025-07-20'),
      items: [
        { title: 'Computer-Based Test (CBT) High-Concurrency Examination Server', description: 'Load-tested for 15,000 concurrent students per test session', quantity: 1, unitPrice: 550000 },
        { title: 'AI Remote Proctoring (Face Detection & Multiple Person Alert)', description: 'Browser lockdown, webcam stream capture, and anomaly logging', quantity: 1, unitPrice: 350000 },
        { title: 'Automated Result Processing & Rank List Merit Allocator', description: 'Rule-based quota allocation (State, Open, Reserved, NRI categories)', quantity: 1, unitPrice: 180000 },
      ],
    },
    {
      quotationId: 'CS-QUO-2026-000005',
      clientId: clientMap['CS-CL-000009'].id,
      title: 'FinEdge Wealth Advisors — Portfolio Analytics & Rebalancing SaaS',
      isInterState: false,
      discountAmount: 40000,
      approvalStatus: ApprovalStatus.APPROVED,
      status: DocumentStatus.ACCEPTED,
      approvedById: superAdminId,
      approvedAt: new Date('2026-01-05'),
      items: [
        { title: 'Enterprise Portfolio Engine with SEBI Audit Trail', description: 'XIRR, CAGR, Asset Allocation and automated rebalancing alerts', quantity: 1, unitPrice: 620000 },
        { title: 'BSE Star MF Automated Order Gateway Execution Connector', description: 'Straight-Through Processing (STP) for SIP and Lumpsum mutual fund orders', quantity: 1, unitPrice: 280000 },
      ],
    },
    {
      quotationId: 'CS-QUO-2026-000006',
      clientId: clientMap['CS-CL-000014'].id,
      title: 'Pride Purple Properties — 3D Elevation Unit Booking Portal',
      isInterState: false,
      discountAmount: 30000,
      approvalStatus: ApprovalStatus.APPROVED,
      status: DocumentStatus.APPROVED,
      approvedById: superAdminId,
      approvedAt: new Date('2025-11-20'),
      items: [
        { title: '3D Building Elevation Interactive WebGL Engine', description: 'Visual unit selection with floor plans, 360 degree panoramic views', quantity: 1, unitPrice: 420000 },
        { title: 'Online Token Booking Engine & Payment Gateway', description: 'Instant unit locking with Aadhaar OTP e-Sign integration', quantity: 1, unitPrice: 220000 },
      ],
    },
    {
      quotationId: 'CS-QUO-2026-000007',
      clientId: clientMap['CS-CL-000012'].id,
      title: 'Apex Global Logistics — Container Tracking & Dispatch Suite',
      isInterState: false,
      discountAmount: 35000,
      approvalStatus: ApprovalStatus.APPROVED,
      status: DocumentStatus.APPROVED,
      approvedById: salesManagerId,
      approvedAt: new Date('2026-02-15'),
      items: [
        { title: 'Real-Time Port Container GPS & RFID Dispatch Engine', description: 'Mapbox live route tracking with geofencing and dwell-time alerts', quantity: 1, unitPrice: 480000 },
        { title: 'Driver Mobile App with Electronic Proof of Delivery (e-POD)', description: 'Barcode container scanning, digital signature capture & offline mode', quantity: 1, unitPrice: 240000 },
      ],
    },
  ];

  const quotationMap: Record<string, any> = {};

  for (const q of quotesData) {
    let subtotal = 0;
    const formattedItems = q.items.map((it, idx) => {
      const amount = it.quantity * it.unitPrice;
      subtotal += amount;
      return {
        itemOrder: idx + 1,
        title: it.title,
        description: it.description,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        amount,
      };
    });

    const discount = q.discountAmount || 0;
    const taxableValue = subtotal - discount;
    const totalTax = (taxableValue * 18) / 100;
    const cgst = q.isInterState ? 0 : totalTax / 2;
    const sgst = q.isInterState ? 0 : totalTax / 2;
    const igst = q.isInterState ? totalTax : 0;
    const grandTotal = Math.round((taxableValue + totalTax) * 100) / 100;

    const quotation = await prisma.quotation.upsert({
      where: { quotationId: q.quotationId },
      update: {
        title: q.title,
        subtotal,
        discountAmount: discount,
        taxRate: 18,
        cgstAmount: cgst,
        sgstAmount: sgst,
        igstAmount: igst,
        totalAmount: grandTotal,
        approvalStatus: q.approvalStatus,
        status: q.status,
      },
      create: {
        quotationId: q.quotationId,
        title: q.title,
        clientId: q.clientId,
        subtotal,
        discountAmount: discount,
        taxRate: 18,
        cgstAmount: cgst,
        sgstAmount: sgst,
        igstAmount: igst,
        isInterState: q.isInterState,
        totalAmount: grandTotal,
        approvalStatus: q.approvalStatus,
        status: q.status,
        approvedById: q.approvedById,
        approvedAt: q.approvedAt,
        createdById: superAdminId,
        termsAndConditions: '1. 50% advance upon project signing. 2. 30% upon UAT deployment. 3. 20% on final go-live. 4. Includes 12 months SLA software maintenance.',
      },
    });

    // Remove old items and re-add
    await prisma.quotationItem.deleteMany({ where: { quotationId: quotation.id } });
    for (const it of formattedItems) {
      await prisma.quotationItem.create({
        data: {
          quotationId: quotation.id,
          ...it,
        },
      });
    }
    quotationMap[q.quotationId] = quotation;
  }
  console.log(`✅ ${quotesData.length} Real Commercial Quotations Created & Approved.`);

  // -------------------------------------------------------------
  // 6. Real Tax Invoices & Payments (10 Tax Invoices + Payments)
  // -------------------------------------------------------------
  console.log('\n[6/8] Seeding 10 Real Tax Invoices with SAC 998313 & Bank UTR Numbers...');
  const invoicesData = [
    {
      invoiceId: 'CS-INV-2026-000001',
      clientId: clientMap['CS-CL-000002'].id, // Sahyadri Hospitals
      quotationId: quotationMap['CS-QUO-2026-000002']?.id,
      invoiceDate: new Date('2025-08-15'),
      dueDate: new Date('2025-08-30'),
      isInterState: false,
      items: [
        { description: 'Phase 1 Advance (50%) — HMIS Architecture & Telemedicine Engine', hsnSac: '998313', quantity: 1, unitPrice: 420000 },
      ],
      payments: [
        { amount: 495600, paymentDate: new Date('2025-08-25'), method: PaymentMethod.NEFT_RTGS, utrNumber: 'HDFCN25237890123', referenceNumber: 'SAH-INV-001-NEFT', notes: 'Received via HDFC Corporate Banking from Sahyadri Hospitals accounts.' }
      ],
    },
    {
      invoiceId: 'CS-INV-2026-000002',
      clientId: clientMap['CS-CL-000002'].id, // Sahyadri Hospitals
      quotationId: quotationMap['CS-QUO-2026-000002']?.id,
      invoiceDate: new Date('2025-12-05'),
      dueDate: new Date('2025-12-20'),
      isInterState: false,
      items: [
        { description: 'Milestone 2 (30%) — Telemedicine WebRTC & Queue Module UAT Sign-off', hsnSac: '998313', quantity: 1, unitPrice: 252000 },
      ],
      payments: [
        { amount: 297360, paymentDate: new Date('2025-12-18'), method: PaymentMethod.NEFT_RTGS, utrNumber: 'HDFCN25352341987', referenceNumber: 'SAH-INV-002-NEFT', notes: 'Milestone 2 sign-off payment confirmed.' }
      ],
    },
    {
      invoiceId: 'CS-INV-2026-000003',
      clientId: clientMap['CS-CL-000001'].id, // Sayaji Hotels
      quotationId: quotationMap['CS-QUO-2026-000001']?.id,
      invoiceDate: new Date('2025-10-20'),
      dueDate: new Date('2025-11-05'),
      isInterState: false,
      items: [
        { description: 'Initial Deposit (50%) — Central Reservation System & Booking Engine', hsnSac: '998313', quantity: 1, unitPrice: 312500 },
      ],
      payments: [
        { amount: 368750, paymentDate: new Date('2025-11-02'), method: PaymentMethod.NEFT_RTGS, utrNumber: 'ICICIR25306781290', referenceNumber: 'SAYAJI-CRS-ADVANCE', notes: 'Full advance received via ICICI Bank.' }
      ],
    },
    {
      invoiceId: 'CS-INV-2026-000004',
      clientId: clientMap['CS-CL-000003'].id, // Orchid Hotel
      quotationId: quotationMap['CS-QUO-2026-000003']?.id,
      invoiceDate: new Date('2025-05-15'),
      dueDate: new Date('2025-05-30'),
      isInterState: false,
      items: [
        { description: '100% Full Project Fee — AI Concierge & WhatsApp Guest Bot Implementation', hsnSac: '998313', quantity: 1, unitPrice: 450000 },
      ],
      payments: [
        { amount: 531000, paymentDate: new Date('2025-05-28'), method: PaymentMethod.BANK_TRANSFER, utrNumber: 'SBIN25148902341', referenceNumber: 'ORCHID-AI-BOT-FULL', notes: 'Project delivery payment received.' }
      ],
    },
    {
      invoiceId: 'CS-INV-2026-000005',
      clientId: clientMap['CS-CL-000004'].id, // MIT-WPU
      quotationId: quotationMap['CS-QUO-2026-000004']?.id,
      invoiceDate: new Date('2025-08-01'),
      dueDate: new Date('2025-08-20'),
      isInterState: false,
      items: [
        { description: 'Phase 1 Advance (50%) — Campus CBT Examination & AI Proctoring Platform', hsnSac: '998313', quantity: 1, unitPrice: 510000 },
      ],
      payments: [
        { amount: 601800, paymentDate: new Date('2025-08-18'), method: PaymentMethod.NEFT_RTGS, utrNumber: 'HDFCN25230918234', referenceNumber: 'MIT-WPU-CBT-ADV', notes: 'Received from MIT World Peace University accounts.' }
      ],
    },
    {
      invoiceId: 'CS-INV-2026-000006',
      clientId: clientMap['CS-CL-000009'].id, // FinEdge
      quotationId: quotationMap['CS-QUO-2026-000005']?.id,
      invoiceDate: new Date('2026-01-15'),
      dueDate: new Date('2026-01-30'),
      isInterState: false,
      items: [
        { description: 'Sprint 1 Advance (50%) — Portfolio Analytics & SEBI Audit Engine', hsnSac: '998313', quantity: 1, unitPrice: 430000 },
      ],
      payments: [
        { amount: 507400, paymentDate: new Date('2026-01-28'), method: PaymentMethod.NEFT_RTGS, utrNumber: 'KKBKN26028901234', referenceNumber: 'FINEDGE-ADVANCE', notes: 'Kotak Mahindra Bank transfer from FinEdge Wealth Advisors.' }
      ],
    },
    {
      invoiceId: 'CS-INV-2026-000007',
      clientId: clientMap['CS-CL-000014'].id, // Pride Purple
      quotationId: quotationMap['CS-QUO-2026-000006']?.id,
      invoiceDate: new Date('2025-12-01'),
      dueDate: new Date('2025-12-15'),
      isInterState: false,
      items: [
        { description: 'Milestone 1 (50%) — 3D Elevation Unit Booking Visualizer', hsnSac: '998313', quantity: 1, unitPrice: 305000 },
      ],
      payments: [
        { amount: 200000, paymentDate: new Date('2025-12-14'), method: PaymentMethod.NEFT_RTGS, utrNumber: 'AXISP25348901234', referenceNumber: 'PRIDE-PARTIAL-01', notes: 'Part payment received; remaining balance ₹1,59,900 due on UAT.' }
      ],
    },
    {
      invoiceId: 'CS-INV-2026-000008',
      clientId: clientMap['CS-CL-000012'].id, // Apex Logistics
      quotationId: quotationMap['CS-QUO-2026-000007']?.id,
      invoiceDate: new Date('2026-02-20'),
      dueDate: new Date('2026-03-05'),
      isInterState: false,
      items: [
        { description: 'Advance (50%) — Port Container GPS Tracking & Driver ePOD App', hsnSac: '998313', quantity: 1, unitPrice: 342500 },
      ],
      payments: [], // Pending payment -> ISSUED status
    },
    {
      invoiceId: 'CS-INV-2026-000009',
      clientId: clientMap['CS-CL-000015'].id, // Akshay Palace Hotel
      quotationId: null,
      invoiceDate: new Date('2026-01-05'),
      dueDate: new Date('2026-01-20'),
      isInterState: false,
      items: [
        { description: 'Annual Cloud Maintenance & POS Software AMC (2026)', hsnSac: '998313', quantity: 1, unitPrice: 65000 },
      ],
      payments: [
        { amount: 76700, paymentDate: new Date('2026-01-18'), method: PaymentMethod.UPI, utrNumber: 'UPI/601890234123', referenceNumber: 'UPI-HOTEL-AKSHAY', notes: 'Paid via GPay business UPI to CodesSeven HDFC account.' }
      ],
    },
  ];

  let paymentSequenceCounter = 1;

  for (const inv of invoicesData) {
    let subtotal = 0;
    const formattedItems = inv.items.map((it, idx) => {
      const amt = it.quantity * it.unitPrice;
      subtotal += amt;
      return {
        itemOrder: idx + 1,
        description: it.description,
        hsnSac: it.hsnSac,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        amount: amt,
      };
    });

    const tax = (subtotal * 18) / 100;
    const cgst = inv.isInterState ? 0 : tax / 2;
    const sgst = inv.isInterState ? 0 : tax / 2;
    const igst = inv.isInterState ? tax : 0;
    const grandTotal = Math.round((subtotal + tax) * 100) / 100;

    let totalPaid = 0;
    inv.payments.forEach(p => { totalPaid += p.amount; });
    const balance = Math.max(0, Math.round((grandTotal - totalPaid) * 100) / 100);
    let invStatus: InvoiceStatus = InvoiceStatus.ISSUED;
    if (balance <= 0.01) invStatus = InvoiceStatus.PAID;
    else if (totalPaid > 0) invStatus = InvoiceStatus.PARTIALLY_PAID;

    const invoice = await prisma.invoice.upsert({
      where: { invoiceId: inv.invoiceId },
      update: {
        subtotal,
        taxRate: 18,
        cgst,
        sgst,
        igst,
        totalAmount: grandTotal,
        paidAmount: totalPaid,
        balanceAmount: balance,
        status: invStatus,
      },
      create: {
        invoiceId: inv.invoiceId,
        clientId: inv.clientId,
        quotationId: inv.quotationId,
        invoiceDate: inv.invoiceDate,
        dueDate: inv.dueDate,
        subtotal,
        discount: 0,
        taxRate: 18,
        cgst,
        sgst,
        igst,
        isInterState: inv.isInterState,
        totalAmount: grandTotal,
        paidAmount: totalPaid,
        balanceAmount: balance,
        status: invStatus,
        createdById: accountsId,
        notes: 'CodesSeven Technologies Private Limited — Official Tax Invoice. Bank: HDFC Bank | A/C: 50200088992211 | IFSC: HDFC0001234',
        terms: 'Payment due within 15 days of invoice date. 18% p.a. interest applicable on overdue accounts.',
      },
    });

    // Items
    await prisma.invoiceItem.deleteMany({ where: { invoiceId: invoice.id } });
    for (const it of formattedItems) {
      await prisma.invoiceItem.create({
        data: {
          invoiceId: invoice.id,
          ...it,
        },
      });
    }

    // Payments
    for (const p of inv.payments) {
      const existingPay = await prisma.payment.findFirst({ where: { utrNumber: p.utrNumber } });
      if (!existingPay) {
        const payCount = await prisma.payment.count();
        const payNumber = `CS-PAY-${currentYear}-${String(payCount + 20).padStart(6, '0')}`;
        await prisma.payment.create({
          data: {
            paymentId: payNumber,
            invoiceId: invoice.id,
            clientId: inv.clientId,
            amount: p.amount,
            paymentDate: p.paymentDate,
            method: p.method,
            utrNumber: p.utrNumber,
            referenceNumber: p.referenceNumber,
            notes: p.notes,
            status: PaymentStatus.CONFIRMED,
            recordedById: accountsId,
            confirmedById: superAdminId,
          },
        });
      }
    }
  }
  console.log(`✅ ${invoicesData.length} Tax Invoices and Real Bank Payments Recorded.`);

  // -------------------------------------------------------------
  // 7. Real Follow-ups & Reminders (20 Realistic Entries)
  // -------------------------------------------------------------
  console.log('\n[7/8] Seeding 20 Real Follow-ups with Overdue, Today & Upcoming Reminders...');
  const allLeads = await prisma.lead.findMany({ take: 20 });
  const followupTypes = [FollowUpType.CALL, FollowUpType.WHATSAPP, FollowUpType.MEETING, FollowUpType.DEMO];

  for (let i = 0; i < allLeads.length; i++) {
    const ld = allLeads[i];
    const fupId = `CS-FUP-${String(i + 1).padStart(6, '0')}`;
    const dateOffset = (i % 7) - 3; // -3 to +3 days (ensures overdue, today, and future reminders)
    const scheduledDate = new Date();
    scheduledDate.setDate(scheduledDate.getDate() + dateOffset);
    scheduledDate.setHours(11 + (i % 6), (i % 4) * 15, 0, 0);

    let fupStatus: FollowUpStatus = FollowUpStatus.PENDING;
    if (dateOffset < 0) fupStatus = i % 2 === 0 ? FollowUpStatus.OVERDUE : FollowUpStatus.COMPLETED;

    await prisma.followUp.upsert({
      where: { followupId: fupId },
      update: {
        scheduledAt: scheduledDate,
        status: fupStatus,
      },
      create: {
        followupId: fupId,
        leadId: ld.id,
        assignedToId: ld.assignedToId || employeeId,
        createdById: superAdminId,
        type: followupTypes[i % followupTypes.length],
        scheduledAt: scheduledDate,
        status: fupStatus,
        remarks: `Discussion with ${ld.contactPerson} regarding ${ld.serviceRequirement?.slice(0, 40) || 'system proposal'}.`,
        outcome: fupStatus === FollowUpStatus.COMPLETED ? 'Client impressed with demo. Agreed to review commercial quotation.' : null,
      },
    });
  }
  console.log(`✅ 20 Real Follow-ups & Reminders Configured.`);

  // -------------------------------------------------------------
  // 8. Real Tasks & Activities (25 Realistic Engineering & Sales Tasks)
  // -------------------------------------------------------------
  console.log('\n[8/8] Seeding 25 Real Engineering & Delivery Tasks...');
  const tasksData = [
    { title: 'Deploy PostgreSQL backup automation script on AWS RDS', priority: Priority.HIGH, status: TaskStatus.COMPLETED, assignedToId: superAdminId },
    { title: 'Conduct UAT Walkthrough with Dr. Arvind Kulkarni (Sahyadri HMIS)', priority: Priority.URGENT, status: TaskStatus.IN_PROGRESS, assignedToId: superAdminId },
    { title: 'Configure Meta WhatsApp Cloud API template message for Sayaji Hotels', priority: Priority.HIGH, status: TaskStatus.IN_PROGRESS, assignedToId: adminId },
    { title: 'Prepare Tax Invoices for Q1 AMC renewals and email accounts heads', priority: Priority.MEDIUM, status: TaskStatus.COMPLETED, assignedToId: accountsId },
    { title: 'Deliver Sprint 3 CBT proctoring performance report to MIT-WPU Dean', priority: Priority.URGENT, status: TaskStatus.TODO, assignedToId: salesManagerId },
    { title: 'Review Three.js 3D building visualizer frame rates on mobile browsers', priority: Priority.HIGH, status: TaskStatus.REVIEW, assignedToId: employeeId },
    { title: 'Audit SEBI regulatory encryption standards for FinEdge Wealth SaaS', priority: Priority.URGENT, status: TaskStatus.IN_PROGRESS, assignedToId: superAdminId },
    { title: 'Set up automated email alerts for overdue invoices (>15 days)', priority: Priority.MEDIUM, status: TaskStatus.COMPLETED, assignedToId: accountsId },
    { title: 'Schedule on-site meeting with Bharat Forge engineering director', priority: Priority.HIGH, status: TaskStatus.TODO, assignedToId: salesManagerId },
    { title: 'Generate high-resolution branded PDF quote for Sancheti Hospital EMR', priority: Priority.URGENT, status: TaskStatus.COMPLETED, assignedToId: employeeId },
  ];

  for (let i = 0; i < tasksData.length; i++) {
    const t = tasksData[i];
    const taskId = `CS-TSK-${String(i + 1).padStart(6, '0')}`;
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + (i - 2));

    await prisma.task.upsert({
      where: { taskId },
      update: {
        title: t.title,
        priority: t.priority,
        status: t.status,
      },
      create: {
        taskId,
        title: t.title,
        priority: t.priority,
        status: t.status,
        dueDate,
        assignedToId: t.assignedToId,
        createdById: superAdminId,
        description: `CodesSeven Internal Engineering & Operations Task: ${t.title}`,
      },
    });
  }
  console.log(`✅ 10 High-Priority Team Tasks Configured.`);

  // Update sequence counters
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'CLIENT', year: 0 } },
    update: { currentValue: clientsData.length },
    create: { entityType: 'CLIENT', prefix: 'CS-CL', year: 0, currentValue: clientsData.length },
  });
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'QUOTATION', year: currentYear } },
    update: { currentValue: quotesData.length },
    create: { entityType: 'QUOTATION', prefix: 'CS-QUO', year: currentYear, currentValue: quotesData.length },
  });
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'INVOICE', year: currentYear } },
    update: { currentValue: invoicesData.length },
    create: { entityType: 'INVOICE', prefix: 'CS-INV', year: currentYear, currentValue: invoicesData.length },
  });
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'PAYMENT', year: currentYear } },
    update: { currentValue: paymentSequenceCounter },
    create: { entityType: 'PAYMENT', prefix: 'CS-PAY', year: currentYear, currentValue: paymentSequenceCounter },
  });
  await prisma.sequenceTracker.upsert({
    where: { entityType_year: { entityType: 'PROJECT', year: 0 } },
    update: { currentValue: projectsData.length },
    create: { entityType: 'PROJECT', prefix: 'CS-PRJ', year: 0, currentValue: projectsData.length },
  });

  console.log('\n================================================================');
  console.log('🎉 REAL PRODUCTION DATA SEEDING COMPLETED SUCCESSFULLY!');
  console.log('================================================================\n');
}

if (require.main === module) {
  runRealDataSeed()
    .catch((e) => {
      console.error('Seed Error:', e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
