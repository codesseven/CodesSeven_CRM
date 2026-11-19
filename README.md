# CodesSeven Technologies — Production-Ready Business CRM

<p align="center">
  <img src="brand-assets/codesseven-logo.jpg" alt="CodesSeven Technologies Logo" width="320"/>
</p>

<p align="center">
  <strong>"We Engineer Scalable Software, Cloud & AI Systems."</strong><br/>
  Official Website: <a href="https://codesseven.com">codesseven.com</a> | Application Domain: <a href="https://crm.codesseven.com">crm.codesseven.com</a>
</p>

---

## 🌟 Executive Overview
This is the complete, production-grade Enterprise Business CRM engineered for **CodesSeven Technologies**. Designed from the ground up to replace disconnected spreadsheets with an automated, auditable, and scalable operating system.

### Key Capabilities Built & Tested:
- **Zero-Collision Atomic ID Generation**: Database transactional sequences allocating `CS-EMP-000001`, `CS-LD-YYYY-000001`, `CS-CL-000001`, `CS-PRO-YYYY-000001`, `CS-QUO-YYYY-000001`, `CS-INV-YYYY-000001`, `CS-PRJ-000001`, `CS-PAY-YYYY-000001`.
- **6-Role Strict RBAC Scoping**: Super Admin, Admin, Sales Manager, Employee, Accounts, and Client with server-enforced API authorization.
- **GST Calculation Engine**: Automated 9% CGST + 9% SGST (Intrastate) and 18% IGST (Interstate) calculation with IT SAC code `998313`.
- **Server-Side PDF Generation**: High-fidelity PDFKit engine rendering official Proposals, Quotations, and Tax Invoices with original CodesSeven branding, corporate letterhead, bank details, and terms.
- **Communication Automation**: Official Meta WhatsApp Business Cloud API v21.0 integration and transactional email via Resend & SMTP.
- **Excel Migration Engine**: Full upload, schema validation, duplicate detection, and import utility for legacy `CodesSeven_Admin_Master_FIXED.xlsx` workbooks.
- **Client Portal**: Dedicated secure sub-system allowing clients to view approved project milestones, download tax invoices, and log support tickets with zero access to internal company records.

---

## 🏗️ Technology Stack

| Tier | Technologies |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Tailwind CSS, Lucide React, Recharts, Vite |
| **Backend** | Node.js, Express, TypeScript, Prisma ORM, PDFKit, Nodemailer |
| **Database** | PostgreSQL (v14+; local development on PostgreSQL 18) |
| **Security** | JWT access tokens + database-backed refresh token rotation, bcrypt password hashing, Helmet, Rate Limiter |
| **Documents** | PDFKit dynamic document generator, XLSX workbook parser |
| **Integrations** | Meta WhatsApp Cloud API v21.0, Resend API / SMTP |

---

## 🚀 Quick Start Guide (Local Development)

### 1. Database Setup (PostgreSQL)
Ensure PostgreSQL is running locally on port `5432`:
```sql
CREATE DATABASE codesseven_crm;
```

### 2. Backend Initialization
```bash
cd backend
npm install
npx prisma generate
npx prisma db push
npm run prisma:seed    # Seeds 43 industries, catalog, templates & starter users
npm run build
npm start              # Runs on http://localhost:5050
```

### 3. Frontend Initialization
```bash
cd frontend
npm install
npm run build
npm run preview        # Runs on http://localhost:5173
```

---

## 👥 Seeded User Accounts (Development & Testing)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Super Admin** | `admin@codesseven.com` | `Password@123` |
| **Operations Admin** | `operations@codesseven.com` | `Password@123` |
| **Sales Manager** | `sales@codesseven.com` | `Password@123` |
| **Sales Employee** | `employee@codesseven.com` | `Password@123` |
| **Accounts / Finance** | `accounts@codesseven.com` | `Password@123` |
| **Client Portal User** | `client@hotelakshaypalace.com` | `Password@123` |

---

## 🧪 Automated Test Verification

Run the comprehensive Jest test suite:
```bash
cd backend
npm test
```
*Output: 3 passed test suites, 7/7 tests passed (ID Generator Concurrency, Lead Lifecycle, GST Calculations).*

Run the complete 8-step End-to-End production verification script:
```bash
cd backend
npx ts-node scripts/e2e-verify.ts
```
*Output:*
```
[1/8] Verifying Health Check... ✅ Healthy
[2/8] Authenticating as Super Admin... ✅ OK
[3/8] Lead Lifecycle & Atomic ID Generation... ✅ CS-LD-2026-000015
[4/8] Lead Conversion to Client... ✅ CS-CL-000004
[5/8] Quotation Engine & GST Totals... ✅ CS-QUO-2026-000007 (18% IGST)
[6/8] Tax Invoice & Payment Workflow... ✅ CS-INV-2026-000005 -> CS-PAY-2026-000004 (PAID)
[7/8] Client Portal Isolation Security... ✅ 403 Forbidden on staff endpoints
[8/8] Relational Snapshot & Excel Export... ✅ 23.6 KB Excel generated
🎉 ALL 8 E2E PRODUCTION VERIFICATION TESTS PASSED!
```

---

## 📚 Detailed Documentation
- [Architecture & Data Model](docs/DEPLOYMENT_GUIDE.md#1-system-architecture-overview)
- [Deployment & Production Hosting Guide](docs/DEPLOYMENT_GUIDE.md)
- [Administrator Operations Guide](docs/ADMIN_USER_GUIDE.md)
- [Employee & Sales User Guide](docs/EMPLOYEE_USER_GUIDE.md)

---

## 🔒 Security & Compliance
- **ID Immutability**: Record IDs are generated exclusively on the backend via atomic sequence counters; spreadsheet row numbers are never used.
- **Client Data Isolation**: Client Portal accounts are prevented by middleware from querying leads, employees, private notes, or unapproved documents.
- **Document Integrity**: Proposals and Quotations must be approved by an authorized manager before they can be transmitted to clients.
- **Audit Trail**: Every critical transaction is logged in the `AuditLog` table with user identity, client IP, action type, and JSON payload diff.
