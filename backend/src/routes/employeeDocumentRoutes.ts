import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware';
import {
  requireAnyPermission,
  requirePermission,
  requireStaff,
} from '../middleware/rbacMiddleware';
import { EmployeeDocumentController } from '../controllers/employeeDocumentController';

const router = Router();

// Strictly staff-only — CLIENT role always receives 403
router.use(authenticate, requireStaff());

// Shared branding & self-service own issued documents
router.get('/branding', EmployeeDocumentController.getBrandingSummary);
router.get('/brand-asset/:assetType', EmployeeDocumentController.streamBrandAsset);
router.get('/my', EmployeeDocumentController.listMyDocuments);

// Templates
router.get(
  '/templates',
  requireAnyPermission([
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'view' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'create' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'manage' },
  ]),
  EmployeeDocumentController.listTemplates
);

router.put(
  '/templates/:templateKey',
  requirePermission('EMPLOYEE_DOCUMENTS', 'manage'),
  EmployeeDocumentController.updateTemplate
);

router.post(
  '/templates/:templateKey/reset',
  requirePermission('EMPLOYEE_DOCUMENTS', 'manage'),
  EmployeeDocumentController.resetTemplate
);

router.post(
  '/templates/:templateKey/sample-preview',
  requirePermission('EMPLOYEE_DOCUMENTS', 'manage'),
  EmployeeDocumentController.samplePreviewTemplate
);

// Preview & Generation
router.post(
  '/preview',
  requireAnyPermission([
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'view' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'create' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'manage' },
  ]),
  EmployeeDocumentController.previewDocument
);

router.post(
  '/generate',
  requireAnyPermission([
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'create' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'manage' },
  ]),
  EmployeeDocumentController.generateDocument
);

router.post(
  '/direct-pdf',
  requireAnyPermission([
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'create' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'export' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'manage' },
  ]),
  EmployeeDocumentController.generateAndStreamDirectPdf
);

router.post(
  '/bulk-generate',
  requireAnyPermission([
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'create' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'manage' },
  ]),
  EmployeeDocumentController.generateBulkDocuments
);

router.post(
  '/bulk-download-zip',
  requireAnyPermission([
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'create' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'export' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'manage' },
  ]),
  EmployeeDocumentController.generateAndDownloadBulkZip
);

router.post(
  '/bulk/zip',
  requireAnyPermission([
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'export' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'view' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'manage' },
  ]),
  EmployeeDocumentController.downloadBatchZip
);

// History & Audit
router.get(
  '/history',
  requireAnyPermission([
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'view' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'manage' },
  ]),
  EmployeeDocumentController.listHistory
);

router.get(
  '/audit-logs',
  requireAnyPermission([
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'view' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'manage' },
  ]),
  EmployeeDocumentController.listAuditLogs
);

// Document Approval & Issuance Lifecycle
router.post(
  '/:id/submit',
  requireAnyPermission([
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'create' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'edit' },
    { moduleKey: 'EMPLOYEE_DOCUMENTS', action: 'manage' },
  ]),
  EmployeeDocumentController.submitForApproval
);

router.post(
  '/:id/approve',
  requirePermission('EMPLOYEE_DOCUMENTS', 'manage'),
  EmployeeDocumentController.approveAndIssue
);

router.post(
  '/:id/reject',
  requirePermission('EMPLOYEE_DOCUMENTS', 'manage'),
  EmployeeDocumentController.rejectDocument
);

router.post(
  '/:id/cancel',
  requirePermission('EMPLOYEE_DOCUMENTS', 'manage'),
  EmployeeDocumentController.cancelDocument
);

// Single document preview & PDF download (controller verifies own issued / ACCOUNTS financial / HR RBAC)
router.get('/:id', EmployeeDocumentController.getDocumentById);
router.get('/:id/pdf', EmployeeDocumentController.downloadDocumentPdf);
router.post('/:id/pdf', EmployeeDocumentController.downloadDocumentPdf);

export default router;
