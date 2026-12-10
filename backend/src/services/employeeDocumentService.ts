import fs from 'fs';
import { ApprovalStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import {
  SYSTEM_DOCUMENT_TEMPLATES,
  SYSTEM_TEMPLATE_MAP,
} from '../config/employeeDocumentTemplates';
import {
  buildEmployeePlaceholderMap,
  EmployeeSnapshotInput,
  isTemplateEligibleForEmployee,
  renderPlaceholderTemplate,
} from './employeeDocumentMapper';
import {
  createEmployeeDocumentsZip,
  generateEmployeeDocumentPDF,
  generateEmployeeQrDataUrl,
  resolvePrivateEmployeeDocPath,
} from './employeeDocumentPdfService';
import { SettingsService } from './settingsService';
import { generateEntityId } from './idGeneratorService';

export const ACCOUNTS_FINANCIAL_TEMPLATE_KEYS = [
  'SALARY_CERTIFICATE',
  'MONTHLY_SALARY_SLIP',
  'INCREMENT_LETTER',
];

export class HrDocError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export class EmployeeDocumentService {
  private static seededOnce = false;

  static async ensureDefaultTemplates(): Promise<void> {
    await prisma.employeeDocumentTemplate.createMany({
      data: SYSTEM_DOCUMENT_TEMPLATES.map((t) => ({
        templateKey: t.templateKey,
        name: t.name,
        category: t.category,
        description: t.description,
        subjectLine: t.subjectLine,
        bodyTemplate: t.bodyTemplate,
        termsTemplate: t.termsTemplate,
        pageFormat: t.pageFormat,
        requiresApproval: t.requiresApproval,
        applicableTypes: t.applicableTypes as Prisma.InputJsonValue,
        extraFields: t.extraFields as unknown as Prisma.InputJsonValue,
        isActive: true,
        isSystem: true,
        displayOrder: t.displayOrder,
      })),
      skipDuplicates: true,
    });
    this.seededOnce = true;
  }

  static async listTemplates(filters?: { category?: string; search?: string; activeOnly?: boolean }) {
    if (!this.seededOnce) {
      await this.ensureDefaultTemplates();
    }

    const where: Prisma.EmployeeDocumentTemplateWhereInput = {};
    if (filters?.activeOnly) where.isActive = true;
    if (filters?.category && filters.category !== 'ALL') {
      where.category = filters.category;
    }
    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { templateKey: { contains: q, mode: 'insensitive' } },
      ];
    }

    return prisma.employeeDocumentTemplate.findMany({
      where,
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
    });
  }

  static async getEmployeeForDocument(employeeIdOrCode: string): Promise<EmployeeSnapshotInput> {
    const clean = String(employeeIdOrCode || '').trim();
    const emp = await prisma.user.findFirst({
      where: {
        role: { not: Role.CLIENT },
        OR: [{ id: clean }, { employeeId: { equals: clean, mode: 'insensitive' } }],
      },
      include: {
        employeeProfile: {
          include: {
            reportingManager: {
              select: { id: true, name: true, employeeId: true },
            },
          },
        },
      },
    });

    if (!emp) {
      throw new HrDocError('Employee not found.', 404);
    }
    return emp;
  }

  static async buildPreview(params: {
    employeeId?: string;
    templateKey: string;
    extraData?: Record<string, unknown>;
    customBody?: string;
    customSubject?: string;
    customTerms?: string;
    customBranding?: Record<string, unknown>;
    isIssued?: boolean;
    documentNumber?: string;
  }) {
    if (!this.seededOnce) {
      await this.ensureDefaultTemplates();
    }

    const template = await prisma.employeeDocumentTemplate.findUnique({
      where: { templateKey: params.templateKey },
    });
    if (!template) {
      throw new HrDocError(`Template "${params.templateKey}" not found.`, 404);
    }

    const brand = await SettingsService.getBrandInfo();
    const emp: EmployeeSnapshotInput = params.employeeId
      ? await this.getEmployeeForDocument(params.employeeId)
      : {
          id: 'sample-employee-id',
          employeeId: 'CS-EMP-SAMPLE',
          name: 'Rajesh Kumar',
          email: 'rajesh.kumar@codesseven.com',
          phone: '+91 98220 12345',
          createdAt: new Date(),
          employeeProfile: {
            designation: 'Senior Software Engineer',
            department: 'Engineering',
            joiningDate: new Date('2025-01-15'),
            employmentType: 'FULL_TIME',
            workLocation: 'Pune, Maharashtra',
            monthlySalary: 65000,
            ctcAnnual: 780000,
            probationPeriod: '3 Months',
            bloodGroup: 'O+',
            address: 'Baner Road, Pune, Maharashtra 411045',
            reportingManager: { id: 'mgr', name: 'Vikram Patil', employeeId: 'CS-EMP-000003' },
          },
        };

    const mergedBranding = {
      ...(template.customBranding && typeof template.customBranding === 'object'
        ? (template.customBranding as Record<string, unknown>)
        : {}),
      ...(params.customBranding || {}),
    };

    const placeholders = buildEmployeePlaceholderMap(emp, brand, {
      documentNumber: params.documentNumber || 'DRAFT-PREVIEW',
      extraData: params.extraData,
      customBranding: mergedBranding,
    });

    const subjectTpl = params.customSubject ?? template.subjectLine ?? template.name;
    const bodyTpl = params.customBody ?? template.bodyTemplate;
    const termsTpl = params.customTerms ?? template.termsTemplate ?? '';

    const resolvedSubject = renderPlaceholderTemplate(subjectTpl, placeholders);
    const resolvedBody = renderPlaceholderTemplate(bodyTpl, placeholders);
    const resolvedTerms = renderPlaceholderTemplate(termsTpl, placeholders);

    const qrDataUrl =
      template.pageFormat === 'CR80'
        ? await generateEmployeeQrDataUrl({
            id: placeholders.employee_id,
            name: placeholders.employee_name,
            designation: placeholders.designation,
            department: placeholders.department,
            company: placeholders.company_name,
            docNo: params.documentNumber || 'PREVIEW',
          })
        : null;

    // Identify which extraFields are genuinely missing from employeeProfile
    const rawExtraFields = Array.isArray(template.extraFields)
      ? (template.extraFields as Array<{
          key: string;
          label: string;
          type: string;
          placeholder?: string;
          defaultValue?: string;
          profileFieldKey?: string;
        }>)
      : [];

    const profRecord = (emp.employeeProfile || {}) as Record<string, unknown>;
    const missingExtraFields = rawExtraFields.filter((f) => {
      if (!f.profileFieldKey) return true;
      const existingVal = profRecord[f.profileFieldKey];
      return existingVal === undefined || existingVal === null || existingVal === '';
    });

    return {
      template,
      employee: {
        id: emp.id,
        employeeId: emp.employeeId,
        name: emp.name,
        email: emp.email,
        phone: emp.phone,
        avatarUrl: emp.avatarUrl,
        designation: emp.employeeProfile?.designation || '',
        department: emp.employeeProfile?.department || '',
        employmentType: emp.employeeProfile?.employmentType || 'FULL_TIME',
      },
      pageFormat: template.pageFormat as 'A4' | 'CR80',
      isIssued: Boolean(params.isIssued),
      resolvedSubject,
      resolvedBody,
      resolvedTerms,
      placeholders,
      qrDataUrl,
      missingExtraFields,
      brandSummary: {
        name: placeholders.company_name,
        tagline: brand.tagline,
        address: placeholders.company_address,
        phone: brand.phone,
        email: brand.email,
        website: brand.website,
        authorizedSignatory: placeholders.authorized_signatory,
        signatoryDesignation: placeholders.signatory_designation,
        hasLogo: Boolean(brand.logoPath),
        hasSignature: Boolean(brand.signaturePath),
        hasStamp: Boolean(brand.stampPath),
      },
    };
  }

  static async generateDocument(params: {
    employeeId: string;
    templateKey: string;
    generatedById: string;
    extraData?: Record<string, unknown>;
  }) {
    if (!this.seededOnce) {
      await this.ensureDefaultTemplates();
    }

    const emp = await this.getEmployeeForDocument(params.employeeId);
    const template = await prisma.employeeDocumentTemplate.findUnique({
      where: { templateKey: params.templateKey },
    });
    if (!template || !template.isActive) {
      throw new HrDocError(`Template "${params.templateKey}" is not active or does not exist.`, 404);
    }

    const brand = await SettingsService.getBrandInfo();
    const documentNumber = await generateEntityId('HR_DOCUMENT');

    const customBranding =
      template.customBranding && typeof template.customBranding === 'object'
        ? (template.customBranding as Record<string, unknown>)
        : null;

    const placeholders = buildEmployeePlaceholderMap(emp, brand, {
      documentNumber,
      extraData: params.extraData,
      customBranding,
    });

    const resolvedSubject = renderPlaceholderTemplate(
      template.subjectLine || template.name,
      placeholders
    );
    const resolvedBody = renderPlaceholderTemplate(template.bodyTemplate, placeholders);
    const resolvedTerms = renderPlaceholderTemplate(template.termsTemplate || '', placeholders);

    // Section 9: Official letters must support draft, approval and issued states.
    // Never automatically issue or sign an official letter without authorized approval.
    const isIssued = false;
    const status = ApprovalStatus.DRAFT;

    const { storagePath } = await generateEmployeeDocumentPDF({
      employeeUserId: emp.id,
      documentNumber,
      templateKey: template.templateKey,
      title: template.name,
      pageFormat: (template.pageFormat as 'A4' | 'CR80') || 'A4',
      isIssued,
      resolvedSubject,
      resolvedBody,
      resolvedTerms,
      placeholders,
      avatarUrl: emp.avatarUrl,
      emergencyContact: emp.employeeProfile?.emergencyContact,
      brand,
    });

    const record = await prisma.employeeGeneratedDocument.create({
      data: {
        documentNumber,
        employeeUserId: emp.id,
        templateId: template.id,
        templateKey: template.templateKey,
        title: template.name,
        category: template.category,
        pageFormat: template.pageFormat,
        status,
        requiresApproval: template.requiresApproval,
        isIssued,
        resolvedSubject,
        resolvedBody,
        resolvedTerms,
        snapshotData: {
          placeholders,
          extraData: params.extraData || {},
          customBranding: customBranding || {},
        } as unknown as Prisma.InputJsonValue,
        pdfPath: storagePath,
        generatedById: params.generatedById,
      },
      include: {
        employeeUser: {
          select: {
            id: true,
            employeeId: true,
            name: true,
            email: true,
            employeeProfile: { select: { designation: true, department: true, employmentType: true } },
          },
        },
        generatedBy: { select: { id: true, name: true, employeeId: true } },
        approvedBy: { select: { id: true, name: true, employeeId: true } },
      },
    });

    return record;
  }

  static async generateBulkEligibleDocuments(params: {
    employeeId: string;
    generatedById: string;
    templateKeys?: string[];
    extraData?: Record<string, unknown>;
  }) {
    if (!this.seededOnce) {
      await this.ensureDefaultTemplates();
    }

    const emp = await this.getEmployeeForDocument(params.employeeId);
    const employmentType = emp.employeeProfile?.employmentType || 'FULL_TIME';
    const allTemplates = await this.listTemplates({ activeOnly: true });

    const selectedTemplates =
      Array.isArray(params.templateKeys) && params.templateKeys.length > 0
        ? allTemplates.filter((t) => params.templateKeys!.includes(t.templateKey))
        : allTemplates.filter((t) =>
            isTemplateEligibleForEmployee(t.applicableTypes, employmentType)
          );

    if (selectedTemplates.length === 0) {
      throw new HrDocError('No eligible active templates found for this employee.', 400);
    }

    const generated = [];
    for (const tpl of selectedTemplates) {
      const doc = await this.generateDocument({
        employeeId: emp.id,
        templateKey: tpl.templateKey,
        generatedById: params.generatedById,
        extraData: params.extraData,
      });
      generated.push(doc);
    }

    return {
      employee: emp,
      documents: generated,
    };
  }

  static async buildZipForDocuments(documentIds: string[], actorRole: Role, actorUserId: string) {
    const docs = await prisma.employeeGeneratedDocument.findMany({
      where: {
        id: { in: documentIds },
        cancelledAt: null,
      },
      include: {
        employeeUser: { select: { id: true, employeeId: true, name: true } },
      },
    });

    const authorizedDocs = docs.filter((doc) => {
      if (actorRole === Role.CLIENT) return false;
      if (actorRole === Role.EMPLOYEE || actorRole === Role.SALES_MANAGER) {
        return doc.employeeUserId === actorUserId && doc.isIssued && doc.status === ApprovalStatus.APPROVED;
      }
      if (actorRole === Role.ACCOUNTS) {
        return (
          (doc.employeeUserId === actorUserId && doc.isIssued) ||
          (ACCOUNTS_FINANCIAL_TEMPLATE_KEYS.includes(doc.templateKey) &&
            doc.isIssued &&
            doc.status === ApprovalStatus.APPROVED)
        );
      }
      return true;
    });

    if (authorizedDocs.length === 0) {
      throw new HrDocError('No authorized documents available to package into ZIP.', 403);
    }

    const filesForZip: Array<{ zipFilename: string; absolutePath: string }> = [];
    for (const d of authorizedDocs) {
      const abs = resolvePrivateEmployeeDocPath(d.pdfPath);
      if (abs && fs.existsSync(abs)) {
        const empCode = d.employeeUser.employeeId || d.employeeUser.name.replace(/\s+/g, '_');
        filesForZip.push({
          zipFilename: `${empCode}-${d.templateKey}-${d.documentNumber}.pdf`,
          absolutePath: abs,
        });
      }
    }

    if (filesForZip.length === 0) {
      throw new HrDocError('Generated PDF files not found on disk.', 404);
    }

    const buffer = await createEmployeeDocumentsZip(filesForZip);
    return { buffer, count: filesForZip.length, docs: authorizedDocs };
  }

  static async approveAndIssueDocument(
    docId: string,
    approverId: string,
    comments?: string
  ) {
    const existing = await prisma.employeeGeneratedDocument.findUnique({
      where: { id: docId },
      include: {
        employeeUser: {
          include: {
            employeeProfile: {
              include: { reportingManager: { select: { id: true, name: true, employeeId: true } } },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new HrDocError('Employee document not found.', 404);
    }
    if (existing.cancelledAt) {
      throw new HrDocError('Cannot approve a cancelled document.', 400);
    }

    const brand = await SettingsService.getBrandInfo();
    const snap =
      existing.snapshotData && typeof existing.snapshotData === 'object'
        ? (existing.snapshotData as Record<string, unknown>)
        : {};
    const placeholders = (snap.placeholders ||
      buildEmployeePlaceholderMap(existing.employeeUser, brand, {
        documentNumber: existing.documentNumber,
        extraData: (snap.extraData as Record<string, unknown>) || {},
        customBranding: (snap.customBranding as Record<string, unknown>) || {},
      })) as Record<string, string>;

    const { storagePath } = await generateEmployeeDocumentPDF({
      employeeUserId: existing.employeeUserId,
      documentNumber: existing.documentNumber,
      templateKey: existing.templateKey,
      title: existing.title,
      pageFormat: (existing.pageFormat as 'A4' | 'CR80') || 'A4',
      isIssued: true,
      resolvedSubject: existing.resolvedSubject || existing.title,
      resolvedBody: existing.resolvedBody,
      resolvedTerms: existing.resolvedTerms || '',
      placeholders,
      avatarUrl: existing.employeeUser.avatarUrl,
      emergencyContact: existing.employeeUser.employeeProfile?.emergencyContact,
      brand,
    });

    const updated = await prisma.employeeGeneratedDocument.update({
      where: { id: existing.id },
      data: {
        status: ApprovalStatus.APPROVED,
        isIssued: true,
        approvedById: approverId,
        approvedAt: new Date(),
        issuedAt: new Date(),
        approvalComments: comments?.trim() || 'Approved & officially issued',
        pdfPath: storagePath,
      },
      include: {
        employeeUser: { select: { id: true, employeeId: true, name: true, email: true } },
        generatedBy: { select: { id: true, name: true, employeeId: true } },
        approvedBy: { select: { id: true, name: true, employeeId: true } },
      },
    });

    await prisma.notification.create({
      data: {
        userId: existing.employeeUserId,
        title: `Official Document Issued: ${existing.title}`,
        message: `Your ${existing.title} (${existing.documentNumber}) has been approved and issued by HR.`,
        type: 'APPROVAL',
        linkUrl: `/employees/${existing.employeeUser.employeeId || existing.employeeUserId}`,
      },
    }).catch(() => {});

    return updated;
  }

  static async resetTemplateToDefault(templateKey: string, updatedById: string) {
    const def = SYSTEM_TEMPLATE_MAP.get(templateKey);
    if (!def) {
      throw new HrDocError(`Unknown system template "${templateKey}".`, 404);
    }

    return prisma.employeeDocumentTemplate.upsert({
      where: { templateKey },
      update: {
        name: def.name,
        category: def.category,
        description: def.description,
        subjectLine: def.subjectLine,
        bodyTemplate: def.bodyTemplate,
        termsTemplate: def.termsTemplate,
        pageFormat: def.pageFormat,
        requiresApproval: def.requiresApproval,
        applicableTypes: def.applicableTypes as Prisma.InputJsonValue,
        extraFields: def.extraFields as unknown as Prisma.InputJsonValue,
        customBranding: Prisma.DbNull,
        isActive: true,
        updatedById,
      },
      create: {
        templateKey: def.templateKey,
        name: def.name,
        category: def.category,
        description: def.description,
        subjectLine: def.subjectLine,
        bodyTemplate: def.bodyTemplate,
        termsTemplate: def.termsTemplate,
        pageFormat: def.pageFormat,
        requiresApproval: def.requiresApproval,
        applicableTypes: def.applicableTypes as Prisma.InputJsonValue,
        extraFields: def.extraFields as unknown as Prisma.InputJsonValue,
        isActive: true,
        isSystem: true,
        displayOrder: def.displayOrder,
        updatedById,
      },
    });
  }
}
