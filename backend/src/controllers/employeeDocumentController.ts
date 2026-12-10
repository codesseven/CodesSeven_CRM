import fs from 'fs';
import path from 'path';
import { ApprovalStatus, Prisma, Role } from '@prisma/client';
import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { logAudit } from '../middleware/auditMiddleware';
import { prisma } from '../config/prisma';
import { RbacService } from '../services/rbacService';
import {
  ACCOUNTS_FINANCIAL_TEMPLATE_KEYS,
  EmployeeDocumentService,
  HrDocError,
} from '../services/employeeDocumentService';
import {
  createEmployeeDocumentsZip,
  generateEmployeeQrDataUrl,
  resolvePrivateEmployeeDocPath,
} from '../services/employeeDocumentPdfService';
import { isTemplateEligibleForEmployee } from '../services/employeeDocumentMapper';
import {
  resolveBrandAssetDiskPath,
  SettingsService,
} from '../services/settingsService';

type BrandAssetType = 'logo' | 'signature' | 'stamp';

const BRAND_ASSET_KEY_MAP: Record<BrandAssetType, string> = {
  logo: 'COMPANY_LOGO_PATH',
  signature: 'COMPANY_SIGNATURE_PATH',
  stamp: 'COMPANY_STAMP_PATH',
};

const PLACEHOLDER_GLOSSARY = [
  { key: '{{employee_name}}', label: 'Employee Name' },
  { key: '{{employee_id}}', label: 'Employee ID' },
  { key: '{{designation}}', label: 'Designation' },
  { key: '{{department}}', label: 'Department' },
  { key: '{{employment_type}}', label: 'Employment Type' },
  { key: '{{joining_date}}', label: 'Joining Date' },
  { key: '{{salary}}', label: 'Monthly Salary / Stipend' },
  { key: '{{ctc_annual}}', label: 'Annual CTC' },
  { key: '{{reporting_manager}}', label: 'Reporting Manager' },
  { key: '{{work_location}}', label: 'Work Location' },
  { key: '{{probation_period}}', label: 'Probation Period' },
  { key: '{{internship_duration}}', label: 'Internship Duration' },
  { key: '{{end_date}}', label: 'End / Completion Date' },
  { key: '{{last_working_date}}', label: 'Last Working Date' },
  { key: '{{relieving_date}}', label: 'Relieving Date' },
  { key: '{{employment_duration}}', label: 'Employment Duration' },
  { key: '{{employee_email}}', label: 'Work / Official Email' },
  { key: '{{personal_email}}', label: 'Personal Email' },
  { key: '{{employee_phone}}', label: 'Mobile Number' },
  { key: '{{employee_address}}', label: 'Current Address' },
  { key: '{{blood_group}}', label: 'Blood Group' },
  { key: '{{company_name}}', label: 'Company Name' },
  { key: '{{company_logo}}', label: 'Company Logo URL' },
  { key: '{{company_address}}', label: 'Company Address' },
  { key: '{{company_phone}}', label: 'Company Phone' },
  { key: '{{company_email}}', label: 'Company Email' },
  { key: '{{company_website}}', label: 'Company Website' },
  { key: '{{authorized_signatory}}', label: 'Authorized Signatory' },
  { key: '{{signatory_designation}}', label: 'Signatory Designation' },
  { key: '{{document_number}}', label: 'Document Ref No.' },
  { key: '{{issue_date}}', label: 'Issue Date' },
];

async function getActorDocCapabilities(user: { userId: string; role: Role }) {
  if (user.role === Role.SUPER_ADMIN) {
    return {
      isSuperAdmin: true,
      hasView: true,
      hasCreate: true,
      hasEdit: true,
      hasApprove: true,
      hasExport: true,
      hasManage: true,
    };
  }
  if (user.role === Role.CLIENT) {
    return {
      isSuperAdmin: false,
      hasView: false,
      hasCreate: false,
      hasEdit: false,
      hasApprove: false,
      hasExport: false,
      hasManage: false,
    };
  }

  const [hasView, hasCreate, hasEdit, hasExport, hasManage] = await Promise.all([
    RbacService.hasEffectivePermission(user.userId, user.role, 'EMPLOYEE_DOCUMENTS', 'view'),
    RbacService.hasEffectivePermission(user.userId, user.role, 'EMPLOYEE_DOCUMENTS', 'create'),
    RbacService.hasEffectivePermission(user.userId, user.role, 'EMPLOYEE_DOCUMENTS', 'edit'),
    RbacService.hasEffectivePermission(user.userId, user.role, 'EMPLOYEE_DOCUMENTS', 'export'),
    RbacService.hasEffectivePermission(user.userId, user.role, 'EMPLOYEE_DOCUMENTS', 'manage'),
  ]);

  return {
    isSuperAdmin: false,
    hasView,
    hasCreate,
    hasEdit,
    hasApprove: hasManage,
    hasExport,
    hasManage,
  };
}

