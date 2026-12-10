import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import JSZip from 'jszip';
import { CompanyBrandInfo } from './pdfService';
import { resolveEmployeePhotoPath } from '../middleware/employeePhotoUploadMiddleware';

export const EMPLOYEE_DOC_STORAGE_DIR = path.resolve(
  __dirname,
  '../../private_storage/employee-documents'
);
if (!fs.existsSync(EMPLOYEE_DOC_STORAGE_DIR)) {
  fs.mkdirSync(EMPLOYEE_DOC_STORAGE_DIR, { recursive: true });
}

// Standard CR80 ID card dimensions: 85.60 x 53.98 mm => 242.65 x 153.01 pt
const CR80_WIDTH_PT = 242.65;
const CR80_HEIGHT_PT = 153.01;

/**
 * Normalize characters unsupported by Type1 Helvetica WinAnsi encoding so PDF readers
 * (including Adobe Acrobat) always render crisp text without missing-glyph boxes.
 */
function pdfSafe(input?: string | null): string {
  return String(input || '')
    .replace(/\u20B9/g, 'INR ')
    .replace(/\u2192/g, '->')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, '');
}

function resolveCompanyLogo(brand: CompanyBrandInfo): string | null {
  if (brand.logoPath && fs.existsSync(brand.logoPath)) return brand.logoPath;
  const fallbacks = [
    path.resolve(__dirname, '../../../brand-assets/codesseven-logo.jpg'),
    path.resolve(__dirname, '../../brand-assets/codesseven-logo.jpg'),
    path.resolve(process.cwd(), 'brand-assets/codesseven-logo.jpg'),
    path.resolve(process.cwd(), '../brand-assets/codesseven-logo.jpg'),
  ];
  for (const p of fallbacks) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export function resolvePrivateEmployeeDocPath(storagePath?: string | null): string | null {
  if (!storagePath) return null;
  const resolved = path.resolve(EMPLOYEE_DOC_STORAGE_DIR, storagePath);
  if (!resolved.startsWith(EMPLOYEE_DOC_STORAGE_DIR + path.sep)) return null;
  return resolved;
}

export async function generateEmployeeQrDataUrl(payload: Record<string, string>): Promise<string> {
  return QRCode.toDataURL(JSON.stringify(payload), {
    margin: 1,
    width: 180,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
}

export async function generateEmployeeQrBuffer(payload: Record<string, string>): Promise<Buffer> {
  return QRCode.toBuffer(JSON.stringify(payload), {
    margin: 1,
    width: 180,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
}

export interface RenderEmployeeDocumentPdfParams {
  employeeUserId: string;
  documentNumber: string;
  templateKey: string;
  title: string;
  pageFormat: 'A4' | 'CR80';
  isIssued: boolean;
  resolvedSubject: string;
  resolvedBody: string;
  resolvedTerms: string;
  placeholders: Record<string, string>;
  avatarUrl?: string | null;
  emergencyContact?: string | null;
  brand: CompanyBrandInfo;
}

export async function generateEmployeeDocumentPDF(
  params: RenderEmployeeDocumentPdfParams
): Promise<{ storagePath: string; absolutePath: string }> {
  const empDir = path.join(EMPLOYEE_DOC_STORAGE_DIR, params.employeeUserId);
  if (!fs.existsSync(empDir)) {
    fs.mkdirSync(empDir, { recursive: true });
  }

  const safeDocNum = params.documentNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeKey = params.templateKey.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${safeKey}-${safeDocNum}.pdf`;
  const storagePath = path.join(params.employeeUserId, filename);
  const absolutePath = path.join(empDir, filename);

  const qrBuffer =
    params.pageFormat === 'CR80'
      ? await generateEmployeeQrBuffer({
          id: params.placeholders.employee_id || '',
          name: params.placeholders.employee_name || '',
          designation: params.placeholders.designation || '',
          department: params.placeholders.department || '',
          company: params.placeholders.company_name || params.brand.name,
          docNo: params.documentNumber,
          status: params.isIssued ? 'ISSUED' : 'DRAFT',
        })
      : null;

  await new Promise<void>((resolve, reject) => {
    const isCard = params.pageFormat === 'CR80';
    const doc = new PDFDocument({
      size: isCard ? [CR80_WIDTH_PT, CR80_HEIGHT_PT] : 'A4',
      margins: isCard
        ? { top: 0, bottom: 0, left: 0, right: 0 }
        : { top: 44, bottom: 44, left: 48, right: 48 },
      compress: true,
      info: {
        Title: pdfSafe(`${params.title} - ${params.placeholders.employee_name || ''}`),
        Author: pdfSafe(params.placeholders.company_name || params.brand.name),
        Subject: pdfSafe(params.resolvedSubject),
        Creator: 'CodesSeven CRM HR Document Engine',
      },
    });

    const stream = fs.createWriteStream(absolutePath);
    doc.pipe(stream);

    if (isCard) {
      renderCr80IdCardPdf(doc, params, qrBuffer);
    } else {
      renderA4LetterPdf(doc, params);
    }

    doc.end();
    stream.on('finish', () => resolve());
    stream.on('error', (err) => reject(err));
  });

  return { storagePath, absolutePath };
}

function renderCr80IdCardPdf(
  doc: PDFKit.PDFDocument,
  params: RenderEmployeeDocumentPdfParams,
  qrBuffer: Buffer | null
) {
  const p = params.placeholders;
  const logoPath = resolveCompanyLogo(params.brand);
  const avatarPath = resolveEmployeePhotoPath(params.avatarUrl || '');

  // ---------------- PAGE 1: FRONT ----------------
  // Background
  doc.rect(0, 0, CR80_WIDTH_PT, CR80_HEIGHT_PT).fill('#ffffff');

  // Top Navy Header
  doc.rect(0, 0, CR80_WIDTH_PT, 34).fill('#0f172a');
  doc.rect(0, 34, CR80_WIDTH_PT, 2.5).fill('#06b6d4');

  if (logoPath) {
    try {
      doc.roundedRect(8, 5, 22, 22, 4).fill('#ffffff');
      doc.image(logoPath, 10, 7, { fit: [18, 18] });
    } catch {
      // ignore image error
    }
  }

  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .text(p.company_name || params.brand.name, logoPath ? 35 : 10, 8, { width: 145, ellipsis: true });

  doc
    .fillColor('#22d3ee')
    .font('Helvetica-Bold')
    .fontSize(5.8)
    .text(params.isIssued ? 'OFFICIAL EMPLOYEE ID' : 'DRAFT ID PREVIEW', logoPath ? 35 : 10, 20, {
      width: 145,
    });

  // Photo Box
  const photoX = 12;
  const photoY = 45;
  const photoW = 54;
  const photoH = 66;
  doc.roundedRect(photoX, photoY, photoW, photoH, 5).fillAndStroke('#f1f5f9', '#cbd5e1');

  if (avatarPath && fs.existsSync(avatarPath)) {
    try {
      doc.save();
      doc.roundedRect(photoX + 1, photoY + 1, photoW - 2, photoH - 2, 4).clip();
      doc.image(avatarPath, photoX + 1, photoY + 1, {
        width: photoW - 2,
        height: photoH - 2,
        cover: [photoW - 2, photoH - 2],
      });
      doc.restore();
    } catch {
      renderInitialsInBox(doc, p.employee_name || 'EM', photoX, photoY, photoW, photoH);
    }
  } else {
    renderInitialsInBox(doc, p.employee_name || 'EM', photoX, photoY, photoW, photoH);
  }

  // Details Right Column
  const infoX = 75;
  const infoW = CR80_WIDTH_PT - infoX - 10;

  doc
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .text(p.employee_name || '', infoX, 45, { width: infoW, ellipsis: true });

  doc
    .fillColor('#0284c7')
    .font('Helvetica-Bold')
    .fontSize(7.2)
    .text(p.designation || '', infoX, 58, { width: infoW, ellipsis: true });

  doc
    .fillColor('#475569')
    .font('Helvetica')
    .fontSize(6.5)
    .text(`${p.department || ''} • ${p.employment_type || ''}`, infoX, 68, {
      width: infoW,
      ellipsis: true,
    });

  doc
    .moveTo(infoX, 79)
    .lineTo(CR80_WIDTH_PT - 10, 79)
    .lineWidth(0.5)
    .strokeColor('#e2e8f0')
    .stroke();

  const metaRows: Array<[string, string]> = [
    ['EMP ID', p.employee_id || ''],
    ['JOINED', p.joining_date || ''],
    ['BLOOD GRP', p.blood_group && p.blood_group !== 'Not Specified' ? p.blood_group : '—'],
    ['LOCATION', p.work_location || ''],
  ];

  let ry = 83;
  for (const [k, v] of metaRows) {
    doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(5.5).text(k, infoX, ry, { width: 42 });
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(6.2).text(v, infoX + 43, ry, {
      width: infoW - 43,
      ellipsis: true,
    });
    ry += 10.5;
  }

  // Bottom Strip
  doc.rect(0, CR80_HEIGHT_PT - 16, CR80_WIDTH_PT, 16).fill('#0f172a');
  doc
    .fillColor('#cbd5e1')
    .font('Helvetica')
    .fontSize(5.5)
    .text(`Doc: ${params.documentNumber}`, 10, CR80_HEIGHT_PT - 10.5, {
      width: 120,
      lineBreak: false,
    });
  doc
    .fillColor('#22d3ee')
    .font('Helvetica-Bold')
    .fontSize(5.5)
    .text(pdfSafe(params.brand.website || 'codesseven.com'), CR80_WIDTH_PT - 110, CR80_HEIGHT_PT - 10.5, {
      width: 100,
      align: 'right',
      lineBreak: false,
    });

  // ---------------- PAGE 2: BACK ----------------
  doc.addPage({ size: [CR80_WIDTH_PT, CR80_HEIGHT_PT], margins: { top: 0, bottom: 0, left: 0, right: 0 } });
  doc.rect(0, 0, CR80_WIDTH_PT, CR80_HEIGHT_PT).fill('#f8fafc');
  doc.rect(0, 0, CR80_WIDTH_PT, 20).fill('#0f172a');
  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(6.8)
    .text('VERIFICATION & EMERGENCY INFORMATION', 10, 6.5, { width: CR80_WIDTH_PT - 20 });

  if (qrBuffer) {
    try {
      doc.roundedRect(10, 27, 64, 64, 4).fillAndStroke('#ffffff', '#cbd5e1');
      doc.image(qrBuffer, 13, 30, { fit: [58, 58] });
    } catch {
      // ignore
    }
  }

  const backX = 82;
  const backW = CR80_WIDTH_PT - backX - 10;

  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(6.5).text(p.company_name || params.brand.name, backX, 28, {
    width: backW,
  });
  doc
    .fillColor('#475569')
    .font('Helvetica')
    .fontSize(5.6)
    .text(p.company_address || params.brand.address, backX, 38, { width: backW, lineGap: 1 });
  doc
    .fillColor('#334155')
    .font('Helvetica')
    .fontSize(5.6)
    .text(`Tel: ${p.company_phone || params.brand.phone}`, backX, 59, { width: backW });
  doc
    .fillColor('#334155')
    .font('Helvetica')
    .fontSize(5.6)
    .text(`Email: ${p.company_email_official || params.brand.email}`, backX, 68, { width: backW });
  if (params.emergencyContact) {
    doc
      .fillColor('#b91c1c')
      .font('Helvetica-Bold')
      .fontSize(5.5)
      .text(`Emergency: ${params.emergencyContact}`, backX, 78, { width: backW, ellipsis: true });
  }

  // Signatory line on back
  if (params.isIssued && params.brand.signaturePath && fs.existsSync(params.brand.signaturePath)) {
    try {
      doc.image(params.brand.signaturePath, CR80_WIDTH_PT - 72, 95, { fit: [52, 20] });
    } catch {
      // ignore
    }
  }

  doc
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .fontSize(5.5)
    .text(p.authorized_signatory || 'Authorized Signatory', CR80_WIDTH_PT - 95, 117, {
      width: 85,
      align: 'right',
    });

  // Terms strip
  doc.rect(10, 98, 130, 32).fill('#ffffff');
  doc
    .fillColor('#475569')
    .font('Helvetica')
    .fontSize(5.0)
    .text(
      params.resolvedTerms ||
        `Property of ${p.company_name}. If found, please return to ${p.company_address}.`,
      13,
      101,
      { width: 124, lineGap: 1 }
    );

  doc.rect(0, CR80_HEIGHT_PT - 14, CR80_WIDTH_PT, 14).fill('#0f172a');
  doc
    .fillColor('#94a3b8')
    .font('Helvetica')
    .fontSize(5.2)
    .text('Scan QR to verify employee credentials', 10, CR80_HEIGHT_PT - 9.5, {
      width: CR80_WIDTH_PT - 20,
      align: 'center',
      lineBreak: false,
    });
}

function renderInitialsInBox(
  doc: PDFKit.PDFDocument,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join('');
  doc
    .fillColor('#1e293b')
    .font('Helvetica-Bold')
    .fontSize(18)
    .text(initials || 'CS', x, y + h / 2 - 10, { width: w, align: 'center' });
}

function renderA4LetterPdf(doc: PDFKit.PDFDocument, params: RenderEmployeeDocumentPdfParams) {
  const p = params.placeholders;
  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - 96; // 48pt margins
  const logoPath = resolveCompanyLogo(params.brand);

  // Letterhead Banner
  let y = 38;
  if (logoPath) {
    try {
      doc.image(logoPath, 48, y, { fit: [48, 48] });
    } catch {
      // ignore
    }
  }

  const headerTextX = logoPath ? 106 : 48;
  doc
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .fontSize(16)
    .text(p.company_name || params.brand.name, headerTextX, y + 2, {
      width: contentWidth - (logoPath ? 58 : 0),
    });

  doc
    .fillColor('#0284c7')
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .text(params.brand.tagline || 'We Engineer Scalable Software, Cloud & AI Systems.', headerTextX, y + 22, {
      width: contentWidth - (logoPath ? 58 : 0),
    });

  doc
    .fillColor('#475569')
    .font('Helvetica')
    .fontSize(8)
    .text(
      `${p.company_address || params.brand.address}  |  ${p.company_phone || params.brand.phone}  |  ${
        p.company_email_official || params.brand.email
      }`,
      headerTextX,
      y + 34,
      { width: contentWidth - (logoPath ? 58 : 0) }
    );

  y = 98;
  doc.moveTo(48, y).lineTo(pageWidth - 48, y).lineWidth(1.5).strokeColor('#0f172a').stroke();
  doc.moveTo(48, y + 3).lineTo(pageWidth - 48, y + 3).lineWidth(0.75).strokeColor('#06b6d4').stroke();

  y += 16;

  // Draft warning banner if not yet approved & issued
  if (!params.isIssued) {
    doc.roundedRect(48, y, contentWidth, 22, 4).fillAndStroke('#fef3c7', '#f59e0b');
    doc
      .fillColor('#92400e')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(
        'DRAFT PREVIEW — PENDING AUTHORIZED APPROVAL (NOT YET OFFICIALLY ISSUED)',
        48,
        y + 7,
        { width: contentWidth, align: 'center' }
      );
    y += 32;
  }

  // Reference & Date Row
  doc.fillColor('#334155').font('Helvetica-Bold').fontSize(9).text(`Ref: ${params.documentNumber}`, 48, y);
  doc
    .fillColor('#334155')
    .font('Helvetica-Bold')
    .fontSize(9)
    .text(`Date: ${p.issue_date || ''}`, 48, y, { width: contentWidth, align: 'right' });

  y += 22;

  // Subject Box
  if (params.resolvedSubject) {
    doc.roundedRect(48, y, contentWidth, 26, 4).fillAndStroke('#f1f5f9', '#cbd5e1');
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text(params.resolvedSubject, 56, y + 7, { width: contentWidth - 16, align: 'center' });
    y += 38;
  }

  doc.y = y;

  // Body lines — render bullet key-value items cleanly and paragraphs with clean spacing
  const lines = pdfSafe(params.resolvedBody).split('\n');
  let bulletBuffer: string[] = [];

  const flushBullets = () => {
    if (bulletBuffer.length === 0) return;
    const rowHeight = 16;
    const boxHeight = bulletBuffer.length * rowHeight + 14;
    if (doc.y + boxHeight > doc.page.height - 130) {
      doc.addPage();
    }
    const startY = doc.y;
    doc.roundedRect(48, startY, contentWidth, boxHeight, 5).fillAndStroke('#f8fafc', '#e2e8f0');
    let by = startY + 8;
    for (const bLine of bulletBuffer) {
      const cleaned = bLine.replace(/^[•\-]\s*/, '');
      const colonIdx = cleaned.indexOf(':');
      if (colonIdx > 0) {
        const label = cleaned.slice(0, colonIdx).trim();
        const val = cleaned.slice(colonIdx + 1).trim();
        doc.fillColor('#475569').font('Helvetica-Bold').fontSize(9).text(`${label}:`, 60, by, {
          width: 175,
          continued: false,
        });
        doc.fillColor('#0f172a').font('Helvetica').fontSize(9).text(val, 240, by, {
          width: contentWidth - 200,
          ellipsis: true,
        });
      } else {
        doc.fillColor('#0f172a').font('Helvetica').fontSize(9).text(`• ${cleaned}`, 60, by, {
          width: contentWidth - 24,
        });
      }
      by += rowHeight;
    }
    doc.y = startY + boxHeight + 10;
    bulletBuffer = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('•')) {
      bulletBuffer.push(trimmed);
      continue;
    }
    flushBullets();

    if (!trimmed) {
      doc.moveDown(0.5);
      continue;
    }

    if (doc.y > doc.page.height - 110) {
      doc.addPage();
    }

    const isHeading =
      trimmed.endsWith(':') ||
      trimmed === 'TO WHOMSOEVER IT MAY CONCERN' ||
      trimmed === 'PROUDLY PRESENTED TO';

    doc
      .fillColor(isHeading ? '#0f172a' : '#1e293b')
      .font(isHeading ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(isHeading ? 10 : 9.8)
      .text(trimmed, 48, doc.y, {
        width: contentWidth,
        lineGap: 3.5,
        align:
          trimmed === 'TO WHOMSOEVER IT MAY CONCERN' || trimmed === 'PROUDLY PRESENTED TO'
            ? 'center'
            : 'left',
      });
    doc.moveDown(0.35);
  }
  flushBullets();

  // Terms & Conditions
  if (params.resolvedTerms && params.resolvedTerms.trim()) {
    if (doc.y > doc.page.height - 160) {
      doc.addPage();
    }
    doc.moveDown(0.5);
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text('Terms & Conditions:', 48, doc.y, { width: contentWidth });
    doc.moveDown(0.3);
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(8.6)
      .text(pdfSafe(params.resolvedTerms), 48, doc.y, { width: contentWidth, lineGap: 2.5 });
  }

  // Authorized Signatory & Stamp Block
  if (doc.y > doc.page.height - 145) {
    doc.addPage();
  }
  const sigY = Math.max(doc.y + 24, doc.page.height - 155);
  doc.moveTo(48, sigY - 8).lineTo(pageWidth - 48, sigY - 8).lineWidth(0.6).strokeColor('#cbd5e1').stroke();

  doc
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .fontSize(9.2)
    .text(`For ${p.company_name || params.brand.name}`, 48, sigY);

  if (params.isIssued) {
    if (params.brand.signaturePath && fs.existsSync(params.brand.signaturePath)) {
      try {
        doc.image(params.brand.signaturePath, 48, sigY + 14, { fit: [95, 36] });
      } catch {
        // ignore
      }
    }
    if (params.brand.stampPath && fs.existsSync(params.brand.stampPath)) {
      try {
        doc.image(params.brand.stampPath, 155, sigY + 8, { fit: [48, 44] });
      } catch {
        // ignore
      }
    }
  } else {
    doc
      .fillColor('#b45309')
      .font('Helvetica-Oblique')
      .fontSize(8)
      .text('[Signature & Seal withheld until Authorized Approval]', 48, sigY + 22);
  }

  doc
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .text(p.authorized_signatory || 'Authorized Signatory', 48, sigY + 56);
  doc
    .fillColor('#64748b')
    .font('Helvetica')
    .fontSize(8.2)
    .text(p.signatory_designation || 'HR & Management Authority', 48, sigY + 69);

  // Right side Employee Acceptance block for Offer / Appointment / NDA
  if (
    ['OFFER_LETTER', 'APPOINTMENT_LETTER', 'INTERNSHIP_OFFER_LETTER', 'CONFIDENTIALITY_AGREEMENT'].includes(
      params.templateKey
    )
  ) {
    doc
      .fillColor('#334155')
      .font('Helvetica-Bold')
      .fontSize(8.8)
      .text('Employee Acceptance & Signature', pageWidth - 230, sigY, {
        width: 182,
        align: 'right',
      });
    doc
      .moveTo(pageWidth - 200, sigY + 52)
      .lineTo(pageWidth - 48, sigY + 52)
      .lineWidth(0.75)
      .strokeColor('#64748b')
      .stroke();
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(8)
      .text(`${p.employee_name || ''} (${p.employee_id || ''})`, pageWidth - 230, sigY + 57, {
        width: 182,
        align: 'right',
      });
  }

  // Footer
  doc
    .fillColor('#94a3b8')
    .font('Helvetica')
    .fontSize(7.5)
    .text(
      pdfSafe(
        `System-generated HR Document • ${params.documentNumber} • ${p.company_name || params.brand.name} (${
          params.brand.website || 'codesseven.com'
        })`
      ),
      48,
      doc.page.height - 28,
      { width: contentWidth, align: 'center', lineBreak: false }
    );
}

export async function createEmployeeDocumentsZip(
  items: Array<{ zipFilename: string; absolutePath: string }>
): Promise<Buffer> {
  const zip = new JSZip();
  for (const item of items) {
    if (fs.existsSync(item.absolutePath)) {
      const content = await fs.promises.readFile(item.absolutePath);
      zip.file(item.zipFilename, content);
    }
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
