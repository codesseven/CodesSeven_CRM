import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { ExcelService } from '../services/excelService';
import { logAudit } from '../middleware/auditMiddleware';

export class MigrationController {
  static async previewWorkbook(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.file) {
        res.status(400).json({ success: false, message: 'Please upload an Excel workbook (.xlsx / .xls)' });
        return;
      }

      const preview = ExcelService.parseWorkbookForPreview(req.file.buffer);
      res.json({
        success: true,
        message: 'Workbook parsed successfully',
        data: preview,
      });
    } catch (error: any) {
      console.error('Workbook preview error:', error);
      res.status(500).json({ success: false, message: 'Failed to parse Excel workbook' });
    }
  }

  static async executeImport(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { entity, rows } = req.body;
      if (!entity || !Array.isArray(rows) || rows.length === 0) {
        res.status(400).json({ success: false, message: 'Entity type and rows array are required' });
        return;
      }

      let result;
      if (entity === 'LEAD') {
        result = await ExcelService.importLeads(rows, req.user!.userId);
      } else {
        res.status(400).json({ success: false, message: `Import for entity ${entity} is not supported directly` });
        return;
      }

      await logAudit(req, 'EXCEL_IMPORT', entity, undefined, null, {
        total: result.totalProcessed,
        imported: result.importedCount,
        duplicates: result.duplicateCount,
        skipped: result.skippedCount,
      });

      res.json({
        success: true,
        message: `Successfully imported ${result.importedCount} records (${result.duplicateCount} duplicates skipped, ${result.errors.length} errors)`,
        data: result,
      });
    } catch (error: any) {
      console.error('Execute import error:', error);
      res.status(500).json({ success: false, message: error.message || 'Import execution failed' });
    }
  }
}
