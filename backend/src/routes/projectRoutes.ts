import { Router } from 'express';
import { ProjectController } from '../controllers/projectController';
import { authenticate } from '../middleware/authMiddleware';
import { requirePermission, requireStaff } from '../middleware/rbacMiddleware';
import { projectFilesUploadMiddleware } from '../middleware/projectUploadMiddleware';

const router = Router();

router.use(authenticate);
router.use(requireStaff());

router.get('/', requirePermission('PROJECTS', 'view'), ProjectController.listProjects);
router.get('/:id', requirePermission('PROJECTS', 'view'), ProjectController.getProjectById);

router.post('/', requirePermission('PROJECTS', 'create'), ProjectController.createProject);
router.put('/:id', requirePermission('PROJECTS', 'edit'), ProjectController.updateProject);
router.delete('/:id', requirePermission('PROJECTS', 'delete'), ProjectController.deleteProject);

// Team Management
router.patch('/:id/team', requirePermission('PROJECTS', 'manage'), ProjectController.updateProjectTeam);

// Milestones
router.post('/:id/milestones', requirePermission('PROJECTS', 'edit'), ProjectController.addMilestone);
router.put('/milestones/:milestoneId', requirePermission('PROJECTS', 'edit'), ProjectController.updateMilestone);
router.delete('/milestones/:milestoneId', requirePermission('PROJECTS', 'edit'), ProjectController.deleteMilestone);

// Budget & Project Expenses
router.post('/:id/expenses', requirePermission('PROJECTS', 'edit'), ProjectController.addExpense);
router.delete('/expenses/:expenseId', requirePermission('PROJECTS', 'edit'), ProjectController.deleteExpense);

// Secure Private Project Documents
router.post('/:id/documents', requirePermission('PROJECTS', 'edit'), projectFilesUploadMiddleware, ProjectController.uploadProjectDocuments);
router.get('/:id/documents/:docId', requirePermission('PROJECTS', 'view'), ProjectController.downloadProjectDocument);
router.delete('/:id/documents/:docId', requirePermission('PROJECTS', 'edit'), ProjectController.deleteProjectDocument);

// Project Activity Timeline entries
router.post('/:id/activities', requirePermission('PROJECTS', 'edit'), ProjectController.addProjectActivity);

// Reporting & Analytics Exports (PDF & Excel)
router.get('/:id/report/pdf', requirePermission('PROJECTS', 'export'), ProjectController.exportProjectReportPDF);
router.get('/:id/report/excel', requirePermission('PROJECTS', 'export'), ProjectController.exportProjectReportExcel);

export default router;
