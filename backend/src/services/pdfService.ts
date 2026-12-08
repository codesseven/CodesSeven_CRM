import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';

export interface CompanyBrandInfo {
  name: string;
  tagline: string;
  website: string;
  crmUrl?: string;
  email: string;
  phone: string;
  address: string;
  authorizedPersonName?: string;
  gstin: string;
  pan: string;
  defaultGstRate?: number;
  cgstRate?: number;
  sgstRate?: number;
  igstRate?: number;
  bankName: string;
  bankAccount: string;
  bankAccountName?: string;
  bankIfsc: string;
  bankBranch: string;
  upiId: string;
  logoPath?: string | null;
  signaturePath?: string | null;
  stampPath?: string | null;
}

export const DEFAULT_BRAND: CompanyBrandInfo = {
  name: 'CodesSeven Technologies',
  tagline: 'We Engineer Scalable Software, Cloud & AI Systems.',
  website: 'https://codesseven.com',
  crmUrl: 'https://crm.codesseven.com',
  email: 'info@codesseven.com',
  phone: '+91 98765 43210',
  address: 'CodesSeven Tech Hub, Pune, Maharashtra 411001',
  authorizedPersonName: 'Authorized Signatory',
  gstin: '27AAAAA0000A1Z5',
  pan: 'AAAAA0000A',
  defaultGstRate: 18,
  cgstRate: 9,
  sgstRate: 9,
  igstRate: 18,
  bankName: 'HDFC Bank',
  bankAccount: '50200012345678',
  bankAccountName: 'CodesSeven Technologies',
  bankIfsc: 'HDFC0001234',
  bankBranch: 'Pune Central Branch',
  upiId: 'codesseven@upi',
  logoPath: null,
  signaturePath: null,
  stampPath: null,
};

const STORAGE_DIR = path.resolve(__dirname, '../../storage');
if (!fs.existsSync(STORAGE_DIR)) {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
}