async function canAccessGeneratedDocument(
  user: { userId: string; role: Role },
  doc: {
    employeeUserId: string;
    templateKey: string;
    status: ApprovalStatus;
    isIssued: boolean;
    cancelledAt: Date | null;
  }
): Promise<boolean> {
  if (user.role === Role.CLIENT) return false;
  if (user.role === Role.SUPER_ADMIN) return true;

  const caps = await getActorDocCapabilities(user);
  if (caps.hasManage || caps.hasApprove) return true;

  const isOwnIssued =
    doc.employeeUserId === user.userId &&
    doc.isIssued &&
    doc.status === ApprovalStatus.APPROVED &&
    !doc.cancelledAt;

  if (isOwnIssued) return true;

  if (user.role === Role.ACCOUNTS) {
    return (
      caps.hasView &&
      ACCOUNTS_FINANCIAL_TEMPLATE_KEYS.includes(doc.templateKey) &&
      doc.isIssued &&
      doc.status === ApprovalStatus.APPROVED &&
      !doc.cancelledAt
    );
  }

  if (user.role === Role.ADMIN) {
    return caps.hasView || caps.hasCreate || caps.hasEdit;
  }

  // Non-admin roles with explicit EMPLOYEE_DOCUMENTS view+create/edit granted via RBAC
  if ((caps.hasCreate || caps.hasEdit) && caps.hasView) {
    return true;
  }

  return false;
}

function handleControllerError(res: Response, error: unknown, fallbackMessage: string): void {
  if (error instanceof HrDocError) {
    res.status(error.statusCode).json({ success: false, message: error.message });
    return;
  }
  console.error(fallbackMessage, error);
  res.status(500).json({
    success: false,
    message: error instanceof Error ? error.message : fallbackMessage,
  });
}

function buildSafeDownloadFilename(
  empCodeOrName: string,
  docLabel: string,
  docNumber: string,
  ext: 'pdf' | 'zip' = 'pdf'
): string {
  const cleanPart = (val: string) =>
    String(val || '')
      .trim()
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '');
  const parts = [cleanPart(empCodeOrName), cleanPart(docLabel), cleanPart(docNumber)].filter(Boolean);
  return `${parts.join('-')}.${ext}`;
}

