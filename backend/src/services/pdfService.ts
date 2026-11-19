import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';

export interface CompanyBrandInfo {
  name: string;
  tagline: string;
  website: string;
  email: string;
  phone: string;
  address: string;
  gstin: string;
  pan: string;
  bankName: string;
  bankAccount: string;
  bankIfsc: string;
  bankBranch: string;
  upiId: string;
}

export const DEFAULT_BRAND: CompanyBrandInfo = {
  name: 'CodesSeven Technologies',
  tagline: 'We Engineer Scalable Software, Cloud & AI Systems.',
  website: 'https://codesseven.com',
  email: 'info@codesseven.com',
  phone: '+91 98765 43210',
  address: 'CodesSeven Tech Hub, Pune, Maharashtra 411001',
  gstin: '27AAAAA0000A1Z5',
  pan: 'AAAAA0000A',
  bankName: 'HDFC Bank',
  bankAccount: '50200012345678',
  bankIfsc: 'HDFC0001234',
  bankBranch: 'Pune Central Branch',
  upiId: 'codesseven@upi',
};

const STORAGE_DIR = path.resolve(__dirname, '../../storage');
if (!fs.existsSync(STORAGE_DIR)) {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
}

function getLogoPath(): string | null {
  const potentialPaths = [
    path.resolve(__dirname, '../../../brand-assets/codesseven-logo.jpg'),
    path.resolve(__dirname, '../../brand-assets/codesseven-logo.jpg'),
    path.resolve(process.cwd(), 'brand-assets/codesseven-logo.jpg'),
    path.resolve(process.cwd(), '../brand-assets/codesseven-logo.jpg'),
  ];
  for (const p of potentialPaths) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export class PDFService {
  /**
   * Generate Proposal PDF
   */
  static async generateProposalPDF(proposal: any, brand: CompanyBrandInfo = DEFAULT_BRAND): Promise<string> {
    const filename = `Proposal-${proposal.proposalId}.pdf`;
    const outputPath = path.join(STORAGE_DIR, filename);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      // Header Banner Background
      doc.rect(0, 0, 595.28, 80).fill('#0f172a'); // Navy

      // Logo or Brand Name
      const logoPath = getLogoPath();
      if (logoPath) {
        try {
          doc.image(logoPath, 40, 15, { width: 140 });
        } catch (e) {
          doc.fillColor('#ffffff').fontSize(20).font('Helvetica-Bold').text(brand.name, 40, 25);
        }
      } else {
        doc.fillColor('#ffffff').fontSize(20).font('Helvetica-Bold').text(brand.name, 40, 25);
      }

      doc.fillColor('#00d2ff').fontSize(9).font('Helvetica').text(brand.tagline, 40, 55);

      // Right header details
      doc.fillColor('#ffffff').fontSize(8).font('Helvetica')
        .text(`Email: ${brand.email}`, 380, 20, { align: 'right' })
        .text(`Web: ${brand.website}`, 380, 32, { align: 'right' })
        .text(`GSTIN: ${brand.gstin}`, 380, 44, { align: 'right' })
        .text(`Date: ${new Date(proposal.createdAt).toLocaleDateString('en-IN')}`, 380, 56, { align: 'right' });

      // Title Section
      doc.moveDown(3);
      doc.fillColor('#0f172a').fontSize(20).font('Helvetica-Bold').text('PROJECT PROPOSAL', 40, 105);
      doc.fillColor('#1575f7').fontSize(11).font('Helvetica-Bold').text(`Proposal Reference: ${proposal.proposalId} (v${proposal.version || 1})`);
      doc.moveDown(0.5);

      // Client & Project Box
      const clientName = proposal.client?.companyName || proposal.lead?.companyName || 'Valued Client';
      const contactPerson = proposal.client?.contactPerson || proposal.lead?.contactPerson || 'Authorized Representative';
      const email = proposal.client?.email || proposal.lead?.email || 'N/A';
      const phone = proposal.client?.phone || proposal.lead?.phone || 'N/A';

      doc.rect(40, doc.y, 515, 60).fillAndStroke('#f8fafc', '#e2e8f0');
      const boxTop = doc.y + 10;
      doc.fillColor('#0f172a').fontSize(10).font('Helvetica-Bold').text('PREPARED FOR:', 50, boxTop);
      doc.font('Helvetica').fontSize(9)
        .text(`${clientName} (Attn: ${contactPerson})`, 50, boxTop + 15)
        .text(`Email: ${email} | Phone: ${phone}`, 50, boxTop + 30);

      doc.fontSize(10).font('Helvetica-Bold').text('PROJECT TITLE:', 340, boxTop);
      doc.font('Helvetica').fontSize(9)
        .text(proposal.title || 'Custom Technology Solution', 340, boxTop + 15)
        .text(`Valid Until: ${proposal.validUntil ? new Date(proposal.validUntil).toLocaleDateString('en-IN') : '30 Days from issue'}`, 340, boxTop + 30);

      doc.y = boxTop + 55;
      doc.moveDown(1);

      // Scope of Work
      if (proposal.scopeOfWork) {
        doc.fillColor('#0f172a').fontSize(12).font('Helvetica-Bold').text('1. Scope of Work');
        doc.fillColor('#334155').fontSize(9).font('Helvetica').text(proposal.scopeOfWork, { align: 'justify', lineGap: 3 });
        doc.moveDown(1);
      }

      // Features & Specifications
      if (proposal.features) {
        doc.fillColor('#0f172a').fontSize(12).font('Helvetica-Bold').text('2. Key Features & Specifications');
        doc.fillColor('#334155').fontSize(9).font('Helvetica').text(proposal.features, { lineGap: 3 });
        doc.moveDown(1);
      }

      // Deliverables & Timeline
      if (proposal.deliverables || proposal.timeline) {
        doc.fillColor('#0f172a').fontSize(12).font('Helvetica-Bold').text('3. Deliverables & Execution Timeline');
        if (proposal.timeline) {
          doc.fillColor('#1575f7').fontSize(9).font('Helvetica-Bold').text(`Estimated Timeline: ${proposal.timeline}`);
        }
        if (proposal.deliverables) {
          doc.fillColor('#334155').fontSize(9).font('Helvetica').text(proposal.deliverables, { lineGap: 3 });
        }
        doc.moveDown(1);
      }

      // Commercial Investment
      doc.fillColor('#0f172a').fontSize(12).font('Helvetica-Bold').text('4. Commercial Investment');
      doc.rect(40, doc.y + 4, 515, 30).fill('#eef8ff');
      doc.fillColor('#144291').fontSize(12).font('Helvetica-Bold')
        .text(`Total Proposed Investment: INR ${Number(proposal.totalAmount || 0).toLocaleString('en-IN')} + Applicable GST (18%)`, 50, doc.y + 12);
      doc.y += 35;
      doc.moveDown(1);

      // Terms & Conditions
      if (proposal.termsAndConditions) {
        doc.fillColor('#0f172a').fontSize(12).font('Helvetica-Bold').text('5. Terms & Commercial Conditions');
        doc.fillColor('#475569').fontSize(8.5).font('Helvetica').text(proposal.termsAndConditions, { lineGap: 2 });
        doc.moveDown(1.5);
      }

      // Signatures
      const sigY = Math.min(doc.y + 10, 720);
      doc.fillColor('#0f172a').fontSize(9).font('Helvetica-Bold').text('Authorized Signatory', 40, sigY);
      doc.text(brand.name, 40, sigY + 12);
      doc.font('Helvetica').fontSize(8).text('Engineering & Solutions Group', 40, sigY + 24);

      doc.font('Helvetica-Bold').text('Client Acceptance Signature', 380, sigY);
      doc.font('Helvetica').fontSize(8).text('Name & Stamp: ______________________', 380, sigY + 12);
      doc.text('Date: _______________________________', 380, sigY + 24);

      doc.end();
      stream.on('finish', () => resolve(filename));
      stream.on('error', reject);
    });
  }

  /**
   * Generate Quotation PDF
   */
  static async generateQuotationPDF(quotation: any, brand: CompanyBrandInfo = DEFAULT_BRAND): Promise<string> {
    const filename = `Quotation-${quotation.quotationId}.pdf`;
    const outputPath = path.join(STORAGE_DIR, filename);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      // Header Banner Background
      doc.rect(0, 0, 595.28, 80).fill('#0f172a'); // Navy

      // Logo
      const logoPath = getLogoPath();
      if (logoPath) {
        try {
          doc.image(logoPath, 40, 15, { width: 140 });
        } catch (e) {
          doc.fillColor('#ffffff').fontSize(20).font('Helvetica-Bold').text(brand.name, 40, 25);
        }
      } else {
        doc.fillColor('#ffffff').fontSize(20).font('Helvetica-Bold').text(brand.name, 40, 25);
      }

      doc.fillColor('#00d2ff').fontSize(9).font('Helvetica').text(brand.tagline, 40, 55);

      // Right header details
      doc.fillColor('#ffffff').fontSize(8).font('Helvetica')
        .text(`Email: ${brand.email}`, 380, 20, { align: 'right' })
        .text(`Web: ${brand.website}`, 380, 32, { align: 'right' })
        .text(`GSTIN: ${brand.gstin}`, 380, 44, { align: 'right' })
        .text(`Date: ${new Date(quotation.createdAt).toLocaleDateString('en-IN')}`, 380, 56, { align: 'right' });

      // Title Section
      doc.moveDown(3);
      doc.fillColor('#0f172a').fontSize(20).font('Helvetica-Bold').text('COMMERCIAL QUOTATION', 40, 105);
      doc.fillColor('#1575f7').fontSize(11).font('Helvetica-Bold').text(`Quotation Number: ${quotation.quotationId} (v${quotation.version || 1})`);
      doc.moveDown(0.5);

      // Client Info Box
      const clientName = quotation.client?.companyName || quotation.lead?.companyName || 'Valued Client';
      const contactPerson = quotation.client?.contactPerson || quotation.lead?.contactPerson || 'Authorized Representative';
      const gstin = quotation.client?.gstin || 'Unregistered / B2C';
      const address = quotation.client?.billingAddress || quotation.client?.city || 'Pune, India';

      doc.rect(40, doc.y, 515, 60).fillAndStroke('#f8fafc', '#e2e8f0');
      const boxTop = doc.y + 10;
      doc.fillColor('#0f172a').fontSize(10).font('Helvetica-Bold').text('QUOTATION FOR:', 50, boxTop);
      doc.font('Helvetica').fontSize(9)
        .text(`${clientName} (Attn: ${contactPerson})`, 50, boxTop + 15)
        .text(`Address: ${address} | GSTIN: ${gstin}`, 50, boxTop + 30);

      doc.fontSize(10).font('Helvetica-Bold').text('QUOTE DETAILS:', 340, boxTop);
      doc.font('Helvetica').fontSize(9)
        .text(`Subject: ${quotation.title || 'Software Development Services'}`, 340, boxTop + 15)
        .text(`Valid Until: ${quotation.validUntil ? new Date(quotation.validUntil).toLocaleDateString('en-IN') : '15 Days'}`, 340, boxTop + 30);

      doc.y = boxTop + 55;
      doc.moveDown(1);

      // Line Items Table Header
      const tableTop = doc.y;
      doc.rect(40, tableTop, 515, 22).fill('#1575f7');
      doc.fillColor('#ffffff').fontSize(9).font('Helvetica-Bold')
        .text('#', 45, tableTop + 6)
        .text('Item & Description', 70, tableTop + 6)
        .text('Qty', 350, tableTop + 6, { width: 30, align: 'center' })
        .text('Unit Price (₹)', 390, tableTop + 6, { width: 75, align: 'right' })
        .text('Amount (₹)', 470, tableTop + 6, { width: 80, align: 'right' });

      let currentY = tableTop + 22;
      const items = quotation.items || [];

      items.forEach((item: any, idx: number) => {
        const rowHeight = 26;
        if (idx % 2 === 1) {
          doc.rect(40, currentY, 515, rowHeight).fill('#f8fafc');
        }

        doc.fillColor('#1e293b').fontSize(9).font('Helvetica')
          .text(String(idx + 1), 45, currentY + 7)
          .font('Helvetica-Bold').text(item.title || 'Service Item', 70, currentY + 7, { width: 270 });

        if (item.description) {
          doc.font('Helvetica').fontSize(7.5).fillColor('#64748b').text(item.description, 70, currentY + 17, { width: 270 });
        }

        doc.font('Helvetica').fontSize(9).fillColor('#1e293b')
          .text(String(item.quantity || 1), 350, currentY + 7, { width: 30, align: 'center' })
          .text(Number(item.unitPrice || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 390, currentY + 7, { width: 75, align: 'right' })
          .text(Number(item.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 470, currentY + 7, { width: 80, align: 'right' });

        currentY += rowHeight;
      });

      // Bottom Totals Box
      currentY += 10;
      const subtotal = Number(quotation.subtotal || 0);
      const discount = Number(quotation.discountAmount || 0);
      const cgst = Number(quotation.cgstAmount || 0);
      const sgst = Number(quotation.sgstAmount || 0);
      const igst = Number(quotation.igstAmount || 0);
      const total = Number(quotation.totalAmount || 0);

      doc.rect(340, currentY, 215, 110).fillAndStroke('#f1f5f9', '#cbd5e1');
      let totY = currentY + 8;
      const drawTotalLine = (label: string, val: number, isBold: boolean = false) => {
        doc.fillColor(isBold ? '#0f172a' : '#475569')
          .fontSize(isBold ? 10 : 8.5)
          .font(isBold ? 'Helvetica-Bold' : 'Helvetica')
          .text(label, 350, totY)
          .text(`₹ ${val.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 440, totY, { width: 105, align: 'right' });
        totY += 15;
      };

      drawTotalLine('Subtotal:', subtotal);
      if (discount > 0) drawTotalLine('Discount:', -discount);
      if (quotation.isInterState) {
        drawTotalLine('IGST (18%):', igst);
      } else {
        drawTotalLine('CGST (9%):', cgst);
        drawTotalLine('SGST (9%):', sgst);
      }
      doc.rect(345, totY - 2, 205, 1).fill('#94a3b8');
      totY += 4;
      drawTotalLine('Grand Total:', total, true);

      // Bank Details
      doc.rect(40, currentY, 280, 110).fillAndStroke('#ffffff', '#e2e8f0');
      doc.fillColor('#0f172a').fontSize(9).font('Helvetica-Bold').text('PAYMENT & BANK DETAILS:', 50, currentY + 8);
      doc.font('Helvetica').fontSize(8).fillColor('#334155')
        .text(`Bank Name: ${brand.bankName}`, 50, currentY + 24)
        .text(`Account Name: ${brand.bankAccount}`, 50, currentY + 38)
        .text(`IFSC Code: ${brand.bankIfsc}`, 50, currentY + 52)
        .text(`Branch: ${brand.bankBranch}`, 50, currentY + 66)
        .text(`UPI ID: ${brand.upiId}`, 50, currentY + 80);

      // Terms
      currentY += 120;
      if (quotation.termsAndConditions) {
        doc.fillColor('#0f172a').fontSize(9.5).font('Helvetica-Bold').text('Terms & Conditions:', 40, currentY);
        doc.fillColor('#475569').fontSize(8).font('Helvetica').text(quotation.termsAndConditions, 40, currentY + 12, { lineGap: 2 });
      }

      // Signatures
      const sigY = Math.min(Math.max(currentY + 65, 720), 730);
      doc.fillColor('#0f172a').fontSize(9).font('Helvetica-Bold').text('Authorized Signatory', 40, sigY);
      doc.text(brand.name, 40, sigY + 12);

      doc.text('Client Acceptance Signature', 380, sigY);
      doc.font('Helvetica').fontSize(8).text('Name & Seal: ____________________', 380, sigY + 14);

      doc.end();
      stream.on('finish', () => resolve(filename));
      stream.on('error', reject);
    });
  }

  /**
   * Generate Tax Invoice PDF
   */
  static async generateInvoicePDF(invoice: any, brand: CompanyBrandInfo = DEFAULT_BRAND): Promise<string> {
    const filename = `Invoice-${invoice.invoiceId}.pdf`;
    const outputPath = path.join(STORAGE_DIR, filename);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      // Header Banner
      doc.rect(0, 0, 595.28, 80).fill('#0f172a'); // Navy

      // Logo
      const logoPath = getLogoPath();
      if (logoPath) {
        try {
          doc.image(logoPath, 40, 15, { width: 140 });
        } catch (e) {
          doc.fillColor('#ffffff').fontSize(20).font('Helvetica-Bold').text(brand.name, 40, 25);
        }
      } else {
        doc.fillColor('#ffffff').fontSize(20).font('Helvetica-Bold').text(brand.name, 40, 25);
      }

      doc.fillColor('#00d2ff').fontSize(9).font('Helvetica').text(brand.tagline, 40, 55);

      // Right header details
      doc.fillColor('#ffffff').fontSize(8).font('Helvetica')
        .text(`Email: ${brand.email}`, 380, 20, { align: 'right' })
        .text(`Web: ${brand.website}`, 380, 32, { align: 'right' })
        .text(`GSTIN: ${brand.gstin}`, 380, 44, { align: 'right' })
        .text(`PAN: ${brand.pan}`, 380, 56, { align: 'right' });

      // Title Section
      doc.moveDown(3);
      doc.fillColor('#0f172a').fontSize(20).font('Helvetica-Bold').text('TAX INVOICE', 40, 105);
      doc.fillColor('#1575f7').fontSize(11).font('Helvetica-Bold').text(`Invoice Number: ${invoice.invoiceId}`);
      doc.moveDown(0.5);

      // Client & Invoice Metadata Box
      const clientName = invoice.client?.companyName || 'Valued Client';
      const contactPerson = invoice.client?.contactPerson || 'Authorized Representative';
      const gstin = invoice.client?.gstin || 'Unregistered / B2C';
      const address = invoice.client?.billingAddress || invoice.client?.city || 'Pune, India';

      doc.rect(40, doc.y, 515, 60).fillAndStroke('#f8fafc', '#e2e8f0');
      const boxTop = doc.y + 10;
      doc.fillColor('#0f172a').fontSize(10).font('Helvetica-Bold').text('BILLED TO:', 50, boxTop);
      doc.font('Helvetica').fontSize(9)
        .text(`${clientName} (Attn: ${contactPerson})`, 50, boxTop + 15)
        .text(`Address: ${address} | GSTIN: ${gstin}`, 50, boxTop + 30);

      doc.fontSize(10).font('Helvetica-Bold').text('INVOICE DETAILS:', 340, boxTop);
      doc.font('Helvetica').fontSize(9)
        .text(`Invoice Date: ${new Date(invoice.invoiceDate).toLocaleDateString('en-IN')}`, 340, boxTop + 15)
        .text(`Due Date: ${new Date(invoice.dueDate).toLocaleDateString('en-IN')}`, 340, boxTop + 30);

      doc.y = boxTop + 55;
      doc.moveDown(1);

      // Invoice Items Table Header
      const tableTop = doc.y;
      doc.rect(40, tableTop, 515, 22).fill('#0f172a');
      doc.fillColor('#ffffff').fontSize(9).font('Helvetica-Bold')
        .text('#', 45, tableTop + 6)
        .text('Service & SAC Code', 70, tableTop + 6)
        .text('Qty', 350, tableTop + 6, { width: 30, align: 'center' })
        .text('Rate (₹)', 390, tableTop + 6, { width: 75, align: 'right' })
        .text('Amount (₹)', 470, tableTop + 6, { width: 80, align: 'right' });

      let currentY = tableTop + 22;
      const items = invoice.items || [];

      items.forEach((item: any, idx: number) => {
        const rowHeight = 26;
        if (idx % 2 === 1) {
          doc.rect(40, currentY, 515, rowHeight).fill('#f8fafc');
        }

        doc.fillColor('#1e293b').fontSize(9).font('Helvetica')
          .text(String(idx + 1), 45, currentY + 7)
          .font('Helvetica-Bold').text(item.description, 70, currentY + 7, { width: 270 });

        if (item.hsnSac) {
          doc.font('Helvetica').fontSize(7.5).fillColor('#64748b').text(`SAC: ${item.hsnSac}`, 70, currentY + 17, { width: 270 });
        }

        doc.font('Helvetica').fontSize(9).fillColor('#1e293b')
          .text(String(item.quantity || 1), 350, currentY + 7, { width: 30, align: 'center' })
          .text(Number(item.unitPrice || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 390, currentY + 7, { width: 75, align: 'right' })
          .text(Number(item.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 470, currentY + 7, { width: 80, align: 'right' });

        currentY += rowHeight;
      });

      // Bottom Totals Box
      currentY += 10;
      const subtotal = Number(invoice.subtotal || 0);
      const cgst = Number(invoice.cgst || 0);
      const sgst = Number(invoice.sgst || 0);
      const igst = Number(invoice.igst || 0);
      const total = Number(invoice.totalAmount || 0);
      const paid = Number(invoice.paidAmount || 0);
      const balance = Number(invoice.balanceAmount || 0);

      doc.rect(340, currentY, 215, 125).fillAndStroke('#f1f5f9', '#cbd5e1');
      let totY = currentY + 8;
      const drawTotalLine = (label: string, val: number, isBold: boolean = false, color: string = '#0f172a') => {
        doc.fillColor(color)
          .fontSize(isBold ? 10 : 8.5)
          .font(isBold ? 'Helvetica-Bold' : 'Helvetica')
          .text(label, 350, totY)
          .text(`₹ ${val.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 440, totY, { width: 105, align: 'right' });
        totY += 15;
      };

      drawTotalLine('Taxable Value:', subtotal);
      if (invoice.isInterState) {
        drawTotalLine('IGST (18%):', igst);
      } else {
        drawTotalLine('CGST (9%):', cgst);
        drawTotalLine('SGST (9%):', sgst);
      }
      doc.rect(345, totY - 2, 205, 1).fill('#94a3b8');
      totY += 4;
      drawTotalLine('Invoice Total:', total, true);
      drawTotalLine('Amount Paid:', paid, false, '#16a34a');
      drawTotalLine('Balance Due:', balance, true, '#dc2626');

      // Bank Details & UPI
      doc.rect(40, currentY, 280, 125).fillAndStroke('#ffffff', '#e2e8f0');
      doc.fillColor('#0f172a').fontSize(9).font('Helvetica-Bold').text('PAYMENT DETAILS:', 50, currentY + 8);
      doc.font('Helvetica').fontSize(8).fillColor('#334155')
        .text(`Bank: ${brand.bankName}`, 50, currentY + 24)
        .text(`Account Name: ${brand.bankAccount}`, 50, currentY + 38)
        .text(`IFSC Code: ${brand.bankIfsc}`, 50, currentY + 52)
        .text(`Branch: ${brand.bankBranch}`, 50, currentY + 66)
        .text(`UPI ID: ${brand.upiId}`, 50, currentY + 80)
        .text('Please quote Invoice Number during transfer.', 50, currentY + 98, { oblique: true });

      // Notes & Signatures
      const sigY = 720;
      doc.fillColor('#0f172a').fontSize(9).font('Helvetica-Bold').text('For CodesSeven Technologies', 40, sigY);
      doc.font('Helvetica').fontSize(8).text('Authorized Signatory', 40, sigY + 14);

      doc.font('Helvetica').fontSize(8).fillColor('#64748b')
        .text('This is a computer-generated tax invoice verified under IT Software Services.', 220, sigY + 14, { align: 'right' });

      doc.end();
      stream.on('finish', () => resolve(filename));
      stream.on('error', reject);
    });
  }

  /**
   * Generate Comprehensive Master Executive Report PDF
   */
  static async generateMasterExecutiveReportPDF(reportData: any, brand: CompanyBrandInfo = DEFAULT_BRAND): Promise<string> {
    const filename = `CodesSeven-Master-Executive-Report-${Date.now()}.pdf`;
    const outputPath = path.join(STORAGE_DIR, filename);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 36, size: 'A4', autoFirstPage: true });
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      const pageWidth = 595.28;
      const leftMargin = 36;
      const contentWidth = pageWidth - leftMargin * 2; // 523.28

      const drawRunningHeader = (pageNumber: number) => {
        doc.rect(leftMargin, 20, contentWidth, 1).fill('#cbd5e1');
        doc.fillColor('#64748b').fontSize(8).font('Helvetica')
          .text(`${brand.name} • Master Operations & Financial Audit Report`, leftMargin, 25);
        doc.text(`Page ${pageNumber}`, leftMargin, 25, { width: contentWidth, align: 'right' });
        doc.y = 45;
      };

      let pageCount = 1;

      const ensureSpace = (neededHeight: number): number => {
        if (doc.y + neededHeight > 760) {
          doc.addPage();
          pageCount++;
          drawRunningHeader(pageCount);
          return doc.y;
        }
        return doc.y;
      };

      // --- PAGE 1 HEADER ---
      doc.rect(0, 0, pageWidth, 75).fill('#0f172a');
      const logoPath = getLogoPath();
      if (logoPath) {
        try {
          doc.image(logoPath, leftMargin, 14, { width: 130 });
        } catch (e) {
          doc.fillColor('#ffffff').fontSize(16).font('Helvetica-Bold').text(brand.name, leftMargin, 20);
        }
      } else {
        doc.fillColor('#ffffff').fontSize(16).font('Helvetica-Bold').text(brand.name, leftMargin, 20);
      }

      doc.fillColor('#00d2ff').fontSize(8).font('Helvetica').text(brand.tagline, leftMargin, 48);

      doc.fillColor('#ffffff').fontSize(7.5).font('Helvetica')
        .text(`Email: ${brand.email}`, 300, 15, { width: contentWidth - 264, align: 'right' })
        .text(`Web: ${brand.website}`, 300, 26, { width: contentWidth - 264, align: 'right' })
        .text(`GSTIN: ${brand.gstin} | PAN: ${brand.pan}`, 300, 37, { width: contentWidth - 264, align: 'right' })
        .text(`Generated: ${new Date(reportData.generatedAt || Date.now()).toLocaleString('en-IN')}`, 300, 48, { width: contentWidth - 264, align: 'right' });

      // Title
      doc.y = 90;
      doc.fillColor('#0f172a').fontSize(14).font('Helvetica-Bold').text('MASTER CRM OPERATIONS & FINANCIAL AUDIT REPORT', leftMargin, 90);
      doc.fillColor('#64748b').fontSize(8).font('Helvetica').text('Complete system-wide relational audit covering Leads, Clients, Invoices, Quotations, Proposals & Projects', leftMargin, 108);

      // KPI Metric Cards
      const m = reportData.metrics || {};
      const cardY = 125;
      const cardHeight = 46;
      const cardWidth = 124;
      const gap = 9;

      // Card 1: Conversion Rate
      doc.rect(leftMargin, cardY, cardWidth, cardHeight).fillAndStroke('#eff6ff', '#bfdbfe');
      doc.fillColor('#1d4ed8').fontSize(7.5).font('Helvetica-Bold').text('LEAD CONVERSION', leftMargin + 8, cardY + 6);
      doc.fillColor('#1e40af').fontSize(13).font('Helvetica-Bold').text(String(m.conversionRate || '0%'), leftMargin + 8, cardY + 17);
      doc.fillColor('#64748b').fontSize(6.5).font('Helvetica').text(`${m.wonLeads || 0} won of ${m.totalLeads || 0} leads`, leftMargin + 8, cardY + 33);

      // Card 2: Total Invoiced
      const c2x = leftMargin + cardWidth + gap;
      doc.rect(c2x, cardY, cardWidth, cardHeight).fillAndStroke('#f8fafc', '#cbd5e1');
      doc.fillColor('#475569').fontSize(7.5).font('Helvetica-Bold').text('TOTAL INVOICED', c2x + 8, cardY + 6);
      doc.fillColor('#0f172a').fontSize(11.5).font('Helvetica-Bold').text(`INR ${Number(m.totalBilled || 0).toLocaleString('en-IN')}`, c2x + 8, cardY + 17);
      doc.fillColor('#64748b').fontSize(6.5).font('Helvetica').text('SAC 998313 Software', c2x + 8, cardY + 33);

      // Card 3: Collections
      const c3x = c2x + cardWidth + gap;
      doc.rect(c3x, cardY, cardWidth, cardHeight).fillAndStroke('#f0fdf4', '#bbf7d0');
      doc.fillColor('#15803d').fontSize(7.5).font('Helvetica-Bold').text('COLLECTIONS RECEIVED', c3x + 8, cardY + 6);
      doc.fillColor('#166534').fontSize(11.5).font('Helvetica-Bold').text(`INR ${Number(m.totalRevenue || 0).toLocaleString('en-IN')}`, c3x + 8, cardY + 17);
      doc.fillColor('#15803d').fontSize(6.5).font('Helvetica').text('Bank Settled Revenue', c3x + 8, cardY + 33);

      // Card 4: Outstanding
      const c4x = c3x + cardWidth + gap;
      doc.rect(c4x, cardY, cardWidth, cardHeight).fillAndStroke('#fff1f2', '#fecdd3');
      doc.fillColor('#be123c').fontSize(7.5).font('Helvetica-Bold').text('OUTSTANDING DUE', c4x + 8, cardY + 6);
      doc.fillColor('#9f1239').fontSize(11.5).font('Helvetica-Bold').text(`INR ${Number(m.outstandingPayments || 0).toLocaleString('en-IN')}`, c4x + 8, cardY + 17);
      doc.fillColor('#be123c').fontSize(6.5).font('Helvetica').text('Pending Client Balance', c4x + 8, cardY + 33);

      // Extract Collections
      const leads = reportData.leads || [];
      const clients = reportData.clients || [];
      const invoices = reportData.invoices || [];
      const quotes = reportData.quotations || [];
      const proposals = reportData.proposals || [];
      const projects = reportData.projects || [];

      // System Snapshot & Filter Strip
      const f = reportData.filters || {};
      const filterSummary = [
        f.startDate || f.endDate ? `Date: ${f.startDate || 'Start'} to ${f.endDate || 'Now'}` : 'Date: All Time History',
        f.industry && f.industry !== 'ALL' ? `Industry: ${f.industry}` : 'Industry: All',
        f.status && f.status !== 'ALL' ? `Status: ${f.status}` : 'Status: All',
        f.module && f.module !== 'all' ? `Module: ${String(f.module).toUpperCase()}` : 'Scope: All Modules',
      ].join('  |  ');

      doc.rect(leftMargin, 178, contentWidth, 22).fill('#f1f5f9');
      doc.fillColor('#0f172a').fontSize(7.5).font('Helvetica-Bold')
        .text(`Filter Scope: ${filterSummary}`, leftMargin + 8, 182);
      doc.fillColor('#475569').fontSize(6.5).font('Helvetica')
        .text(`Matching Records: ${leads.length} Leads  |  ${clients.length} Clients  |  ${invoices.length} Invoices  |  ${quotes.length} Quotes  |  ${proposals.length} Proposals  |  ${projects.length} Projects`, leftMargin + 8, 191);

      doc.y = 208;

      // --- SECTION 1: INVOICES & BILLING ---
      const drawSectionHeader = (title: string, count: number) => {
        ensureSpace(35);
        doc.rect(leftMargin, doc.y, contentWidth, 18).fill('#0f172a');
        doc.fillColor('#ffffff').fontSize(8.5).font('Helvetica-Bold').text(`${title} (${count} Records)`, leftMargin + 8, doc.y + 5);
        doc.y += 22;
      };

      drawSectionHeader('1. FINANCIAL INVOICES & BILLING LEDGER', invoices.length);

      // Invoice Table Header
      let curY = doc.y;
      doc.rect(leftMargin, curY, contentWidth, 16).fill('#e2e8f0');
      doc.fillColor('#1e293b').fontSize(7.5).font('Helvetica-Bold')
        .text('Invoice #', leftMargin + 6, curY + 4)
        .text('Client Company', leftMargin + 85, curY + 4)
        .text('Date', leftMargin + 230, curY + 4)
        .text('Total (INR)', leftMargin + 290, curY + 4, { width: 70, align: 'right' })
        .text('Paid (INR)', leftMargin + 365, curY + 4, { width: 65, align: 'right' })
        .text('Due (INR)', leftMargin + 435, curY + 4, { width: 45, align: 'right' })
        .text('Status', leftMargin + 485, curY + 4);

      curY += 16;

      invoices.forEach((inv: any, idx: number) => {
        if (curY > 740) {
          doc.addPage();
          pageCount++;
          drawRunningHeader(pageCount);
          curY = doc.y + 10;
        }

        const rowH = 15;
        if (idx % 2 === 1) doc.rect(leftMargin, curY, contentWidth, rowH).fill('#f8fafc');

        doc.fillColor('#1e293b').fontSize(7).font('Helvetica')
          .text(inv.invoiceId || inv.id?.slice(0, 8), leftMargin + 6, curY + 3)
          .font('Helvetica-Bold').text((inv.client?.companyName || 'N/A').slice(0, 24), leftMargin + 85, curY + 3)
          .font('Helvetica').text(inv.invoiceDate ? new Date(inv.invoiceDate).toLocaleDateString('en-IN') : 'N/A', leftMargin + 230, curY + 3)
          .text(Number(inv.totalAmount || 0).toLocaleString('en-IN'), leftMargin + 290, curY + 3, { width: 70, align: 'right' })
          .text(Number(inv.paidAmount || 0).toLocaleString('en-IN'), leftMargin + 365, curY + 3, { width: 65, align: 'right' })
          .text(Number(inv.balanceAmount || 0).toLocaleString('en-IN'), leftMargin + 435, curY + 3, { width: 45, align: 'right' })
          .font('Helvetica-Bold').text(inv.status || 'DRAFT', leftMargin + 485, curY + 3);

        curY += rowH;
      });

      doc.y = curY + 12;

      // --- SECTION 2: CLIENTS ---
      drawSectionHeader('2. CORPORATE CLIENT ACCOUNTS LEDGER', clients.length);

      curY = doc.y;
      doc.rect(leftMargin, curY, contentWidth, 16).fill('#e2e8f0');
      doc.fillColor('#1e293b').fontSize(7.5).font('Helvetica-Bold')
        .text('Client ID', leftMargin + 6, curY + 4)
        .text('Company Name', leftMargin + 70, curY + 4)
        .text('Contact Person', leftMargin + 205, curY + 4)
        .text('Phone', leftMargin + 315, curY + 4)
        .text('GSTIN', leftMargin + 400, curY + 4)
        .text('Status', leftMargin + 480, curY + 4);

      curY += 16;

      clients.forEach((c: any, idx: number) => {
        if (curY > 740) {
          doc.addPage();
          pageCount++;
          drawRunningHeader(pageCount);
          curY = doc.y + 10;
        }

        const rowH = 15;
        if (idx % 2 === 1) doc.rect(leftMargin, curY, contentWidth, rowH).fill('#f8fafc');

        doc.fillColor('#1e293b').fontSize(7).font('Helvetica')
          .text(c.clientId || 'N/A', leftMargin + 6, curY + 3)
          .font('Helvetica-Bold').text((c.companyName || 'N/A').slice(0, 22), leftMargin + 70, curY + 3)
          .font('Helvetica').text((c.contactPerson || 'N/A').slice(0, 18), leftMargin + 205, curY + 3)
          .text(c.phone || 'N/A', leftMargin + 315, curY + 3)
          .text(c.gstin || 'Unregistered', leftMargin + 400, curY + 3)
          .font('Helvetica-Bold').text(c.status || 'ACTIVE', leftMargin + 480, curY + 3);

        curY += rowH;
      });

      doc.y = curY + 12;

      // --- SECTION 3: PROJECTS ---
      drawSectionHeader('3. ENGINEERING & TECHNOLOGY PROJECT DELIVERIES', projects.length);

      curY = doc.y;
      doc.rect(leftMargin, curY, contentWidth, 16).fill('#e2e8f0');
      doc.fillColor('#1e293b').fontSize(7.5).font('Helvetica-Bold')
        .text('Project ID', leftMargin + 6, curY + 4)
        .text('Project Title', leftMargin + 70, curY + 4)
        .text('Client Company', leftMargin + 230, curY + 4)
        .text('Budget (INR)', leftMargin + 360, curY + 4, { width: 65, align: 'right' })
        .text('Priority', leftMargin + 435, curY + 4)
        .text('Status', leftMargin + 480, curY + 4);

      curY += 16;

      projects.forEach((p: any, idx: number) => {
        if (curY > 740) {
          doc.addPage();
          pageCount++;
          drawRunningHeader(pageCount);
          curY = doc.y + 10;
        }

        const rowH = 15;
        if (idx % 2 === 1) doc.rect(leftMargin, curY, contentWidth, rowH).fill('#f8fafc');

        doc.fillColor('#1e293b').fontSize(7).font('Helvetica')
          .text(p.projectId || 'N/A', leftMargin + 6, curY + 3)
          .font('Helvetica-Bold').text((p.title || 'N/A').slice(0, 26), leftMargin + 70, curY + 3)
          .font('Helvetica').text((p.client?.companyName || 'N/A').slice(0, 20), leftMargin + 230, curY + 3)
          .text(Number(p.budget || 0).toLocaleString('en-IN'), leftMargin + 360, curY + 3, { width: 65, align: 'right' })
          .text(`${p.progressPercent || 0}%`, leftMargin + 435, curY + 3)
          .font('Helvetica-Bold').text(p.status || 'IN_PROGRESS', leftMargin + 480, curY + 3);

        curY += rowH;
      });

      doc.y = curY + 12;

      // --- SECTION 4: QUOTATIONS & PROPOSALS ---
      drawSectionHeader('4. COMMERCIAL QUOTATIONS & PROPOSALS PIPELINE', quotes.length + proposals.length);

      curY = doc.y;
      doc.rect(leftMargin, curY, contentWidth, 16).fill('#e2e8f0');
      doc.fillColor('#1e293b').fontSize(7.5).font('Helvetica-Bold')
        .text('Ref ID', leftMargin + 6, curY + 4)
        .text('Type', leftMargin + 85, curY + 4)
        .text('Subject / Scope', leftMargin + 145, curY + 4)
        .text('Associated Party', leftMargin + 310, curY + 4)
        .text('Value (INR)', leftMargin + 415, curY + 4, { width: 55, align: 'right' })
        .text('Status', leftMargin + 480, curY + 4);

      curY += 16;

      const commercialDocs = [
        ...quotes.map((q: any) => ({
          id: q.quotationId,
          type: 'QUOTE',
          title: q.title || 'Commercial Quote',
          party: q.client?.companyName || q.lead?.companyName || 'N/A',
          amount: q.totalAmount || 0,
          status: q.status,
        })),
        ...proposals.map((pr: any) => ({
          id: pr.proposalId,
          type: 'PROPOSAL',
          title: pr.title || 'Technical Proposal',
          party: pr.client?.companyName || pr.lead?.companyName || 'N/A',
          amount: pr.totalAmount || 0,
          status: pr.status,
        })),
      ];

      commercialDocs.forEach((d: any, idx: number) => {
        if (curY > 740) {
          doc.addPage();
          pageCount++;
          drawRunningHeader(pageCount);
          curY = doc.y + 10;
        }

        const rowH = 15;
        if (idx % 2 === 1) doc.rect(leftMargin, curY, contentWidth, rowH).fill('#f8fafc');

        doc.fillColor('#1e293b').fontSize(7).font('Helvetica')
          .text(d.id || 'N/A', leftMargin + 6, curY + 3)
          .font('Helvetica-Bold').text(d.type, leftMargin + 85, curY + 3)
          .font('Helvetica').text((d.title || 'N/A').slice(0, 26), leftMargin + 145, curY + 3)
          .text((d.party || 'N/A').slice(0, 16), leftMargin + 310, curY + 3)
          .text(Number(d.amount || 0).toLocaleString('en-IN'), leftMargin + 415, curY + 3, { width: 55, align: 'right' })
          .font('Helvetica-Bold').text(d.status || 'SENT', leftMargin + 480, curY + 3);

        curY += rowH;
      });

      doc.y = curY + 12;

      // --- SECTION 5: LEADS PIPELINE ---
      drawSectionHeader('5. ENTERPRISE LEADS PIPELINE & VERTICALS', leads.length);

      curY = doc.y;
      doc.rect(leftMargin, curY, contentWidth, 16).fill('#e2e8f0');
      doc.fillColor('#1e293b').fontSize(7.5).font('Helvetica-Bold')
        .text('Lead ID', leftMargin + 6, curY + 4)
        .text('Company Name', leftMargin + 70, curY + 4)
        .text('Industry', leftMargin + 205, curY + 4)
        .text('Contact Person', leftMargin + 295, curY + 4)
        .text('Est. Budget (INR)', leftMargin + 395, curY + 4, { width: 65, align: 'right' })
        .text('Status', leftMargin + 475, curY + 4);

      curY += 16;

      leads.forEach((l: any, idx: number) => {
        if (curY > 740) {
          doc.addPage();
          pageCount++;
          drawRunningHeader(pageCount);
          curY = doc.y + 10;
        }

        const rowH = 15;
        if (idx % 2 === 1) doc.rect(leftMargin, curY, contentWidth, rowH).fill('#f8fafc');

        doc.fillColor('#1e293b').fontSize(7).font('Helvetica')
          .text(l.leadId || 'N/A', leftMargin + 6, curY + 3)
          .font('Helvetica-Bold').text((l.companyName || 'N/A').slice(0, 20), leftMargin + 70, curY + 3)
          .font('Helvetica').text((l.industryName || 'Technology').slice(0, 16), leftMargin + 205, curY + 3)
          .text((l.contactPerson || 'N/A').slice(0, 16), leftMargin + 295, curY + 3)
          .text(Number(l.budget || 0).toLocaleString('en-IN'), leftMargin + 395, curY + 3, { width: 65, align: 'right' })
          .font('Helvetica-Bold').text(l.status || 'NEW', leftMargin + 475, curY + 3);

        curY += rowH;
      });

      doc.y = curY + 15;

      // Ensure footer space
      ensureSpace(80);

      // Audit Stamp & Verification Block
      doc.rect(leftMargin, doc.y, contentWidth, 55).fillAndStroke('#f8fafc', '#cbd5e1');
      const stampY = doc.y + 8;
      doc.fillColor('#0f172a').fontSize(8.5).font('Helvetica-Bold')
        .text('DIGITAL AUDIT & ENTERPRISE COMPLIANCE VERIFICATION', leftMargin + 10, stampY);
      doc.fillColor('#475569').fontSize(7.5).font('Helvetica')
        .text('This Master Operations & Financial Audit Report is automatically compiled from primary relational PostgreSQL database tables under CodesSeven Technologies ERP guidelines.', leftMargin + 10, stampY + 14, { width: contentWidth - 140 })
        .text(`Reconciliation Timestamp: ${new Date().toISOString()} | Generated By: ${reportData.generatedBy || 'System Administrator'}`, leftMargin + 10, stampY + 32);

      // Authorized seal
      doc.rect(contentWidth - 80, stampY + 2, 100, 38).stroke('#1575f7');
      doc.fillColor('#1575f7').fontSize(7).font('Helvetica-Bold')
        .text('CODESSEVEN CRM', contentWidth - 75, stampY + 7, { width: 90, align: 'center' })
        .fontSize(6).font('Helvetica')
        .text('VERIFIED MASTER AUDIT', contentWidth - 75, stampY + 17, { width: 90, align: 'center' })
        .text('PUNE HEADQUARTERS', contentWidth - 75, stampY + 26, { width: 90, align: 'center' });

      doc.end();
      stream.on('finish', () => resolve(filename));
      stream.on('error', reject);
    });
  }
}