function getLogoPath(brand?: CompanyBrandInfo): string | null {
  if (brand?.logoPath && fs.existsSync(brand.logoPath)) {
    return brand.logoPath;
  }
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

function renderSignatoryVisuals(
  doc: PDFKit.PDFDocument,
  brand: CompanyBrandInfo,
  x: number,
  y: number
): void {
  if (brand.signaturePath && fs.existsSync(brand.signaturePath)) {
    try {
      doc.image(brand.signaturePath, x + 100, y + 6, { fit: [65, 32] });
    } catch {
      // Ignore corrupt signature image safely
    }
  }
  if (brand.stampPath && fs.existsSync(brand.stampPath)) {
    try {
      doc.image(brand.stampPath, x + 172, y + 2, { fit: [42, 38] });
    } catch {
      // Ignore corrupt stamp image safely
    }
  }
}

export function numberToIndianWords(amount: number): string {
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertNumberToWords(n: number): string {
    if (n === 0) return '';
    if (n < 20) return ones[n] + ' ';
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ones[n % 10] : '') + ' ';
    if (n < 1000) return ones[Math.floor(n / 100)] + ' Hundred ' + convertNumberToWords(n % 100);
    if (n < 100000) return convertNumberToWords(Math.floor(n / 1000)) + 'Thousand ' + convertNumberToWords(n % 1000);
    if (n < 10000000) return convertNumberToWords(Math.floor(n / 100000)) + 'Lakh ' + convertNumberToWords(n % 100000);
    return convertNumberToWords(Math.floor(n / 10000000)) + 'Crore ' + convertNumberToWords(n % 10000000);
  }

  const rounded = Math.round(amount * 100) / 100;
  const intPart = Math.floor(rounded);
  const fracPart = Math.round((rounded - intPart) * 100);

  if (intPart === 0 && fracPart === 0) return 'INR Zero Only';

  let words = 'INR ';
  if (intPart > 0) {
    words += convertNumberToWords(intPart).trim();
  }
  if (fracPart > 0) {
    words += (intPart > 0 ? ' and ' : '') + convertNumberToWords(fracPart).trim() + ' Paise';
  }
  return words + ' Only';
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
      const logoPath = getLogoPath(brand);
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
      const sigY = Math.min(doc.y + 10, 710);
      doc.fillColor('#0f172a').fontSize(9).font('Helvetica-Bold').text(brand.authorizedPersonName || 'Authorized Signatory', 40, sigY);
      doc.text(brand.name, 40, sigY + 12);
      doc.font('Helvetica').fontSize(8).text('Engineering & Solutions Group', 40, sigY + 24);
      renderSignatoryVisuals(doc, brand, 40, sigY);

      doc.font('Helvetica-Bold').text('Client Acceptance Signature', 380, sigY);
      doc.font('Helvetica').fontSize(8).text('Name & Stamp: ______________________', 380, sigY + 12);
      doc.text('Date: _______________________________', 380, sigY + 24);

      doc.end();
      stream.on('finish', () => resolve(filename));
      stream.on('error', reject);
    });
  }

  /**
   * Generate Quotation PDF with Multiple Professional Templates
   */
  static async generateQuotationPDF(quotation: any, brand: CompanyBrandInfo = DEFAULT_BRAND): Promise<string> {
    const filename = `Quotation-${quotation.quotationId}.pdf`;
    const outputPath = path.join(STORAGE_DIR, filename);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 36, size: 'A4', bufferPages: true });
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      const template = quotation.templateName || 'PREMIUM_BUSINESS';
      const isCorporate = template === 'MODERN_CORPORATE';
      const isMinimal = template === 'MINIMAL_PROFESSIONAL';

      // Colors configuration per template
      const primaryColor = isMinimal ? '#111827' : (isCorporate ? '#1e293b' : '#0f172a');
      const accentColor = isMinimal ? '#374151' : (isCorporate ? '#4f46e5' : '#1575f7');
      const headerBg = isMinimal ? '#ffffff' : (isCorporate ? '#f8fafc' : '#0f172a');
      const headerText = isMinimal || isCorporate ? '#0f172a' : '#ffffff';
      const headerSubtext = isMinimal || isCorporate ? '#64748b' : '#94a3b8';

      // Header Banner Background
      if (!isMinimal) {
        doc.rect(0, 0, 595.28, 85).fill(headerBg);
        if (isCorporate) {
          doc.rect(0, 83, 595.28, 2).fill(accentColor);
        }
      } else {
        doc.rect(36, 85, 523.28, 1).fill('#e5e7eb');
      }

      // Logo
      const logoPath = getLogoPath(brand);
      if (logoPath) {
        try {
          doc.image(logoPath, 36, 16, { width: 135 });
        } catch (e) {
          doc.fillColor(headerText).fontSize(19).font('Helvetica-Bold').text(brand.name, 36, 22);
        }
      } else {
        doc.fillColor(headerText).fontSize(19).font('Helvetica-Bold').text(brand.name, 36, 22);
      }

      doc.fillColor(isMinimal || isCorporate ? accentColor : '#00d2ff').fontSize(8.5).font('Helvetica').text(brand.tagline, 36, 56);

      // Right header company details
      doc.fillColor(headerSubtext).fontSize(8).font('Helvetica')
        .text(`Email: ${brand.email}`, 350, 18, { align: 'right' })
        .text(`Web: ${brand.website}`, 350, 30, { align: 'right' })
        .text(`GSTIN: ${brand.gstin} | PAN: ${brand.pan}`, 350, 42, { align: 'right' })
        .text(`${brand.address}`, 350, 54, { align: 'right' });

      // Title Section
      const quoteDate = quotation.quotationDate ? new Date(quotation.quotationDate) : new Date(quotation.createdAt);
      doc.moveDown(3);
      doc.fillColor(primaryColor).fontSize(18).font('Helvetica-Bold').text('COMMERCIAL QUOTATION', 36, 102);
      
      const versionTag = `v${quotation.version || 1}`;
      doc.fillColor(accentColor).fontSize(10.5).font('Helvetica-Bold')
        .text(`Quote Reference: ${quotation.quotationId} (${versionTag})`, 36, 124)
        .fillColor('#64748b').font('Helvetica').fontSize(9)
        .text(`Date of Issue: ${quoteDate.toLocaleDateString('en-IN')}`, 36, 137);

      // Client Info Box
      const clientName = quotation.client?.companyName || quotation.lead?.companyName || 'Valued Client';
      const contactPerson = quotation.client?.contactPerson || quotation.lead?.contactPerson || 'Authorized Representative';
      const gstin = quotation.client?.gstin || quotation.lead?.gstin || 'Unregistered / B2C';
      const address = quotation.client?.billingAddress || quotation.client?.city || quotation.lead?.city || 'Maharashtra, India';
      const phone = quotation.client?.phone || quotation.lead?.phone || 'N/A';
      const email = quotation.client?.email || quotation.lead?.email || 'N/A';

      const boxY = 155;
      doc.rect(36, boxY, 523, 62).fillAndStroke(isMinimal ? '#fafafa' : '#f8fafc', '#e2e8f0');

      doc.fillColor(primaryColor).fontSize(9.5).font('Helvetica-Bold').text('QUOTATION ISSUED TO:', 46, boxY + 8);
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#1e293b')
        .text(clientName, 46, boxY + 22)
        .font('Helvetica').fontSize(8).fillColor('#475569')
        .text(`Attn: ${contactPerson} | Phone: ${phone}`, 46, boxY + 34)
        .text(`Address: ${address} | GSTIN: ${gstin}`, 46, boxY + 46);

      doc.fillColor(primaryColor).fontSize(9.5).font('Helvetica-Bold').text('ENGAGEMENT SCOPE:', 340, boxY + 8);
      doc.font('Helvetica').fontSize(8.5).fillColor('#1e293b')
        .text(`Subject: ${quotation.title || 'Technology & Software Services'}`, 340, boxY + 22, { width: 210 })
        .fillColor('#475569').fontSize(8)
        .text(`Valid Until: ${quotation.validUntil ? new Date(quotation.validUntil).toLocaleDateString('en-IN') : '15 Days from issue'}`, 340, boxY + 36)
        .text(`Supply Type: ${quotation.isInterState ? 'Inter-State (IGST Applicable)' : 'Intra-State (CGST + SGST Applicable)'}`, 340, boxY + 48);

      // Line Items Table Header
      const tableTop = boxY + 72;
      doc.rect(36, tableTop, 523, 22).fill(isMinimal ? '#f3f4f6' : (isCorporate ? '#1e293b' : '#1575f7'));
      doc.fillColor(isMinimal ? '#111827' : '#ffffff').fontSize(8.5).font('Helvetica-Bold')
        .text('#', 42, tableTop + 6)
        .text('Product / Service Description', 62, tableTop + 6)
        .text('Qty', 315, tableTop + 6, { width: 30, align: 'center' })
        .text('Unit Price (₹)', 350, tableTop + 6, { width: 65, align: 'right' })
        .text('Disc (₹)', 420, tableTop + 6, { width: 45, align: 'right' })
        .text('Net Total (₹)', 470, tableTop + 6, { width: 80, align: 'right' });

      let currentY = tableTop + 22;
      const items = quotation.items || [];

      items.forEach((item: any, idx: number) => {
        const rowHeight = item.description ? 30 : 24;
        if (idx % 2 === 1) {
          doc.rect(36, currentY, 523, rowHeight).fill('#f8fafc');
        }

        const itemQty = Number(item.quantity) || 1;
        const itemUnitPrice = Number(item.unitPrice) || 0;
        const itemDisc = Number(item.discount) || 0;
        const itemNet = Number(item.amount) || (itemQty * itemUnitPrice - itemDisc);

        doc.fillColor('#1e293b').fontSize(8.5).font('Helvetica')
          .text(String(idx + 1), 42, currentY + 6)
          .font('Helvetica-Bold').text(item.title || 'Service Item', 62, currentY + 6, { width: 250 });

        if (item.description) {
          doc.font('Helvetica').fontSize(7.5).fillColor('#64748b').text(item.description, 62, currentY + 17, { width: 250 });
        }

        doc.font('Helvetica').fontSize(8.5).fillColor('#1e293b')
          .text(String(itemQty), 315, currentY + 6, { width: 30, align: 'center' })
          .text(itemUnitPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 }), 350, currentY + 6, { width: 65, align: 'right' })
          .text(itemDisc > 0 ? itemDisc.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '0.00', 420, currentY + 6, { width: 45, align: 'right' })
          .font('Helvetica-Bold')
          .text(itemNet.toLocaleString('en-IN', { minimumFractionDigits: 2 }), 470, currentY + 6, { width: 80, align: 'right' });

        currentY += rowHeight;
      });

      // Bottom Totals & Calculations Box
      currentY += 8;
      const subtotal = Number(quotation.subtotal || 0);
      const discount = Number(quotation.discountAmount || 0);
      const additionalCharges = Number(quotation.additionalCharges || 0);
      const taxRateNum = Number(quotation.taxRate || 18);
      const cgst = Number(quotation.cgstAmount || 0);
      const sgst = Number(quotation.sgstAmount || 0);
      const igst = Number(quotation.igstAmount || 0);
      const total = Number(quotation.totalAmount || 0);

      // Financial Calculation Block
      const totalsBoxHeight = 125;
      doc.rect(330, currentY, 229, totalsBoxHeight).fillAndStroke('#f8fafc', '#cbd5e1');
      let totY = currentY + 8;
      const drawTotalLine = (label: string, val: number, isBold: boolean = false, color: string = '#0f172a', prefix: string = '₹ ') => {
        doc.fillColor(color)
          .fontSize(isBold ? 9.5 : 8.5)
          .font(isBold ? 'Helvetica-Bold' : 'Helvetica')
          .text(label, 338, totY)
          .text(`${prefix}${val.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 430, totY, { width: 120, align: 'right' });
        totY += 15;
      };

      drawTotalLine('Subtotal (Gross):', subtotal);
      if (discount > 0) drawTotalLine('Discount Applied:', -discount, false, '#dc2626', '- ₹ ');
      if (additionalCharges > 0) {
        const remark = quotation.additionalChargesRemarks ? ` (${quotation.additionalChargesRemarks})` : '';
        drawTotalLine(`Addl Charges${remark}:`, additionalCharges);
      }
      if (quotation.isInterState) {
        drawTotalLine(`IGST (${taxRateNum}%):`, igst);
      } else {
        const halfRate = (taxRateNum / 2).toFixed(1).replace('.0', '');
        drawTotalLine(`CGST (${halfRate}%):`, cgst);
        drawTotalLine(`SGST (${halfRate}%):`, sgst);
      }
      doc.rect(338, totY - 1, 213, 1).fill('#94a3b8');
      totY += 4;
      drawTotalLine('Grand Total (INR):', total, true, accentColor);

      // Bank Details Box on Left
      doc.rect(36, currentY, 285, totalsBoxHeight).fillAndStroke('#ffffff', '#e2e8f0');
      doc.fillColor(primaryColor).fontSize(9).font('Helvetica-Bold').text('PAYMENT & BANKING DETAILS:', 46, currentY + 8);
      doc.font('Helvetica').fontSize(8).fillColor('#334155')
        .text(`Account Name: ${brand.bankAccountName || brand.name}`, 46, currentY + 22)
        .text(`Bank Name: ${brand.bankName} | Branch: ${brand.bankBranch}`, 46, currentY + 35)
        .text(`Account Number: ${brand.bankAccount}`, 46, currentY + 48)
        .text(`IFSC Code: ${brand.bankIfsc}`, 46, currentY + 61)
        .text(`UPI Virtual ID: ${brand.upiId}`, 46, currentY + 74)
        .fillColor('#0284c7').font('Helvetica-Bold')
        .text(`PAN: ${brand.pan} | GSTIN: ${brand.gstin}`, 46, currentY + 89);

      // Amount in Words Banner
      currentY += totalsBoxHeight + 8;
      const amountInWords = numberToIndianWords(total);
      doc.rect(36, currentY, 523, 20).fill('#f1f5f9');
      doc.fillColor(primaryColor).fontSize(8).font('Helvetica-Bold').text('Amount in Words:', 44, currentY + 5);
      doc.font('Helvetica').fontSize(8).fillColor('#1e293b').text(amountInWords, 125, currentY + 5, { width: 425 });

      // Terms & Conditions and Notes
      currentY += 28;
      if (quotation.notes) {
        doc.fillColor(primaryColor).fontSize(8.5).font('Helvetica-Bold').text('Special Notes & Inclusions:', 36, currentY);
        doc.fillColor('#475569').fontSize(7.5).font('Helvetica').text(quotation.notes, 36, currentY + 11, { width: 523 });
        currentY += 25;
      }

      if (quotation.termsAndConditions) {
        doc.fillColor(primaryColor).fontSize(8.5).font('Helvetica-Bold').text('Terms & Commercial Conditions:', 36, currentY);
        doc.fillColor('#475569').fontSize(7.5).font('Helvetica').text(quotation.termsAndConditions, 36, currentY + 11, { width: 523, lineGap: 1.5 });
      }

      // Dual Signatures
      const sigY = 720;
      doc.rect(36, sigY - 5, 230, 48).fillAndStroke('#ffffff', '#e2e8f0');
      doc.fillColor(primaryColor).fontSize(8.5).font('Helvetica-Bold').text(`For ${brand.name}`, 44, sigY);
      doc.font('Helvetica').fontSize(7.5).fillColor('#64748b')
        .text(brand.authorizedPersonName || 'Authorized Signatory', 44, sigY + 12)
        .text('Enterprise Systems & Solutions Group', 44, sigY + 24);
      renderSignatoryVisuals(doc, brand, 36, sigY - 3);

      doc.rect(329, sigY - 5, 230, 48).fillAndStroke('#ffffff', '#e2e8f0');
      doc.fillColor(primaryColor).fontSize(8.5).font('Helvetica-Bold').text('Client Acceptance Confirmation', 337, sigY);
      doc.font('Helvetica').fontSize(7.5).fillColor('#64748b')
        .text('Authorized Signature & Seal: ___________________', 337, sigY + 14)
        .text('Designation / Date: __________________________', 337, sigY + 26);

      // Footer
      const totalPages = doc.bufferedPageRange().count;
      for (let i = 0; i < totalPages; i++) {
        doc.switchToPage(i);
        doc.rect(36, 780, 523, 0.5).fill('#e2e8f0');
        doc.fillColor('#94a3b8').fontSize(7).font('Helvetica')
          .text(`CodesSeven CRM Enterprise Quotation System | Ref: ${quotation.quotationId} (v${quotation.version || 1})`, 36, 786)
          .text(`Page ${i + 1} of ${totalPages}`, 36, 786, { align: 'right', width: 523 });
      }

      doc.end();
      stream.on('finish', () => resolve(filename));
      stream.on('error', reject);
    });
  }

  /**
   * Generate Tax Invoice PDF with Multi-Templates, QR & Indian Currency Words
   */
  static async generateInvoicePDF(invoice: any, brand: CompanyBrandInfo = DEFAULT_BRAND): Promise<string> {
    const filename = `Invoice-${invoice.invoiceId}.pdf`;
    const outputPath = path.join(STORAGE_DIR, filename);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 36, size: 'A4', bufferPages: true });
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      const template = invoice.templateName || 'PREMIUM_BUSINESS';
      const isCorporate = template === 'MODERN_CORPORATE';
      const isMinimal = template === 'MINIMAL_PROFESSIONAL';

      // Colors per template
      const primaryColor = isMinimal ? '#111827' : (isCorporate ? '#1e293b' : '#0f172a');
      const accentColor = isMinimal ? '#374151' : (isCorporate ? '#4f46e5' : '#1575f7');
      const headerBg = isMinimal ? '#ffffff' : (isCorporate ? '#f8fafc' : '#0f172a');
      const headerText = isMinimal || isCorporate ? '#0f172a' : '#ffffff';
      const headerSubtext = isMinimal || isCorporate ? '#64748b' : '#94a3b8';

      // Header Banner Background
      if (!isMinimal) {
        doc.rect(0, 0, 595.28, 85).fill(headerBg);
        if (isCorporate) {
          doc.rect(0, 83, 595.28, 2).fill(accentColor);
        }
      } else {
        doc.rect(36, 85, 523.28, 1).fill('#e5e7eb');
      }

      // Logo or Brand
      const logoPath = getLogoPath(brand);
      if (logoPath) {
        try {
          doc.image(logoPath, 36, 16, { width: 135 });
        } catch (e) {
          doc.fillColor(headerText).fontSize(19).font('Helvetica-Bold').text(brand.name, 36, 22);
        }
      } else {
        doc.fillColor(headerText).fontSize(19).font('Helvetica-Bold').text(brand.name, 36, 22);
      }

      doc.fillColor(isMinimal || isCorporate ? accentColor : '#00d2ff').fontSize(8.5).font('Helvetica').text(brand.tagline, 36, 56);

      // Right header details
      doc.fillColor(headerSubtext).fontSize(8).font('Helvetica')
        .text(`Email: ${brand.email}`, 350, 18, { align: 'right' })
        .text(`Web: ${brand.website}`, 350, 30, { align: 'right' })
        .text(`GSTIN: ${brand.gstin} | PAN: ${brand.pan}`, 350, 42, { align: 'right' })
        .text(`${brand.address}`, 350, 54, { align: 'right' });

      // Title Section
      const invDate = invoice.invoiceDate ? new Date(invoice.invoiceDate) : new Date();
      doc.moveDown(3);
      doc.fillColor(primaryColor).fontSize(18).font('Helvetica-Bold').text('TAX INVOICE', 36, 102);
      doc.fillColor(accentColor).fontSize(10.5).font('Helvetica-Bold')
        .text(`Invoice Number: ${invoice.invoiceId}`, 36, 124)
        .fillColor('#64748b').font('Helvetica').fontSize(9)
        .text(`Invoice Date: ${invDate.toLocaleDateString('en-IN')} | Due Date: ${new Date(invoice.dueDate).toLocaleDateString('en-IN')}`, 36, 137);

      // Client & Billing Info Box
      const clientName = invoice.client?.companyName || 'Valued Client';
      const contactPerson = invoice.client?.contactPerson || 'Authorized Representative';
      const gstin = invoice.client?.gstin || 'Unregistered / B2C';
      const address = invoice.client?.billingAddress || invoice.client?.city || 'Maharashtra, India';
      const phone = invoice.client?.phone || 'N/A';
      const email = invoice.client?.email || 'N/A';

      const boxY = 155;
      doc.rect(36, boxY, 523, 62).fillAndStroke(isMinimal ? '#fafafa' : '#f8fafc', '#e2e8f0');

      doc.fillColor(primaryColor).fontSize(9.5).font('Helvetica-Bold').text('BILLED TO (BUYER):', 46, boxY + 8);
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#1e293b')
        .text(clientName, 46, boxY + 22)
        .font('Helvetica').fontSize(8).fillColor('#475569')
        .text(`Attn: ${contactPerson} | Phone: ${phone}`, 46, boxY + 34)
        .text(`Address: ${address} | GSTIN: ${gstin}`, 46, boxY + 46);

      doc.fillColor(primaryColor).fontSize(9.5).font('Helvetica-Bold').text('SUPPLY & BILLING DETAILS:', 340, boxY + 8);
      doc.font('Helvetica').fontSize(8.5).fillColor('#1e293b')
        .text(`Place of Supply: ${invoice.isInterState ? 'Other State (Inter-State IGST)' : 'Maharashtra (Intra-State CGST+SGST)'}`, 340, boxY + 22, { width: 210 })
        .fillColor('#475569').fontSize(8)
        .text(`Primary SAC: 998313 (IT & Software Services)`, 340, boxY + 36)
        .text(`Status: ${invoice.status}`, 340, boxY + 48);

      // Table Header
      const tableTop = boxY + 72;
      doc.rect(36, tableTop, 523, 22).fill(isMinimal ? '#f3f4f6' : (isCorporate ? '#1e293b' : '#0f172a'));
      doc.fillColor(isMinimal ? '#111827' : '#ffffff').fontSize(8.5).font('Helvetica-Bold')
        .text('#', 42, tableTop + 6)
        .text('Service Description & SAC Code', 62, tableTop + 6)
        .text('Qty', 330, tableTop + 6, { width: 30, align: 'center' })
        .text('Rate (₹)', 370, tableTop + 6, { width: 70, align: 'right' })
        .text('Amount (₹)', 460, tableTop + 6, { width: 90, align: 'right' });

      let currentY = tableTop + 22;
      const items = invoice.items || [];

      items.forEach((item: any, idx: number) => {
        const rowHeight = item.hsnSac ? 28 : 24;
        if (idx % 2 === 1) {
          doc.rect(36, currentY, 523, rowHeight).fill('#f8fafc');
        }

        doc.fillColor('#1e293b').fontSize(8.5).font('Helvetica')
          .text(String(idx + 1), 42, currentY + 6)
          .font('Helvetica-Bold').text(item.description, 62, currentY + 6, { width: 260 });

        if (item.hsnSac) {
          doc.font('Helvetica').fontSize(7.5).fillColor('#64748b').text(`SAC Code: ${item.hsnSac}`, 62, currentY + 16, { width: 260 });
        }

        doc.font('Helvetica').fontSize(8.5).fillColor('#1e293b')
          .text(String(item.quantity || 1), 330, currentY + 6, { width: 30, align: 'center' })
          .text(Number(item.unitPrice || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 370, currentY + 6, { width: 70, align: 'right' })
          .font('Helvetica-Bold')
          .text(Number(item.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 460, currentY + 6, { width: 90, align: 'right' });

        currentY += rowHeight;
      });

      // Bottom Totals & Calculations
      currentY += 8;
      const subtotal = Number(invoice.subtotal || 0);
      const discount = Number(invoice.discount || 0);
      const taxRateNum = Number(invoice.taxRate || 18);
      const cgst = Number(invoice.cgst || 0);
      const sgst = Number(invoice.sgst || 0);
      const igst = Number(invoice.igst || 0);
      const total = Number(invoice.totalAmount || 0);
      const paid = Number(invoice.paidAmount || 0);
      const balance = Number(invoice.balanceAmount || 0);

      const totalsBoxHeight = 130;
      doc.rect(330, currentY, 229, totalsBoxHeight).fillAndStroke('#f8fafc', '#cbd5e1');
      let totY = currentY + 8;
      const drawTotalLine = (label: string, val: number, isBold: boolean = false, color: string = '#0f172a', prefix: string = '₹ ') => {
        doc.fillColor(color)
          .fontSize(isBold ? 9.5 : 8.5)
          .font(isBold ? 'Helvetica-Bold' : 'Helvetica')
          .text(label, 338, totY)
          .text(`${prefix}${val.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 430, totY, { width: 120, align: 'right' });
        totY += 15;
      };

      drawTotalLine('Taxable Value:', subtotal);
      if (discount > 0) drawTotalLine('Discount:', -discount, false, '#dc2626', '- ₹ ');
      if (invoice.isInterState) {
        drawTotalLine(`IGST (${taxRateNum}%):`, igst);
      } else {
        const halfRate = (taxRateNum / 2).toFixed(1).replace('.0', '');
        drawTotalLine(`CGST (${halfRate}%):`, cgst);
        drawTotalLine(`SGST (${halfRate}%):`, sgst);
      }
      doc.rect(338, totY - 1, 213, 1).fill('#94a3b8');
      totY += 4;
      drawTotalLine('Invoice Total:', total, true, accentColor);
      drawTotalLine('Amount Paid:', paid, false, '#16a34a');
      drawTotalLine('Balance Due:', balance, true, balance > 0 ? '#dc2626' : '#16a34a');

      // Bank Details & Scan-to-Pay UPI Block on Left
      doc.rect(36, currentY, 285, totalsBoxHeight).fillAndStroke('#ffffff', '#e2e8f0');
      doc.fillColor(primaryColor).fontSize(9).font('Helvetica-Bold').text('PAYMENT & BANKING DETAILS:', 46, currentY + 8);
      doc.font('Helvetica').fontSize(8).fillColor('#334155')
        .text(`Account Name: ${brand.bankAccountName || brand.name}`, 46, currentY + 22)
        .text(`Bank: ${brand.bankName} | Branch: ${brand.bankBranch}`, 46, currentY + 35)
        .text(`Account Number: ${brand.bankAccount}`, 46, currentY + 48)
        .text(`IFSC Code: ${brand.bankIfsc}`, 46, currentY + 61)
        .text(`UPI Virtual ID: ${brand.upiId}`, 46, currentY + 74)
        .fillColor('#0284c7').font('Helvetica-Bold')
        .text(`PAN: ${brand.pan} | GSTIN: ${brand.gstin}`, 46, currentY + 89)
        .fillColor('#64748b').font('Helvetica').fontSize(7.5)
        .text(`Scan UPI ID or transfer directly. Quote ${invoice.invoiceId} in remarks.`, 46, currentY + 104);

      // Amount in Words
      currentY += totalsBoxHeight + 8;
      const amountInWords = numberToIndianWords(total);
      doc.rect(36, currentY, 523, 20).fill('#f1f5f9');
      doc.fillColor(primaryColor).fontSize(8).font('Helvetica-Bold').text('Amount in Words:', 44, currentY + 5);
      doc.font('Helvetica').fontSize(8).fillColor('#1e293b').text(amountInWords, 125, currentY + 5, { width: 425 });

      // Notes & Terms
      currentY += 28;
      if (invoice.notes) {
        doc.fillColor(primaryColor).fontSize(8.5).font('Helvetica-Bold').text('Notes & Remarks:', 36, currentY);
        doc.fillColor('#475569').fontSize(7.5).font('Helvetica').text(invoice.notes, 36, currentY + 11, { width: 523 });
        currentY += 24;
      }

      if (invoice.terms) {
        doc.fillColor(primaryColor).fontSize(8.5).font('Helvetica-Bold').text('Terms & Conditions:', 36, currentY);
        doc.fillColor('#475569').fontSize(7.5).font('Helvetica').text(invoice.terms, 36, currentY + 11, { width: 523, lineGap: 1.5 });
      }

      // Signatures
      const sigY = 720;
      doc.rect(36, sigY - 5, 230, 48).fillAndStroke('#ffffff', '#e2e8f0');
      doc.fillColor(primaryColor).fontSize(8.5).font('Helvetica-Bold').text(`For ${brand.name}`, 44, sigY);
      doc.font('Helvetica').fontSize(7.5).fillColor('#64748b')
        .text(brand.authorizedPersonName || 'Authorized Signatory', 44, sigY + 12)
        .text('Finance & Accounts Department', 44, sigY + 24);
      renderSignatoryVisuals(doc, brand, 36, sigY - 3);

      doc.rect(329, sigY - 5, 230, 48).fillAndStroke('#ffffff', '#e2e8f0');
      doc.fillColor(primaryColor).fontSize(8.5).font('Helvetica-Bold').text('Digital Tax Invoice Verification', 337, sigY);
      doc.font('Helvetica').fontSize(7.5).fillColor('#64748b')
        .text(`Certified under Section 31 of CGST Act, 2017`, 337, sigY + 14)
        .text(`Generated electronically by CodesSeven CRM`, 337, sigY + 26);

      // Running Footers
      const totalPages = doc.bufferedPageRange().count;
      for (let i = 0; i < totalPages; i++) {
        doc.switchToPage(i);
        doc.rect(36, 780, 523, 0.5).fill('#e2e8f0');
        doc.fillColor('#94a3b8').fontSize(7).font('Helvetica')
          .text(`CodesSeven Technologies GST Billing Platform | Ref: ${invoice.invoiceId}`, 36, 786)
          .text(`Page ${i + 1} of ${totalPages}`, 36, 786, { align: 'right', width: 523 });
      }

      doc.end();
      stream.on('finish', () => resolve(filename));
      stream.on('error', reject);
    });
  }

  /**
   * Generate Credit Note / Debit Note PDF
   */
  static async generateAdjustmentNotePDF(adjustment: any, brand: CompanyBrandInfo = DEFAULT_BRAND): Promise<string> {
    const filename = `${adjustment.noteNumber}.pdf`;
    const outputPath = path.join(STORAGE_DIR, filename);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 36, size: 'A4', bufferPages: true });
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      const isCreditNote = adjustment.noteType === 'CREDIT_NOTE';
      const title = isCreditNote ? 'GST CREDIT NOTE' : 'GST DEBIT NOTE';
      const bannerColor = isCreditNote ? '#991b1b' : '#0369a1'; // Deep red for credit note, deep blue for debit note

      // Header Banner
      doc.rect(0, 0, 595.28, 85).fill('#0f172a');
      doc.rect(0, 83, 595.28, 2).fill(bannerColor);

      const logoPath = getLogoPath(brand);
      if (logoPath) {
        try {
          doc.image(logoPath, 36, 16, { width: 135 });
        } catch (e) {
          doc.fillColor('#ffffff').fontSize(19).font('Helvetica-Bold').text(brand.name, 36, 22);
        }
      } else {
        doc.fillColor('#ffffff').fontSize(19).font('Helvetica-Bold').text(brand.name, 36, 22);
      }

      doc.fillColor('#00d2ff').fontSize(8.5).font('Helvetica').text(brand.tagline, 36, 56);
      doc.fillColor('#94a3b8').fontSize(8).font('Helvetica')
        .text(`Email: ${brand.email}`, 350, 18, { align: 'right' })
        .text(`GSTIN: ${brand.gstin} | PAN: ${brand.pan}`, 350, 30, { align: 'right' })
        .text(`${brand.address}`, 350, 42, { align: 'right' });

      // Title
      doc.moveDown(3);
      doc.fillColor('#0f172a').fontSize(18).font('Helvetica-Bold').text(title, 36, 102);
      doc.fillColor(bannerColor).fontSize(10.5).font('Helvetica-Bold')
        .text(`Note Number: ${adjustment.noteNumber}`, 36, 124)
        .fillColor('#64748b').font('Helvetica').fontSize(9)
        .text(`Date of Issue: ${new Date(adjustment.createdAt).toLocaleDateString('en-IN')}`, 36, 137);

      // Metadata Box
      const clientName = adjustment.client?.companyName || 'Valued Client';
      const originalInvoiceId = adjustment.invoice?.invoiceId || 'N/A';
      const originalDate = adjustment.invoice?.invoiceDate ? new Date(adjustment.invoice.invoiceDate).toLocaleDateString('en-IN') : 'N/A';

      const boxY = 155;
      doc.rect(36, boxY, 523, 62).fillAndStroke('#f8fafc', '#e2e8f0');

      doc.fillColor('#0f172a').fontSize(9.5).font('Helvetica-Bold').text('ISSUED TO:', 46, boxY + 8);
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#1e293b').text(clientName, 46, boxY + 22);
      doc.font('Helvetica').fontSize(8).fillColor('#475569')
        .text(`Client ID: ${adjustment.client?.clientId || 'N/A'} | GSTIN: ${adjustment.client?.gstin || 'Unregistered'}`, 46, boxY + 34)
        .text(`Address: ${adjustment.client?.billingAddress || adjustment.client?.city || 'India'}`, 46, boxY + 46);

      doc.fillColor('#0f172a').fontSize(9.5).font('Helvetica-Bold').text('ORIGINAL INVOICE REFERENCE:', 340, boxY + 8);
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#1e293b')
        .text(`Original Invoice #: ${originalInvoiceId}`, 340, boxY + 22)
        .font('Helvetica').fontSize(8).fillColor('#475569')
        .text(`Original Invoice Date: ${originalDate}`, 340, boxY + 36)
        .text(`Adjustment Nature: ${adjustment.reason || 'Commercial Adjustment'}`, 340, boxY + 48);

      // Adjustment Line Table
      const tableTop = boxY + 75;
      doc.rect(36, tableTop, 523, 22).fill(bannerColor);
      doc.fillColor('#ffffff').fontSize(8.5).font('Helvetica-Bold')
        .text('Adjustment Scope & Reason', 46, tableTop + 6)
        .text('Taxable Amount (₹)', 340, tableTop + 6, { width: 100, align: 'right' })
        .text('Adjustment Total (₹)', 450, tableTop + 6, { width: 100, align: 'right' });

      doc.rect(36, tableTop + 22, 523, 36).fill('#ffffff');
      doc.fillColor('#1e293b').fontSize(9).font('Helvetica-Bold')
        .text(adjustment.reason, 46, tableTop + 30)
        .font('Helvetica').fontSize(8).fillColor('#64748b')
        .text(adjustment.notes || `Tax adjustment under GST rules for Invoice ${originalInvoiceId}`, 46, tableTop + 42);

      doc.fillColor('#1e293b').fontSize(9).font('Helvetica')
        .text(Number(adjustment.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 340, tableTop + 30, { width: 100, align: 'right' })
        .font('Helvetica-Bold')
        .text(Number(adjustment.totalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 450, tableTop + 30, { width: 100, align: 'right' });

      // Breakdown Box
      const breakY = tableTop + 68;
      doc.rect(340, breakY, 219, 85).fillAndStroke('#f8fafc', '#cbd5e1');
      let bY = breakY + 8;
      const drawBLine = (lbl: string, amt: number, isB: boolean = false) => {
        doc.fillColor(isB ? '#0f172a' : '#475569')
          .fontSize(isB ? 9.5 : 8.5)
          .font(isB ? 'Helvetica-Bold' : 'Helvetica')
          .text(lbl, 348, bY)
          .text(`₹ ${amt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 440, bY, { width: 110, align: 'right' });
        bY += 16;
      };

      drawBLine('Taxable Adjustment:', adjustment.amount);
      if (adjustment.igst > 0) {
        drawBLine(`IGST (${adjustment.taxRate}%):`, adjustment.igst);
      } else {
        const hRate = (adjustment.taxRate / 2).toFixed(1).replace('.0', '');
        drawBLine(`CGST (${hRate}%):`, adjustment.cgst);
        drawBLine(`SGST (${hRate}%):`, adjustment.sgst);
      }
      doc.rect(348, bY - 2, 203, 1).fill('#94a3b8');
      bY += 3;
      drawBLine('Net Adjustment Total:', adjustment.totalAmount, true);

      // Amount in words
      const wordsY = breakY + 95;
      doc.rect(36, wordsY, 523, 22).fill('#f1f5f9');
      doc.fillColor('#0f172a').fontSize(8).font('Helvetica-Bold').text('Amount in Words:', 44, wordsY + 6);
      doc.font('Helvetica').fontSize(8).fillColor('#1e293b').text(numberToIndianWords(adjustment.totalAmount), 130, wordsY + 6, { width: 420 });

      // Signature
      const sigY = 720;
      doc.rect(36, sigY - 5, 230, 48).fillAndStroke('#ffffff', '#e2e8f0');
      doc.fillColor('#0f172a').fontSize(8.5).font('Helvetica-Bold').text(`For ${brand.name}`, 44, sigY);
      doc.font('Helvetica').fontSize(7.5).fillColor('#64748b')
        .text(brand.authorizedPersonName || 'Authorized Signatory', 44, sigY + 12)
        .text('Finance & Accounts Division', 44, sigY + 24);
      renderSignatoryVisuals(doc, brand, 36, sigY - 3);

      doc.rect(329, sigY - 5, 230, 48).fillAndStroke('#ffffff', '#e2e8f0');
      doc.fillColor('#0f172a').fontSize(8.5).font('Helvetica-Bold').text('GST Compliance Declaration', 337, sigY);
      doc.font('Helvetica').fontSize(7.5).fillColor('#64748b')
        .text(`Issued pursuant to Section 34 of CGST Act, 2017`, 337, sigY + 14)
        .text(`Adjustment linked to Original Tax Invoice ${originalInvoiceId}`, 337, sigY + 26);

      // Footer
      doc.rect(36, 780, 523, 0.5).fill('#e2e8f0');
      doc.fillColor('#94a3b8').fontSize(7).font('Helvetica')
        .text(`CodesSeven Technologies | ${adjustment.noteNumber} | Page 1 of 1`, 36, 786);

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
      const logoPath = getLogoPath(brand);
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
      if (brand.stampPath && fs.existsSync(brand.stampPath)) {
        try {
          doc.image(brand.stampPath, contentWidth - 78, stampY + 1, { fit: [44, 42] });
        } catch {
          // ignore
        }
      }
      if (brand.signaturePath && fs.existsSync(brand.signaturePath)) {
        try {
          doc.image(brand.signaturePath, contentWidth - 150, stampY + 6, { fit: [64, 34] });
        } catch {
          // ignore
        }
      }
      if (!brand.stampPath) {
        doc.rect(contentWidth - 80, stampY + 2, 100, 38).stroke('#1575f7');
        doc.fillColor('#1575f7').fontSize(7).font('Helvetica-Bold')
          .text(brand.name.toUpperCase().slice(0, 18), contentWidth - 75, stampY + 7, { width: 90, align: 'center' })
          .fontSize(6).font('Helvetica')
          .text('VERIFIED MASTER AUDIT', contentWidth - 75, stampY + 17, { width: 90, align: 'center' })
          .text(brand.authorizedPersonName || 'AUTHORIZED SIGNATORY', contentWidth - 75, stampY + 26, { width: 90, align: 'center' });
      }

      doc.end();
      stream.on('finish', () => resolve(filename));
      stream.on('error', reject);
    });
  }

  /**
   * Generate Official Payment Receipt PDF (CS-PAY-2026-XXXXXX)
   */
  static async generatePaymentReceiptPDF(
    payment: any,
    brand: CompanyBrandInfo = DEFAULT_BRAND
  ): Promise<string> {
    const filename = `Receipt-${payment.paymentId}.pdf`;
    const outputPath = path.join(STORAGE_DIR, filename);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 36, size: 'A4', bufferPages: true });
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      const primaryColor = '#0f172a';
      const accentColor = '#0284c7';
      const emeraldColor = '#059669';

      // Top Brand Header Banner
      doc.rect(0, 0, 595.28, 90).fill(primaryColor);

      const logoPath = getLogoPath(brand);
      let textStartX = 36;
      if (logoPath) {
        try {
          doc.rect(36, 18, 52, 52).fill('#ffffff');
          doc.image(logoPath, 39, 21, { width: 46, height: 46 });
          textStartX = 100;
        } catch {
          // Ignore missing/invalid logo safely
        }
      }

      doc
        .fillColor('#ffffff')
        .fontSize(17)
        .font('Helvetica-Bold')
        .text(brand.name, textStartX, 20);
      doc
        .fillColor('#38bdf8')
        .fontSize(8.5)
        .font('Helvetica')
        .text(brand.tagline, textStartX, 41);
      doc
        .fillColor('#cbd5e1')
        .fontSize(7.5)
        .text(`${brand.address} | GSTIN: ${brand.gstin} | PAN: ${brand.pan}`, textStartX, 55)
        .text(`${brand.email} | ${brand.phone} | ${brand.website}`, textStartX, 67);

      // Right Receipt Badge
      doc
        .fillColor('#38bdf8')
        .fontSize(13)
        .font('Helvetica-Bold')
        .text('PAYMENT RECEIPT', 360, 22, { width: 199, align: 'right' });
      doc
        .fillColor('#ffffff')
        .fontSize(10)
        .font('Helvetica-Bold')
        .text(payment.paymentId, 360, 41, { width: 199, align: 'right' });
      doc
        .fillColor('#cbd5e1')
        .fontSize(8)
        .font('Helvetica')
        .text(
          `Date: ${new Date(payment.paymentDate).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })}`,
          360,
          57,
          { width: 199, align: 'right' }
        )
        .text(`Status: ${String(payment.status || 'PENDING_VERIFICATION').replace(/_/g, ' ')}`, 360, 69, {
          width: 199,
          align: 'right',
        });

      let y = 108;

      // Received From (Client) & Related Invoice Side-by-Side Cards
      doc.rect(36, y, 255, 92).fillAndStroke('#f8fafc', '#cbd5e1');
      doc
        .fillColor(accentColor)
        .fontSize(8)
        .font('Helvetica-Bold')
        .text('RECEIVED FROM (CLIENT)', 46, y + 8);
      doc
        .fillColor(primaryColor)
        .fontSize(10)
        .font('Helvetica-Bold')
        .text(payment.client?.companyName || 'N/A', 46, y + 22, { width: 235 });
      doc
        .fillColor('#475569')
        .fontSize(8)
        .font('Helvetica')
        .text(
          `Contact: ${payment.client?.contactPerson || 'N/A'} | ID: ${payment.client?.clientId || 'N/A'}`,
          46,
          y + 38,
          { width: 235 }
        )
        .text(`GSTIN: ${payment.client?.gstin || 'Unregistered'}`, 46, y + 51, { width: 235 })
        .text(
          payment.client?.billingAddress ||
            [payment.client?.city, payment.client?.state].filter(Boolean).join(', ') ||
            'India',
          46,
          y + 64,
          { width: 235 }
        );

      doc.rect(304, y, 255, 92).fillAndStroke('#f8fafc', '#cbd5e1');
      doc
        .fillColor(accentColor)
        .fontSize(8)
        .font('Helvetica-Bold')
        .text('INVOICE & TRANSACTION DETAILS', 314, y + 8);
      doc
        .fillColor(primaryColor)
        .fontSize(9.5)
        .font('Helvetica-Bold')
        .text(`Invoice #: ${payment.invoice?.invoiceId || 'N/A'}`, 314, y + 22, { width: 235 });
      doc
        .fillColor('#475569')
        .fontSize(8)
        .font('Helvetica')
        .text(
          `Invoice Date: ${
            payment.invoice?.invoiceDate
              ? new Date(payment.invoice.invoiceDate).toLocaleDateString('en-IN')
              : 'N/A'
          }`,
          314,
          y + 37,
          { width: 235 }
        )
        .text(`Method: ${String(payment.method || 'BANK_TRANSFER').replace(/_/g, ' ')}`, 314, y + 50, {
          width: 235,
        })
        .text(`Bank UTR: ${payment.utrNumber || 'Not Provided'}`, 314, y + 63, { width: 235 })
        .text(`Ref #: ${payment.referenceNumber || '—'}`, 314, y + 76, { width: 235 });

      y += 110;

      // Prominent Amount Received Highlight Box
      doc.rect(36, y, 523, 58).fillAndStroke('#ecfdf5', '#6ee7b7');
      doc
        .fillColor('#065f46')
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .text('AMOUNT RECEIVED', 48, y + 10);
      doc
        .fillColor(emeraldColor)
        .fontSize(20)
        .font('Helvetica-Bold')
        .text(
          `INR ${Number(payment.amount || 0).toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`,
          48,
          y + 24
        );
      doc
        .fillColor('#065f46')
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .text('Amount in Words:', 260, y + 12, { width: 288, align: 'right' });
      doc
        .fillColor('#064e3b')
        .fontSize(8.5)
        .font('Helvetica')
        .text(numberToIndianWords(Number(payment.amount || 0)), 240, y + 26, {
          width: 308,
          align: 'right',
        });

      y += 74;

      // Balance Breakdown Table
      doc.rect(36, y, 523, 22).fill(primaryColor);
      doc
        .fillColor('#ffffff')
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .text('SETTLEMENT & BALANCE RECONCILIATION SUMMARY', 46, y + 6);
      y += 22;

      const rows = [
        [
          'Original Invoice Total',
          `INR ${Number(payment.invoice?.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
        ],
        [
          'Previous Outstanding Balance (Before This Receipt)',
          `INR ${Number(payment.previousOutstanding ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
        ],
        [
          'Amount Received Under This Receipt',
          `- INR ${Number(payment.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
        ],
        [
          'Remaining Outstanding Balance',
          `INR ${Number(payment.remainingBalance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
        ],
      ];

      rows.forEach(([label, val], idx) => {
        const isLast = idx === rows.length - 1;
        doc.rect(36, y, 523, 22).fillAndStroke(isLast ? '#f1f5f9' : '#ffffff', '#e2e8f0');
        doc
          .fillColor(isLast ? primaryColor : '#334155')
          .fontSize(8.5)
          .font(isLast ? 'Helvetica-Bold' : 'Helvetica')
          .text(label, 46, y + 6)
          .fillColor(isLast && Number(payment.remainingBalance || 0) > 0 ? '#dc2626' : idx === 2 ? emeraldColor : primaryColor)
          .font(isLast || idx === 2 ? 'Helvetica-Bold' : 'Helvetica')
          .text(val, 360, y + 6, { width: 189, align: 'right' });
        y += 22;
      });

      y += 16;

      // Verification & Reconciliation Details Box
      doc.rect(36, y, 523, 76).fillAndStroke('#f8fafc', '#cbd5e1');
      doc
        .fillColor(primaryColor)
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .text('VERIFICATION & RECONCILIATION LOG', 46, y + 8);
      doc
        .fillColor('#334155')
        .fontSize(8)
        .font('Helvetica')
        .text(
          `Verification Status: ${String(payment.status || 'PENDING_VERIFICATION').replace(/_/g, ' ')}`,
          46,
          y + 23
        )
        .text(`Recorded By: ${payment.recordedBy?.name || 'System'}`, 46, y + 36)
        .text(
          `Reconciled By: ${
            payment.reconciledBy?.name
              ? `${payment.reconciledBy.name} (${
                  payment.reconciledAt
                    ? new Date(payment.reconciledAt).toLocaleDateString('en-IN')
                    : ''
                })`
              : 'Pending Bank Verification'
          }`,
          46,
          y + 49
        );

      if (payment.reconciliationRemarks || payment.notes) {
        doc
          .fillColor('#475569')
          .fontSize(7.5)
          .text(
            `Notes: ${(payment.reconciliationRemarks || payment.notes || '').slice(0, 140)}`,
            290,
            y + 23,
            { width: 258 }
          );
      }

      y += 98;

      // Footer
      doc
        .fillColor('#64748b')
        .fontSize(7.5)
        .font('Helvetica')
        .text(
          'This is an official computer-generated Payment Receipt issued by CodesSeven Technologies CRM.',
          36,
          y,
          { align: 'center', width: 523 }
        )
        .text(`Generated Timestamp: ${new Date().toISOString()}`, 36, y + 12, {
          align: 'center',
          width: 523,
        });

      doc.end();
      stream.on('finish', () => resolve(filename));
      stream.on('error', reject);
    });
  }

  /**
   * Generate private RBAC-protected Project Summary Report PDF as an in-memory Buffer
   */
  static async generateProjectReportPDF(reportData: {
    project: any;
    metrics: {
      overallProgress: number;
      milestonesTotal: number;
      milestonesCompleted: number;
      milestonesOverdue: number;
      tasksTotal: number;
      tasksCompleted: number;
      tasksPending: number;
      tasksOverdue: number;
      estimatedBudget: number;
      actualExpenses: number;
      paymentsReceived: number;
      outstandingAmount: number;
      remainingBudget: number;
      budgetUtilizationPercent: number;
    };
    employeePerformance: Array<{
      name: string;
      employeeId?: string;
      projectRole: string;
      assignedTasks: number;
      completedTasks: number;
      pendingTasks: number;
      overdueTasks: number;
      completionRate: number;
    }>;
    milestones: any[];
    pendingAndOverdueTasks: any[];
    generatedBy: string;
  }, brand: CompanyBrandInfo = DEFAULT_BRAND): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 36, size: 'A4', bufferPages: true });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const fmtINR = (amt: number) =>
        `Rs. ${Number(amt || 0).toLocaleString('en-IN', {
          minimumFractionDigits: 0,
          maximumFractionDigits: 2,
        })}`;
      const fmtDate = (d?: string | Date | null) =>
        d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Not Set';

      const { project, metrics, employeePerformance, milestones, pendingAndOverdueTasks, generatedBy } = reportData;

      // Top Header Banner
      doc.rect(0, 0, 595.28, 78).fill('#0f172a');
      doc.rect(0, 76, 595.28, 2.5).fill('#0284c7');

      const logoPath = getLogoPath(brand);
      if (logoPath) {
        try {
          doc.image(logoPath, 36, 15, { width: 120 });
        } catch {
          doc.fillColor('#ffffff').fontSize(17).font('Helvetica-Bold').text(brand.name, 36, 20);
        }
      } else {
        doc.fillColor('#ffffff').fontSize(17).font('Helvetica-Bold').text(brand.name, 36, 20);
      }

      doc
        .fillColor('#ffffff')
        .fontSize(13)
        .font('Helvetica-Bold')
        .text('PROJECT DELIVERY & PERFORMANCE REPORT', 200, 18, { align: 'right', width: 359 })
        .fontSize(8.5)
        .font('Helvetica')
        .fillColor('#94a3b8')
        .text(`${project.projectId}  |  Generated: ${fmtDate(new Date())}`, 200, 38, {
          align: 'right',
          width: 359,
        })
        .text(`Generated By: ${generatedBy}`, 200, 52, { align: 'right', width: 359 });

      let y = 94;

      // Project & Client Info Cards
      doc.rect(36, y, 260, 74).fillAndStroke('#f8fafc', '#e2e8f0');
      doc.fillColor('#0f172a').fontSize(9).font('Helvetica-Bold').text(project.title || 'Project', 44, y + 8, { width: 244 });
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#475569')
        .text(`Project ID: ${project.projectId}  |  Status: ${String(project.status).replace(/_/g, ' ')}`, 44, y + 25)
        .text(`Project Manager: ${project.manager?.name || 'Unassigned'}`, 44, y + 38)
        .text(`Timeline: ${fmtDate(project.startDate)} to ${fmtDate(project.targetEndDate)}`, 44, y + 51);

      doc.rect(305, y, 254, 74).fillAndStroke('#f8fafc', '#e2e8f0');
      doc.fillColor('#0f172a').fontSize(9).font('Helvetica-Bold').text('CLIENT INFORMATION', 313, y + 8);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#475569')
        .text(`Company: ${project.client?.companyName || '-'}`, 313, y + 25, { width: 238 })
        .text(`Contact: ${project.client?.contactPerson || '-'}`, 313, y + 38, { width: 238 })
        .text(`Phone: ${project.client?.phone || '-'}`, 313, y + 51, { width: 238 });

      y += 88;

      // KPI Strip
      const kpis = [
        { label: 'OVERALL PROGRESS', val: `${metrics.overallProgress}%`, sub: `${metrics.milestonesCompleted}/${metrics.milestonesTotal} milestones` },
        { label: 'TASKS COMPLETED', val: `${metrics.tasksCompleted}/${metrics.tasksTotal}`, sub: `${metrics.tasksOverdue} overdue` },
        { label: 'ESTIMATED BUDGET', val: fmtINR(metrics.estimatedBudget), sub: `Utilization: ${metrics.budgetUtilizationPercent}%` },
        { label: 'PAYMENTS RECEIVED', val: fmtINR(metrics.paymentsReceived), sub: `Due: ${fmtINR(metrics.outstandingAmount)}` },
      ];
      const cardW = 124;
      kpis.forEach((k, idx) => {
        const cx = 36 + idx * (cardW + 9);
        doc.rect(cx, y, cardW, 48).fillAndStroke('#ffffff', '#cbd5e1');
        doc.fillColor('#64748b').fontSize(6.5).font('Helvetica-Bold').text(k.label, cx + 8, y + 7);
        doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text(k.val, cx + 8, y + 18, { width: cardW - 14 });
        doc.fillColor('#475569').fontSize(7).font('Helvetica').text(k.sub, cx + 8, y + 34, { width: cardW - 14 });
      });

      y += 64;

      const ensurePage = (neededHeight: number) => {
        if (y + neededHeight > 750) {
          doc.addPage();
          y = 42;
        }
      };

      // Budget Breakdown Section
      ensurePage(75);
      doc.fillColor('#0f172a').fontSize(10).font('Helvetica-Bold').text('BUDGET & FINANCIAL UTILIZATION', 36, y);
      y += 16;
      doc.rect(36, y, 523, 36).fillAndStroke('#f8fafc', '#e2e8f0');
      doc
        .fontSize(8)
        .font('Helvetica')
        .fillColor('#334155')
        .text(`Estimated Budget: ${fmtINR(metrics.estimatedBudget)}`, 44, y + 8)
        .text(`Actual Expenses: ${fmtINR(metrics.actualExpenses)}`, 215, y + 8)
        .text(`Remaining Budget: ${fmtINR(metrics.remainingBudget)}`, 390, y + 8)
        .text(`Invoiced Payments Received: ${fmtINR(metrics.paymentsReceived)}`, 44, y + 22)
        .text(`Outstanding Balance: ${fmtINR(metrics.outstandingAmount)}`, 215, y + 22)
        .text(`Utilization: ${metrics.budgetUtilizationPercent}%`, 390, y + 22);
      y += 50;

      // Milestones Table
      ensurePage(80);
      doc.fillColor('#0f172a').fontSize(10).font('Helvetica-Bold').text(`PROJECT MILESTONES (${milestones.length})`, 36, y);
      y += 15;
      doc.rect(36, y, 523, 18).fill('#0f172a');
      doc
        .fillColor('#ffffff')
        .fontSize(7.5)
        .font('Helvetica-Bold')
        .text('MILESTONE', 42, y + 5)
        .text('DATES', 245, y + 5)
        .text('STATUS', 375, y + 5)
        .text('PROGRESS', 465, y + 5);
      y += 18;

      if (milestones.length === 0) {
        doc.rect(36, y, 523, 20).fillAndStroke('#ffffff', '#e2e8f0');
        doc.fillColor('#64748b').fontSize(8).font('Helvetica').text('No milestones configured for this project.', 42, y + 6);
        y += 24;
      } else {
        for (const m of milestones) {
          ensurePage(24);
          doc.rect(36, y, 523, 20).fillAndStroke('#ffffff', '#e2e8f0');
          doc
            .fillColor('#0f172a')
            .fontSize(7.8)
            .font('Helvetica-Bold')
            .text((m.title || '-').slice(0, 42), 42, y + 6, { width: 198 });
          doc
            .font('Helvetica')
            .fillColor('#475569')
            .text(`${fmtDate(m.startDate)} - ${fmtDate(m.dueDate)}`, 245, y + 6, { width: 125 })
            .text(String(m.status || 'PENDING').replace(/_/g, ' '), 375, y + 6, { width: 82 })
            .text(`${m.progressPercent ?? (m.status === 'COMPLETED' ? 100 : 0)}%`, 465, y + 6);
          y += 20;
        }
      }
      y += 14;

      // Employee-wise Performance Table
      ensurePage(80);
      doc.fillColor('#0f172a').fontSize(10).font('Helvetica-Bold').text(`TEAM & EMPLOYEE PERFORMANCE (${employeePerformance.length})`, 36, y);
      y += 15;
      doc.rect(36, y, 523, 18).fill('#0f172a');
      doc
        .fillColor('#ffffff')
        .fontSize(7.5)
        .font('Helvetica-Bold')
        .text('EMPLOYEE', 42, y + 5)
        .text('PROJECT ROLE', 200, y + 5)
        .text('ASSIGNED', 320, y + 5)
        .text('COMPLETED', 385, y + 5)
        .text('OVERDUE', 450, y + 5)
        .text('RATE', 510, y + 5);
      y += 18;

      if (employeePerformance.length === 0) {
        doc.rect(36, y, 523, 20).fillAndStroke('#ffffff', '#e2e8f0');
        doc.fillColor('#64748b').fontSize(8).font('Helvetica').text('No team members recorded yet.', 42, y + 6);
        y += 24;
      } else {
        for (const emp of employeePerformance) {
          ensurePage(24);
          doc.rect(36, y, 523, 20).fillAndStroke('#ffffff', '#e2e8f0');
          doc
            .fillColor('#0f172a')
            .fontSize(7.8)
            .font('Helvetica-Bold')
            .text(`${emp.name}${emp.employeeId ? ` (${emp.employeeId})` : ''}`.slice(0, 32), 42, y + 6, { width: 152 });
          doc
            .font('Helvetica')
            .fillColor('#475569')
            .text((emp.projectRole || 'Team Member').slice(0, 22), 200, y + 6, { width: 115 })
            .text(String(emp.assignedTasks), 320, y + 6)
            .text(String(emp.completedTasks), 385, y + 6)
            .fillColor(emp.overdueTasks > 0 ? '#dc2626' : '#475569')
            .text(String(emp.overdueTasks), 450, y + 6)
            .fillColor('#0f172a')
            .text(`${emp.completionRate}%`, 510, y + 6);
          y += 20;
        }
      }
      y += 14;

      // Pending / Overdue Deliverables
      if (pendingAndOverdueTasks.length > 0) {
        ensurePage(70);
        doc.fillColor('#0f172a').fontSize(10).font('Helvetica-Bold').text(`PENDING & OVERDUE DELIVERABLES (${pendingAndOverdueTasks.length})`, 36, y);
        y += 15;
        doc.rect(36, y, 523, 18).fill('#0f172a');
        doc
          .fillColor('#ffffff')
          .fontSize(7.5)
          .font('Helvetica-Bold')
          .text('TASK', 42, y + 5)
          .text('PRIORITY', 270, y + 5)
          .text('DUE DATE', 350, y + 5)
          .text('STATUS', 450, y + 5);
        y += 18;
        for (const t of pendingAndOverdueTasks.slice(0, 20)) {
          ensurePage(22);
          doc.rect(36, y, 523, 20).fillAndStroke('#ffffff', '#e2e8f0');
          doc
            .fillColor('#0f172a')
            .fontSize(7.8)
            .font('Helvetica')
            .text(`${t.taskId || ''} ${t.title || ''}`.slice(0, 44), 42, y + 6, { width: 222 })
            .text(String(t.priority || 'MEDIUM'), 270, y + 6)
            .fillColor(t.isOverdue ? '#dc2626' : '#475569')
            .text(fmtDate(t.dueDate), 350, y + 6)
            .text(String(t.status || 'TODO').replace(/_/g, ' '), 450, y + 6);
          y += 20;
        }
      }

      const pageCount = doc.bufferedPageRange().count;
      for (let i = 0; i < pageCount; i++) {
        doc.switchToPage(i);
        doc.rect(36, 780, 523, 0.5).fill('#e2e8f0');
        doc
          .fillColor('#94a3b8')
          .fontSize(7)
          .font('Helvetica')
          .text(`CodesSeven Technologies CRM | Project Delivery Report: ${project.projectId}`, 36, 786)
          .text(`Page ${i + 1} of ${pageCount}`, 36, 786, { align: 'right', width: 523 });
      }

      doc.end();
    });
  }

  /**
   * Generate RBAC-protected System Audit Logs PDF Report as an in-memory Buffer
   */
  static async generateAuditLogsReportPDF(payload: {
    logs: Array<{
      createdAt: Date | string;
      operator: string;
      employeeId?: string;
      role?: string;
      action: string;
      entity: string;
      entityId?: string | null;
      ipAddress?: string | null;
      deviceSummary?: string;
      snapshotSummary?: string;
    }>;
    filterSummary: string;
    dateRangeLabel: string;
    generatedBy: string;
  }, brand: CompanyBrandInfo = DEFAULT_BRAND): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 32, size: 'A4', layout: 'landscape', bufferPages: true });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header Banner (Landscape A4 width ~841.89)
      doc.rect(0, 0, 841.89, 72).fill('#0f172a');
      doc.rect(0, 70, 841.89, 2).fill('#0284c7');

      const logoPath = getLogoPath(brand);
      if (logoPath) {
        try {
          doc.image(logoPath, 32, 14, { width: 110 });
        } catch {
          doc.fillColor('#ffffff').fontSize(16).font('Helvetica-Bold').text(brand.name, 32, 20);
        }
      } else {
        doc.fillColor('#ffffff').fontSize(16).font('Helvetica-Bold').text(brand.name, 32, 20);
      }

      doc
        .fillColor('#ffffff')
        .fontSize(13)
        .font('Helvetica-Bold')
        .text('SYSTEM AUDIT TRAIL & SECURITY LOGS REPORT', 250, 16, { align: 'right', width: 559 })
        .fontSize(8)
        .font('Helvetica')
        .fillColor('#94a3b8')
        .text(`Generated: ${new Date().toLocaleString('en-IN')}  |  Exported By: ${payload.generatedBy}`, 250, 35, {
          align: 'right',
          width: 559,
        })
        .text(`Records Included: ${payload.logs.length}`, 250, 48, { align: 'right', width: 559 });

      let y = 84;
      doc.rect(32, y, 777, 34).fillAndStroke('#f8fafc', '#cbd5e1');
      doc
        .fillColor('#0f172a')
        .fontSize(8)
        .font('Helvetica-Bold')
        .text(`Date Range: `, 40, y + 7, { continued: true })
        .font('Helvetica')
        .fillColor('#334155')
        .text(payload.dateRangeLabel);
      doc
        .fillColor('#0f172a')
        .font('Helvetica-Bold')
        .text(`Applied Filters: `, 40, y + 19, { continued: true })
        .font('Helvetica')
        .fillColor('#334155')
        .text(payload.filterSummary.slice(0, 160), { width: 700 });

      y += 44;

      const drawHeader = () => {
        doc.rect(32, y, 777, 18).fill('#0f172a');
        doc
          .fillColor('#ffffff')
          .fontSize(7.2)
          .font('Helvetica-Bold')
          .text('TIMESTAMP', 38, y + 5)
          .text('OPERATOR / EMP ID', 142, y + 5)
          .text('ROLE', 270, y + 5)
          .text('ACTION', 340, y + 5)
          .text('MODULE / RECORD', 435, y + 5)
          .text('IP / DEVICE', 565, y + 5)
          .text('EVENT SNAPSHOT', 680, y + 5);
        y += 18;
      };

      drawHeader();

      if (payload.logs.length === 0) {
        doc.rect(32, y, 777, 24).fillAndStroke('#ffffff', '#e2e8f0');
        doc.fillColor('#64748b').fontSize(8).font('Helvetica').text('No audit log records match the selected filters.', 40, y + 8);
      } else {
        for (const item of payload.logs) {
          if (y > 540) {
            doc.addPage();
            y = 36;
            drawHeader();
          }
          doc.rect(32, y, 777, 22).fillAndStroke('#ffffff', '#e2e8f0');
          doc
            .fillColor('#334155')
            .fontSize(6.8)
            .font('Helvetica')
            .text(new Date(item.createdAt).toLocaleString('en-IN'), 38, y + 7, { width: 100 })
            .font('Helvetica-Bold')
            .fillColor('#0f172a')
            .text(`${item.operator}${item.employeeId ? ` (${item.employeeId})` : ''}`.slice(0, 28), 142, y + 7, { width: 124 })
            .font('Helvetica')
            .fillColor('#475569')
            .text(String(item.role || 'SYSTEM').slice(0, 15), 270, y + 7, { width: 66 })
            .font('Helvetica-Bold')
            .fillColor(item.action.includes('FAIL') || item.action.includes('DELETE') ? '#dc2626' : '#0369a1')
            .text(item.action.slice(0, 20), 340, y + 7, { width: 92 })
            .fillColor('#0f172a')
            .font('Helvetica')
            .text(`${item.entity}${item.entityId ? ` #${String(item.entityId).slice(0, 10)}` : ''}`.slice(0, 26), 435, y + 7, { width: 126 })
            .fillColor('#475569')
            .text(`${item.ipAddress || '127.0.0.1'} • ${item.deviceSummary || ''}`.slice(0, 24), 565, y + 7, { width: 112 })
            .text((item.snapshotSummary || '—').slice(0, 28), 680, y + 7, { width: 125 });
          y += 22;
        }
      }

      const pages = doc.bufferedPageRange().count;
      for (let i = 0; i < pages; i++) {
        doc.switchToPage(i);
        doc.rect(32, 566, 777, 0.5).fill('#e2e8f0');
        doc
          .fillColor('#94a3b8')
          .fontSize(7)
          .font('Helvetica')
          .text('CodesSeven Technologies CRM | Immutable Security & Compliance Audit Export', 32, 572)
          .text(`Page ${i + 1} of ${pages}`, 32, 572, { align: 'right', width: 777 });
      }

      doc.end();
    });
  }
}
