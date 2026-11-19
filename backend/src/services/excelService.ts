import xlsx from 'xlsx';
import { prisma } from '../config/prisma';
import { generateEntityId } from './idGeneratorService';
import { Priority, LeadStatus, ClientStatus, FollowUpType, FollowUpStatus, DocumentStatus } from '@prisma/client';

export interface ImportPreviewResult {
  sheetNames: string[];
  sampleData: Record<string, any[]>;
  totalRows: Record<string, number>;
}

export interface ImportExecutionResult {
  entity: string;
  totalProcessed: number;
  importedCount: number;
  skippedCount: number;
  duplicateCount: number;
  errors: Array<{ row: number; reason: string }>;
}

export class ExcelService {
  /**
   * Preview Excel sheets and headers before importing
   */
  static parseWorkbookForPreview(buffer: Buffer): ImportPreviewResult {
    const workbook = xlsx.read(buffer, { type: 'buffer' });
    const sheetNames = workbook.SheetNames;
    const sampleData: Record<string, any[]> = {};
    const totalRows: Record<string, number> = {};

    sheetNames.forEach((sheet) => {
      const ws = workbook.Sheets[sheet];
      const rawJson = xlsx.utils.sheet_to_json<any>(ws, { header: 1 });

      // Find header row (usually row 3 or first non-empty row)
      let headerRowIdx = 0;
      for (let i = 0; i < Math.min(10, rawJson.length); i++) {
        const row = rawJson[i];
        if (Array.isArray(row) && row.length >= 3 && row.some((c) => typeof c === 'string' && (c.includes('ID') || c.includes('Name') || c.includes('Company')))) {
          headerRowIdx = i;
          break;
        }
      }

      const headers = (rawJson[headerRowIdx] || []) as string[];
      const dataRows = rawJson.slice(headerRowIdx + 1).filter((r: any) => Array.isArray(r) && r.some((c) => c !== undefined && c !== ''));

      const formattedRows = dataRows.slice(0, 10).map((row: any) => {
        const obj: Record<string, any> = {};
        headers.forEach((h, idx) => {
          if (h) obj[h.trim()] = row[idx] ?? '';
        });
        return obj;
      });

      sampleData[sheet] = formattedRows;
      totalRows[sheet] = dataRows.length;
    });

    return { sheetNames, sampleData, totalRows };
  }

  /**
   * Import Leads from parsed workbook rows
   */
  static async importLeads(rows: any[], currentUserId: string): Promise<ImportExecutionResult> {
    const result: ImportExecutionResult = {
      entity: 'LEAD',
      totalProcessed: rows.length,
      importedCount: 0,
      skippedCount: 0,
      duplicateCount: 0,
      errors: [],
    };

    // Preload existing phone numbers and emails to detect duplicates
    const existingLeads = await prisma.lead.findMany({ select: { phone: true, email: true, leadId: true } });
    const phoneSet = new Set(existingLeads.map((l) => l.phone.replace(/[^\d]/g, '')));
    const emailSet = new Set(existingLeads.map((l) => l.email?.toLowerCase()).filter(Boolean));
    const leadIdSet = new Set(existingLeads.map((l) => l.leadId));

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 1;

      const company = row['Company / Prospect'] || row['Company'] || row['companyName'];
      const contactPerson = row['Contact Person'] || row['contactPerson'] || company;
      const phone = String(row['Phone'] || row['phone'] || '').trim();
      const email = String(row['Email'] || row['email'] || '').trim().toLowerCase();
      const city = row['City'] || row['city'] || null;
      const industryName = row['Industry'] || row['industry'] || null;
      const serviceRequirement = row['Requirement'] || row['Service'] || null;
      const source = row['Lead Source'] || row['source'] || 'Import';
      const notes = row['Notes'] || row['notes'] || null;
      const providedLeadId = row['Lead ID'] || row['leadId'];

      if (!company) {
        result.skippedCount++;
        result.errors.push({ row: rowNum, reason: 'Missing Company / Prospect name' });
        continue;
      }

      if (!phone && !email) {
        result.skippedCount++;
        result.errors.push({ row: rowNum, reason: `Row ${rowNum} (${company}) has neither phone nor email` });
        continue;
      }

      // Duplicate Check
      const cleanPhone = phone.replace(/[^\d]/g, '');
      if (cleanPhone && phoneSet.has(cleanPhone)) {
        result.duplicateCount++;
        result.skippedCount++;
        result.errors.push({ row: rowNum, reason: `Duplicate phone number: ${phone}` });
        continue;
      }

      if (email && emailSet.has(email)) {
        result.duplicateCount++;
        result.skippedCount++;
        result.errors.push({ row: rowNum, reason: `Duplicate email: ${email}` });
        continue;
      }

      try {
        let leadIdToUse: string;
        if (providedLeadId && !leadIdSet.has(providedLeadId) && providedLeadId.startsWith('CS-LD-')) {
          leadIdToUse = providedLeadId;
        } else {
          leadIdToUse = await generateEntityId('LEAD');
        }

        await prisma.lead.create({
          data: {
            leadId: leadIdToUse,
            companyName: company,
            contactPerson: contactPerson || company,
            phone: phone || 'N/A',
            whatsappNumber: phone || null,
            email: email || null,
            city,
            industryName,
            serviceRequirement,
            leadSource: source,
            status: LeadStatus.NEW,
            priority: Priority.MEDIUM,
            createdById: currentUserId,
            assignedToId: currentUserId,
            notes,
          },
        });

        if (cleanPhone) phoneSet.add(cleanPhone);
        if (email) emailSet.add(email);
        leadIdSet.add(leadIdToUse);
        result.importedCount++;
      } catch (err: any) {
        result.errors.push({ row: rowNum, reason: err?.message || 'Database insert failed' });
        result.skippedCount++;
      }
    }

    return result;
  }

  /**
   * Export any collection to formatted Excel Buffer
   */
  static exportToExcel(sheetName: string, columns: { header: string; key: string }[], data: any[]): Buffer {
    const formattedData = data.map((item) => {
      const row: Record<string, any> = {};
      columns.forEach((col) => {
        row[col.header] = item[col.key] ?? '';
      });
      return row;
    });

    const worksheet = xlsx.utils.json_to_sheet(formattedData);
    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, worksheet, sheetName);

    return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }
}