export class EmployeeDocumentController {
  /**
   * GET /api/employee-documents/branding
   */
  static async getBrandingSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const brand = await SettingsService.getBrandInfo();
      res.json({
        success: true,
        data: {
          name: brand.name,
          tagline: brand.tagline,
          address: brand.address,
          phone: brand.phone,
          email: brand.email,
          website: brand.website,
          authorizedPersonName: brand.authorizedPersonName,
          gstin: brand.gstin,
          pan: brand.pan,
          hasLogo: Boolean(brand.logoPath),
          hasSignature: Boolean(brand.signaturePath),
          hasStamp: Boolean(brand.stampPath),
          logoUrl: '/api/employee-documents/brand-asset/logo',
          signatureUrl: brand.signaturePath ? '/api/employee-documents/brand-asset/signature' : null,
          stampUrl: brand.stampPath ? '/api/employee-documents/brand-asset/stamp' : null,
        },
        placeholders: PLACEHOLDER_GLOSSARY,
      });
    } catch (error) {
      handleControllerError(res, error, 'Failed to load company branding info');
    }
  }

  /**
   * GET /api/employee-documents/brand-asset/:assetType (Staff authenticated)
   */
  static async streamBrandAsset(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const assetType = String(req.params.assetType || '').toLowerCase() as BrandAssetType;
      if (!['logo', 'signature', 'stamp'].includes(assetType)) {
        res.status(400).json({ success: false, message: 'Invalid asset type' });
        return;
      }

      const settingKey = BRAND_ASSET_KEY_MAP[assetType];
      const setting = await prisma.systemSetting.findUnique({ where: { key: settingKey } });
      const diskPath = resolveBrandAssetDiskPath(setting?.value);

      if (diskPath && fs.existsSync(diskPath)) {
        res.setHeader('Cache-Control', 'no-store');
        res.sendFile(diskPath);
        return;
      }

      if (assetType === 'logo') {
        const fallbackPaths = [
          path.resolve(__dirname, '../../../brand-assets/codesseven-logo.jpg'),
          path.resolve(__dirname, '../../brand-assets/codesseven-logo.jpg'),
        ];
        for (const p of fallbackPaths) {
          if (fs.existsSync(p)) {
            res.sendFile(p);
            return;
          }
        }
      }

      res.status(404).json({ success: false, message: `No ${assetType} uploaded` });
    } catch (error) {
      handleControllerError(res, error, 'Failed to stream brand asset');
    }
  }

  /**
   * GET /api/employee-documents/templates
   */
  static async listTemplates(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const category = req.query.category ? String(req.query.category) : undefined;
      const search = req.query.search ? String(req.query.search) : undefined;
      const activeOnly = req.query.activeOnly === 'true';
      const employeeId = req.query.employeeId ? String(req.query.employeeId) : undefined;

      const templates = await EmployeeDocumentService.listTemplates({
        category,
        search,
        activeOnly,
      });

      let employeeSummary: {
        id: string;
        employeeId: string | null;
        name: string;
        employmentType: string;
        profileRecord: Record<string, unknown>;
      } | null = null;

      if (employeeId) {
        const emp = await EmployeeDocumentService.getEmployeeForDocument(employeeId);
        employeeSummary = {
          id: emp.id,
          employeeId: emp.employeeId ?? null,
          name: emp.name,
          employmentType: emp.employeeProfile?.employmentType || 'FULL_TIME',
          profileRecord: (emp.employeeProfile || {}) as Record<string, unknown>,
        };
      }

      const enriched = templates.map((tpl) => {
        const rawExtra = Array.isArray(tpl.extraFields)
          ? (tpl.extraFields as Array<{ key: string; profileFieldKey?: string }>)
          : [];
        const missingExtraCount = employeeSummary
          ? rawExtra.filter((f) => {
              if (!f.profileFieldKey) return true;
              const val = employeeSummary!.profileRecord[f.profileFieldKey];
              return val === undefined || val === null || val === '';
            }).length
          : rawExtra.length;

        const eligible = employeeSummary
          ? isTemplateEligibleForEmployee(tpl.applicableTypes, employeeSummary.employmentType)
          : true;

        return {
          ...tpl,
          eligible,
          missingExtraCount,
        };
      });

      res.json({
        success: true,
        data: enriched,
        placeholders: PLACEHOLDER_GLOSSARY,
      });
    } catch (error) {
      handleControllerError(res, error, 'Failed to list HR document templates');
    }
  }

  /**
   * PUT /api/employee-documents/templates/:templateKey
   */
  static async updateTemplate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const templateKey = String(req.params.templateKey || '').trim();
      const existing = await prisma.employeeDocumentTemplate.findUnique({
        where: { templateKey },
      });
      if (!existing) {
        res.status(404).json({ success: false, message: 'Template not found' });
        return;
      }

      const {
        name,
        category,
        description,
        subjectLine,
        bodyTemplate,
        termsTemplate,
        pageFormat,
        requiresApproval,
        applicableTypes,
        extraFields,
        customBranding,
        isActive,
      } = req.body;

      const updated = await prisma.employeeDocumentTemplate.update({
        where: { templateKey },
        data: {
          ...(name !== undefined ? { name: String(name).trim() } : {}),
          ...(category !== undefined ? { category: String(category).trim() } : {}),
          ...(description !== undefined ? { description: String(description).trim() } : {}),
          ...(subjectLine !== undefined ? { subjectLine: String(subjectLine) } : {}),
          ...(bodyTemplate !== undefined ? { bodyTemplate: String(bodyTemplate) } : {}),
          ...(termsTemplate !== undefined ? { termsTemplate: String(termsTemplate) } : {}),
          ...(pageFormat !== undefined
            ? { pageFormat: pageFormat === 'CR80' ? 'CR80' : 'A4' }
            : {}),
          ...(requiresApproval !== undefined ? { requiresApproval: Boolean(requiresApproval) } : {}),
          ...(applicableTypes !== undefined
            ? { applicableTypes: applicableTypes as Prisma.InputJsonValue }
            : {}),
          ...(extraFields !== undefined
            ? { extraFields: extraFields as Prisma.InputJsonValue }
            : {}),
          ...(customBranding !== undefined
            ? {
                customBranding:
                  customBranding === null
                    ? Prisma.DbNull
                    : (customBranding as Prisma.InputJsonValue),
              }
            : {}),
          ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
          updatedById: req.user!.userId,
        },
      });

      await logAudit(
        req,
        'UPDATE_HR_TEMPLATE',
        'HR_DOCUMENT_TEMPLATE',
        templateKey,
        { name: existing.name, isActive: existing.isActive },
        { name: updated.name, isActive: updated.isActive }
      );

      res.json({
        success: true,
        message: 'Document template saved successfully',
        data: updated,
      });
    } catch (error) {
      handleControllerError(res, error, 'Failed to update HR document template');
    }
  }

  /**
   * POST /api/employee-documents/templates/:templateKey/reset
   */
  static async resetTemplate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const templateKey = String(req.params.templateKey || '').trim();
      const restored = await EmployeeDocumentService.resetTemplateToDefault(
        templateKey,
        req.user!.userId
      );

      await logAudit(req, 'RESET_HR_TEMPLATE', 'HR_DOCUMENT_TEMPLATE', templateKey, null, {
        templateKey,
      });

      res.json({
        success: true,
        message: 'Template reset to system default',
        data: restored,
      });
    } catch (error) {
      handleControllerError(res, error, 'Failed to reset HR document template');
    }
  }

  /**
   * POST /api/employee-documents/templates/:templateKey/sample-preview
   */
  static async samplePreviewTemplate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const templateKey = String(req.params.templateKey || '').trim();
      const { employeeId, extraData, customSubject, customBody, customTerms, customBranding } =
        req.body || {};

      const preview = await EmployeeDocumentService.buildPreview({
        employeeId: employeeId ? String(employeeId) : undefined,
        templateKey,
        extraData,
        customSubject,
        customBody,
        customTerms,
        customBranding,
        isIssued: true,
        documentNumber: 'SAMPLE-PREVIEW',
      });

      res.json({ success: true, data: preview });
    } catch (error) {
      handleControllerError(res, error, 'Failed to render template sample preview');
    }
  }

  /**
   * POST /api/employee-documents/preview
   */
  static async previewDocument(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { employeeId, templateKey, extraData } = req.body || {};
      if (!employeeId || !templateKey) {
        res.status(400).json({
          success: false,
          message: 'employeeId and templateKey are required',
        });
        return;
      }

      const preview = await EmployeeDocumentService.buildPreview({
        employeeId: String(employeeId),
        templateKey: String(templateKey),
        extraData,
        isIssued: false,
      });

      res.json({ success: true, data: preview });
    } catch (error) {
      handleControllerError(res, error, 'Failed to generate document preview');
    }
  }

  /**
   * POST /api/employee-documents/generate
   */
  static async generateDocument(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { employeeId, templateKey, extraData } = req.body || {};
      if (!employeeId || !templateKey) {
        res.status(400).json({
          success: false,
          message: 'employeeId and templateKey are required',
        });
        return;
      }

      const doc = await EmployeeDocumentService.generateDocument({
        employeeId: String(employeeId),
        templateKey: String(templateKey),
        generatedById: req.user!.userId,
        extraData,
      });

      await logAudit(req, 'GENERATE_HR_DOCUMENT', 'HR_DOCUMENT', doc.documentNumber, null, {
        id: doc.id,
        documentNumber: doc.documentNumber,
        templateKey: doc.templateKey,
        employeeId: doc.employeeUserId,
        status: doc.status,
      });

      res.status(201).json({
        success: true,
        message: `${doc.title} (${doc.documentNumber}) generated in DRAFT state. Pending approval to issue.`,
        data: doc,
      });
    } catch (error) {
      handleControllerError(res, error, 'Failed to generate employee document');
    }
  }

  /**
   * POST /api/employee-documents/direct-pdf
   * Generate PDF (and save history in PostgreSQL) then immediately stream real application/pdf bytes.
   */
  static async generateAndStreamDirectPdf(
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> {
    try {
      const { employeeId, templateKey, extraData } = req.body || {};
      if (!employeeId || !templateKey) {
        res.status(400).json({
          success: false,
          message: 'employeeId and templateKey are required',
        });
        return;
      }

      const doc = await EmployeeDocumentService.generateDocument({
        employeeId: String(employeeId),
        templateKey: String(templateKey),
        generatedById: req.user!.userId,
        extraData,
      });

      const absPath = resolvePrivateEmployeeDocPath(doc.pdfPath);
      if (!absPath || !fs.existsSync(absPath)) {
        res.status(500).json({
          success: false,
          message: 'PDF file generation failed on disk',
        });
        return;
      }

      await logAudit(req, 'GENERATE_HR_DOCUMENT', 'HR_DOCUMENT', doc.documentNumber, null, {
        id: doc.id,
        documentNumber: doc.documentNumber,
        templateKey: doc.templateKey,
        employeeId: doc.employeeUserId,
        status: doc.status,
      });

      await logAudit(req, 'DOWNLOAD_HR_DOCUMENT', 'HR_DOCUMENT', doc.documentNumber, null, {
        id: doc.id,
        templateKey: doc.templateKey,
        employeeId: doc.employeeUserId,
        isIssued: doc.isIssued,
        directDownload: true,
      });

      const filename = buildSafeDownloadFilename(
        doc.employeeUser?.employeeId || doc.employeeUser?.name || 'Employee',
        doc.title || doc.templateKey,
        doc.documentNumber,
        'pdf'
      );

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Document-Id', doc.id);
      res.setHeader('X-Document-Number', doc.documentNumber);
      res.sendFile(absPath);
    } catch (error) {
      handleControllerError(res, error, 'Failed to generate & stream direct PDF');
    }
  }

  /**
   * POST /api/employee-documents/bulk-generate
   */
  static async generateBulkDocuments(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { employeeId, templateKeys, extraData } = req.body || {};
      if (!employeeId) {
        res.status(400).json({ success: false, message: 'employeeId is required' });
        return;
      }

      const allTemplates = await EmployeeDocumentService.listTemplates({ activeOnly: true });
      const result = await EmployeeDocumentService.generateBulkEligibleDocuments({
        employeeId: String(employeeId),
        generatedById: req.user!.userId,
        templateKeys: Array.isArray(templateKeys) ? templateKeys.map(String) : undefined,
        extraData,
      });

      const generatedKeys = new Set(result.documents.map((d) => d.templateKey));
      const skippedTemplates = allTemplates
        .filter((t) => !generatedKeys.has(t.templateKey))
        .map((t) => ({ templateKey: t.templateKey, name: t.name }));

      await logAudit(
        req,
        'BULK_GENERATE_HR_DOCUMENTS',
        'HR_DOCUMENT',
        result.employee.employeeId || result.employee.id,
        null,
        {
          employeeId: result.employee.id,
          count: result.documents.length,
          documentNumbers: result.documents.map((d) => d.documentNumber),
        }
      );

      res.status(201).json({
        success: true,
        message: `Generated ${result.documents.length} eligible draft document(s) for ${result.employee.name}.`,
        data: {
          employee: {
            id: result.employee.id,
            employeeId: result.employee.employeeId,
            name: result.employee.name,
            employmentType: result.employee.employeeProfile?.employmentType || 'FULL_TIME',
          },
          documents: result.documents,
          skippedTemplates,
        },
      });
    } catch (error) {
      handleControllerError(res, error, 'Failed to bulk generate eligible employee documents');
    }
  }

  /**
   * POST /api/employee-documents/bulk-download-zip
   * Generate all eligible active documents for the employee (saving records in PostgreSQL)
   * and immediately stream a real ZIP archive containing individual PDFs.
   */
  static async generateAndDownloadBulkZip(
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> {
    try {
      const { employeeId, templateKeys, extraData } = req.body || {};
      if (!employeeId) {
        res.status(400).json({ success: false, message: 'employeeId is required' });
        return;
      }

      const result = await EmployeeDocumentService.generateBulkEligibleDocuments({
        employeeId: String(employeeId),
        generatedById: req.user!.userId,
        templateKeys: Array.isArray(templateKeys) ? templateKeys.map(String) : undefined,
        extraData,
      });

      const filesForZip: Array<{ zipFilename: string; absolutePath: string }> = [];
      const empLabel = result.employee.employeeId || result.employee.name;
      for (const d of result.documents) {
        const abs = resolvePrivateEmployeeDocPath(d.pdfPath);
        if (abs && fs.existsSync(abs)) {
          filesForZip.push({
            zipFilename: buildSafeDownloadFilename(empLabel, d.title || d.templateKey, d.documentNumber, 'pdf'),
            absolutePath: abs,
          });
        }
      }

      if (filesForZip.length === 0) {
        res.status(500).json({ success: false, message: 'No PDF files were written to disk' });
        return;
      }

      const buffer = await createEmployeeDocumentsZip(filesForZip);

      await logAudit(
        req,
        'BULK_GENERATE_HR_DOCUMENTS',
        'HR_DOCUMENT',
        result.employee.employeeId || result.employee.id,
        null,
        {
          employeeId: result.employee.id,
          count: result.documents.length,
          documentNumbers: result.documents.map((d) => d.documentNumber),
          directZip: true,
        }
      );

      await logAudit(req, 'DOWNLOAD_HR_DOCUMENT', 'HR_DOCUMENT', 'BULK_ZIP', null, {
        employeeId: result.employee.id,
        count: filesForZip.length,
        documentNumbers: result.documents.map((d) => d.documentNumber),
      });

      const zipFilename = buildSafeDownloadFilename(
        result.employee.employeeId || result.employee.name,
        result.employee.name,
        'All-HR-Documents',
        'zip'
      );

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${zipFilename}"`);
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(buffer);
    } catch (error) {
      handleControllerError(res, error, 'Failed to generate & download all HR documents ZIP');
    }
  }

  /**
   * POST /api/employee-documents/bulk/zip
   */
  static async downloadBatchZip(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const documentIds: string[] = Array.isArray(req.body?.documentIds)
        ? req.body.documentIds.map(String)
        : [];
      if (documentIds.length === 0) {
        res.status(400).json({ success: false, message: 'documentIds array is required' });
        return;
      }

      const docs = await prisma.employeeGeneratedDocument.findMany({
        where: { id: { in: documentIds }, cancelledAt: null },
        include: {
          employeeUser: { select: { id: true, employeeId: true, name: true } },
        },
      });

      const authorizedDocs = [];
      for (const doc of docs) {
        if (await canAccessGeneratedDocument(req.user!, doc)) {
          authorizedDocs.push(doc);
        }
      }

      if (authorizedDocs.length === 0) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: No authorized documents available for ZIP export.',
        });
        return;
      }

      const filesForZip: Array<{ zipFilename: string; absolutePath: string }> = [];
      for (const d of authorizedDocs) {
        const abs = resolvePrivateEmployeeDocPath(d.pdfPath);
        if (abs && fs.existsSync(abs)) {
          const empCode = d.employeeUser.employeeId || d.employeeUser.name;
          filesForZip.push({
            zipFilename: buildSafeDownloadFilename(empCode, d.title || d.templateKey, d.documentNumber, 'pdf'),
            absolutePath: abs,
          });
        }
      }

      if (filesForZip.length === 0) {
        res.status(404).json({ success: false, message: 'PDF files not found on disk' });
        return;
      }

      const buffer = await createEmployeeDocumentsZip(filesForZip);

      await logAudit(req, 'DOWNLOAD_HR_DOCUMENT', 'HR_DOCUMENT', 'BULK_ZIP', null, {
        count: filesForZip.length,
        documentNumbers: authorizedDocs.map((d) => d.documentNumber),
      });

      const zipLabel = authorizedDocs[0]?.employeeUser?.employeeId || 'Employee-Documents';
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${zipLabel}-HR-Documents.zip"`
      );
      res.send(buffer);
    } catch (error) {
      handleControllerError(res, error, 'Failed to download ZIP archive');
    }
  }

  /**
   * GET /api/employee-documents/my
   * Regular employees & staff view ONLY their own officially approved & issued documents.
   */
  static async listMyDocuments(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const docs = await prisma.employeeGeneratedDocument.findMany({
        where: {
          employeeUserId: req.user!.userId,
          status: ApprovalStatus.APPROVED,
          isIssued: true,
          cancelledAt: null,
        },
        include: {
          approvedBy: { select: { id: true, name: true, employeeId: true } },
        },
        orderBy: { issuedAt: 'desc' },
      });

      res.json({ success: true, data: docs });
    } catch (error) {
      handleControllerError(res, error, 'Failed to load your issued HR documents');
    }
  }

  /**
   * GET /api/employee-documents/history
   */
  static async listHistory(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const employeeId = req.query.employeeId ? String(req.query.employeeId) : undefined;
      const statusFilter = req.query.status ? String(req.query.status) : undefined;
      const categoryFilter = req.query.category ? String(req.query.category) : undefined;
      const search = req.query.search ? String(req.query.search).trim() : undefined;

      const caps = await getActorDocCapabilities(req.user!);
      const where: Prisma.EmployeeGeneratedDocumentWhereInput = {};

      if (employeeId) {
        where.employeeUserId = employeeId;
      }
      if (statusFilter && statusFilter !== 'ALL') {
        if (statusFilter === 'CANCELLED') {
          where.cancelledAt = { not: null };
        } else {
          where.status = statusFilter as ApprovalStatus;
          where.cancelledAt = null;
        }
      }
      if (categoryFilter && categoryFilter !== 'ALL') {
        where.category = categoryFilter;
      }
      if (search) {
        where.OR = [
          { documentNumber: { contains: search, mode: 'insensitive' } },
          { title: { contains: search, mode: 'insensitive' } },
          { templateKey: { contains: search, mode: 'insensitive' } },
          { employeeUser: { name: { contains: search, mode: 'insensitive' } } },
          { employeeUser: { employeeId: { contains: search, mode: 'insensitive' } } },
        ];
      }

      // Enforce role-level list scope
      if (req.user!.role === Role.ACCOUNTS && !caps.hasManage && !caps.hasApprove) {
        where.AND = [
          {
            OR: [
              {
                employeeUserId: req.user!.userId,
                isIssued: true,
                status: ApprovalStatus.APPROVED,
                cancelledAt: null,
              },
              {
                templateKey: { in: ACCOUNTS_FINANCIAL_TEMPLATE_KEYS },
                isIssued: true,
                status: ApprovalStatus.APPROVED,
                cancelledAt: null,
              },
            ],
          },
        ];
      } else if (
        req.user!.role !== Role.SUPER_ADMIN &&
        req.user!.role !== Role.ADMIN &&
        !caps.hasManage &&
        !caps.hasApprove &&
        !caps.hasCreate &&
        !caps.hasEdit
      ) {
        where.employeeUserId = req.user!.userId;
        where.isIssued = true;
        where.status = ApprovalStatus.APPROVED;
        where.cancelledAt = null;
      }

      const docs = await prisma.employeeGeneratedDocument.findMany({
        where,
        include: {
          employeeUser: {
            select: {
              id: true,
              employeeId: true,
              name: true,
              email: true,
              employeeProfile: {
                select: { designation: true, department: true, employmentType: true },
              },
            },
          },
          generatedBy: { select: { id: true, name: true, employeeId: true } },
          approvedBy: { select: { id: true, name: true, employeeId: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 150,
      });

      res.json({ success: true, data: docs });
    } catch (error) {
      handleControllerError(res, error, 'Failed to load HR document history');
    }
  }

  /**
   * GET /api/employee-documents/audit-logs
   */
  static async listAuditLogs(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const logs = await prisma.auditLog.findMany({
        where: {
          entity: { in: ['HR_DOCUMENT', 'HR_DOCUMENT_TEMPLATE'] },
        },
        include: {
          user: { select: { id: true, name: true, email: true, role: true, employeeId: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 120,
      });

      res.json({ success: true, data: logs });
    } catch (error) {
      handleControllerError(res, error, 'Failed to fetch HR document audit logs');
    }
  }

  /**
   * GET /api/employee-documents/:id
   */
  static async getDocumentById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const doc = await prisma.employeeGeneratedDocument.findUnique({
        where: { id },
        include: {
          employeeUser: {
            select: {
              id: true,
              employeeId: true,
              name: true,
              email: true,
              phone: true,
              avatarUrl: true,
              employeeProfile: {
                select: { designation: true, department: true, employmentType: true },
              },
            },
          },
          generatedBy: { select: { id: true, name: true, employeeId: true } },
          approvedBy: { select: { id: true, name: true, employeeId: true } },
        },
      });

      if (!doc) {
        res.status(404).json({ success: false, message: 'Document record not found' });
        return;
      }

      const allowed = await canAccessGeneratedDocument(req.user!, doc);
      if (!allowed) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You are not authorized to access this employee document.',
        });
        return;
      }

      const brand = await SettingsService.getBrandInfo();
      const snap =
        doc.snapshotData && typeof doc.snapshotData === 'object'
          ? (doc.snapshotData as Record<string, unknown>)
          : {};
      const placeholders = (snap.placeholders || {}) as Record<string, string>;

      const qrDataUrl =
        doc.pageFormat === 'CR80'
          ? await generateEmployeeQrDataUrl({
              id: placeholders.employee_id || doc.employeeUser.employeeId || doc.employeeUser.id,
              name: placeholders.employee_name || doc.employeeUser.name,
              designation:
                placeholders.designation || doc.employeeUser.employeeProfile?.designation || '',
              department:
                placeholders.department || doc.employeeUser.employeeProfile?.department || '',
              company: placeholders.company_name || brand.name,
              docNo: doc.documentNumber,
            })
          : null;

      res.json({
        success: true,
        data: {
          ...doc,
          placeholders,
          qrDataUrl,
          brandSummary: {
            name: placeholders.company_name || brand.name,
            tagline: brand.tagline,
            address: placeholders.company_address || brand.address,
            phone: brand.phone,
            email: brand.email,
            website: brand.website,
            authorizedSignatory: placeholders.authorized_signatory || brand.authorizedPersonName,
            signatoryDesignation: placeholders.signatory_designation || 'Authorized Signatory',
            hasLogo: Boolean(brand.logoPath),
            hasSignature: Boolean(brand.signaturePath),
            hasStamp: Boolean(brand.stampPath),
          },
        },
      });
    } catch (error) {
      handleControllerError(res, error, 'Failed to fetch employee document');
    }
  }

  /**
   * GET /api/employee-documents/:id/pdf
   */
  static async downloadDocumentPdf(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const doc = await prisma.employeeGeneratedDocument.findUnique({
        where: { id },
        include: {
          employeeUser: { select: { id: true, employeeId: true, name: true } },
        },
      });

      if (!doc) {
        res.status(404).json({ success: false, message: 'Document record not found' });
        return;
      }

      const allowed = await canAccessGeneratedDocument(req.user!, doc);
      if (!allowed) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You are not authorized to download this employee document.',
        });
        return;
      }

      const absPath = resolvePrivateEmployeeDocPath(doc.pdfPath);
      if (!absPath || !fs.existsSync(absPath)) {
        res.status(404).json({ success: false, message: 'Generated PDF file not found on server' });
        return;
      }

      await logAudit(req, 'DOWNLOAD_HR_DOCUMENT', 'HR_DOCUMENT', doc.documentNumber, null, {
        id: doc.id,
        templateKey: doc.templateKey,
        employeeId: doc.employeeUserId,
        isIssued: doc.isIssued,
      });

      const empCode = doc.employeeUser.employeeId || doc.employeeUser.name;
      const filename = buildSafeDownloadFilename(
        empCode,
        doc.title || doc.templateKey,
        doc.documentNumber,
        'pdf'
      );
      const isInline = req.query.inline === '1' || req.query.inline === 'true';

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `${isInline ? 'inline' : 'attachment'}; filename="${filename}"`
      );
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(absPath);
    } catch (error) {
      handleControllerError(res, error, 'Failed to download employee document PDF');
    }
  }

  /**
   * POST /api/employee-documents/:id/submit
   */
  static async submitForApproval(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const existing = await prisma.employeeGeneratedDocument.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ success: false, message: 'Document not found' });
        return;
      }
      if (existing.cancelledAt) {
        res.status(400).json({ success: false, message: 'Cancelled document cannot be submitted' });
        return;
      }
      if (existing.isIssued) {
        res.status(400).json({ success: false, message: 'Document is already approved and issued' });
        return;
      }

      const updated = await prisma.employeeGeneratedDocument.update({
        where: { id },
        data: { status: ApprovalStatus.SUBMITTED },
      });

      await logAudit(req, 'SUBMIT_HR_DOCUMENT', 'HR_DOCUMENT', existing.documentNumber, {
        status: existing.status,
      }, {
        status: updated.status,
      });

      res.json({
        success: true,
        message: 'Document submitted for approval',
        data: updated,
      });
    } catch (error) {
      handleControllerError(res, error, 'Failed to submit document for approval');
    }
  }

  /**
   * POST /api/employee-documents/:id/approve
   */
  static async approveAndIssue(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const comments = req.body?.comments ? String(req.body.comments) : undefined;

      const updated = await EmployeeDocumentService.approveAndIssueDocument(
        id,
        req.user!.userId,
        comments
      );

      await logAudit(
        req,
        'APPROVE_ISSUE_HR_DOCUMENT',
        'HR_DOCUMENT',
        updated.documentNumber,
        { status: ApprovalStatus.DRAFT, isIssued: false },
        { status: updated.status, isIssued: updated.isIssued, approvedById: req.user!.userId }
      );

      res.json({
        success: true,
        message: `${updated.title} (${updated.documentNumber}) has been officially approved, signed, and issued.`,
        data: updated,
      });
    } catch (error) {
      handleControllerError(res, error, 'Failed to approve & issue employee document');
    }
  }

  /**
   * POST /api/employee-documents/:id/reject
   */
  static async rejectDocument(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const reason = String(req.body?.reason || req.body?.comments || 'Rejected during HR review').trim();
      const existing = await prisma.employeeGeneratedDocument.findUnique({ where: { id } });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Document not found' });
        return;
      }
      if (existing.cancelledAt) {
        res.status(400).json({ success: false, message: 'Document is already cancelled' });
        return;
      }

      const updated = await prisma.employeeGeneratedDocument.update({
        where: { id },
        data: {
          status: ApprovalStatus.REJECTED,
          isIssued: false,
          approvalComments: reason,
        },
      });

      await logAudit(
        req,
        'REJECT_HR_DOCUMENT',
        'HR_DOCUMENT',
        existing.documentNumber,
        { status: existing.status },
        { status: updated.status, reason }
      );

      res.json({
        success: true,
        message: 'Document rejected',
        data: updated,
      });
    } catch (error) {
      handleControllerError(res, error, 'Failed to reject employee document');
    }
  }

  /**
   * POST /api/employee-documents/:id/cancel
   */
  static async cancelDocument(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const reason = String(req.body?.reason || 'Cancelled by HR/Admin').trim();
      const existing = await prisma.employeeGeneratedDocument.findUnique({ where: { id } });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Document not found' });
        return;
      }
      if (existing.cancelledAt) {
        res.status(400).json({ success: false, message: 'Document is already cancelled' });
        return;
      }

      const updated = await prisma.employeeGeneratedDocument.update({
        where: { id },
        data: {
          isIssued: false,
          cancelledAt: new Date(),
          cancelReason: reason,
        },
      });

      await logAudit(
        req,
        'CANCEL_HR_DOCUMENT',
        'HR_DOCUMENT',
        existing.documentNumber,
        { status: existing.status, isIssued: existing.isIssued },
        { cancelledAt: updated.cancelledAt, cancelReason: reason, cancelledById: req.user!.userId }
      );

      res.json({
        success: true,
        message: 'Document cancelled',
        data: updated,
      });
    } catch (error) {
      handleControllerError(res, error, 'Failed to cancel employee document');
    }
  }
}
