# CodesSeven Technologies CRM — Administrator Operations Guide

Welcome to the **CodesSeven Technologies Business CRM** management manual. This guide explains how Administrators, Super Administrators, and Accounts personnel operate the CRM.

---

## 1. Authentication & System Roles

The CRM supports 6 distinct roles:
1. **Super Admin**: Complete master access to system settings, database backups, audit logs, employee creation, and financial approvals.
2. **Admin**: Operational management of employees, leads, clients, proposals, quotations, and projects.
3. **Sales Manager**: Pipeline governance, assigning leads, reviewing employee quotations and proposals.
4. **Employee**: Daily sales and delivery workflows (managing assigned leads, follow-ups, and tasks).
5. **Accounts**: Invoicing, payment receipts, UTR reconciliation, and financial reports.
6. **Client**: Restricted client portal access to approved quotations, invoices, milestones, and support.

### Signing In
- Access: `https://crm.codesseven.com/login` (or `http://localhost:5173/login` in development).
- Default administrative credentials:
  - Super Admin: `admin@codesseven.com`
  - Password: `Password@123`

---

## 2. Lead Management & Conversion Workflow

### Adding a New Lead
1. Navigate to **Leads** in the sidebar.
2. Click **+ Add Lead**.
3. Select an Industry from the 43 pre-loaded sectors (e.g., *Hotel, Resort, Restaurant, IT & Software, Healthcare*).
4. Enter Company Name, Contact Person, Phone, Email, and City.
5. Provide Service Requirement and Estimated Budget.
6. System generates an atomic ID: `CS-LD-2026-000001`.

### Converting a Lead to a Client
When a deal is finalized:
1. Open the Lead card or click the **Convert to Client** icon.
2. Enter GSTIN (optional) and Billing Address.
3. Toggle **Provision Client Portal Access** to instantly create portal credentials for the client representative.
4. Click **Confirm Conversion**.
5. The Lead is automatically tagged as `WON`, and a new Client record is created with an automatic identifier: `CS-CL-000001`.

---

## 3. Proposal & Quotation Engine

### Generating Proposals
1. Navigate to **Proposals** > **+ Create Proposal**.
2. Select target Client or Lead.
3. Select from 16+ pre-engineered templates:
   - *Enterprise SaaS & Cloud Migration*
   - *AI Concierge & Chatbot Engine*
   - *Hotel & Resort Management ERP*
   - *Restaurant POS & Multi-Branch Ordering*
   - *Healthcare / Hospital Management Information System (HMIS)*
   - *E-Commerce & Mobile Application Architecture*
4. Click **Generate Proposal** to customize Scope of Work, Deliverables, and Timeline.
5. Submit for Review: Proposals transition to `UNDER_REVIEW`.
6. Admins can click **Approve** or **Request Changes**.
7. Once approved, click **Download PDF** to generate the branded PDF with CodesSeven logo and letterhead.

### Creating GST-Compliant Quotations
1. Navigate to **Quotations** > **+ Create Quotation**.
2. Select Client.
3. Add itemized service lines with SAC code (default `998313` for IT & Software).
4. Select Interstate or Intrastate:
   - **Intra-State**: 9% CGST + 9% SGST.
   - **Inter-State**: 18% IGST.
5. The system dynamically computes Subtotal, Discount, Tax, and Grand Total.
6. Once reviewed and approved, download or click **Send via WhatsApp** / **Send via Email**.

---

## 4. Invoicing, Payments & Financial Reconciliation

### Generating Tax Invoices
1. Navigate to **Invoices** > **+ Create Invoice**.
2. Choose Client and linked Quotation.
3. Review line items and tax breakdown.
4. System allocates `CS-INV-2026-000001`.
5. Click **Generate PDF** to produce the official Tax Invoice PDF with banking details:
   - Account Name: *CodesSeven Technologies Private Limited*
   - Bank: *HDFC Bank*
   - Account Number: *50200088992211*
   - IFSC Code: *HDFC0001234*
   - UPI: *codesseven@hdfcbank*

### Recording Client Payments
1. Locate the invoice under **Invoices**.
2. Click **Record Payment**.
3. Select Payment Method (*NEFT / RTGS / IMPS, UPI, Cheque, Credit Card*).
4. Enter Payment Amount, Reference Number, and Bank UTR Number.
5. System records payment `CS-PAY-2026-000001` and recalculates balance:
   - If balance == 0: Invoice status updates to `PAID`.
   - If balance > 0: Invoice status updates to `PARTIALLY_PAID`.

---

## 5. Excel Data Migration

To import your existing client and lead records from `CodesSeven_Admin_Master_FIXED.xlsx`:
1. Navigate to **Excel Migration** (`/migration`).
2. Drag and drop the Excel file.
3. Click **Analyze Workbook**: The system parses the sheet, displays preview statistics, detects duplicate company names and phone numbers, and maps all 43 industry dropdowns.
4. Click **Execute Safe Import**: All valid records are inserted with newly generated `CS-LD-2026-XXXXXX` IDs without modifying spreadsheet originals.

---

## 6. System Settings & Disaster Recovery
- **Audit Logs** (`/audit-logs`): Review every record creation, status transition, PDF generation, and login attempt with user ID, IP address, and timestamp.
- **Relational Backups** (`/settings`): Click **Create Relational Snapshot** to immediately serialize the database state into an immutable timestamped JSON backup stored in `backend/storage/backups/`.
