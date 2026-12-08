import { Router } from 'express';
import { TaskController, ActivityController } from '../controllers/taskController';
import { authenticate } from '../middleware/authMiddleware';
import { requirePermission, requireStaff } from '../middleware/rbacMiddleware';
import { taskFilesUploadMiddleware } from '../middleware/taskUploadMiddleware';

const router = Router();

// All task routes require authentication and staff role
router.use(authenticate);
router.use(requireStaff());

router.get('/', requirePermission('TASKS', 'view'), TaskController.listTasks);
router.get('/staff', requirePermission('TASKS', 'view'), TaskController.getStaff);
router.get('/analytics', requirePermission('TASKS', 'view'), TaskController.getTaskAnalytics);

router.get('/system/activities', requirePermission('TASKS', 'view'), ActivityController.listActivities);
router.post('/system/activities', requirePermission('TASKS', 'create'), ActivityController.createActivity);

router.get('/:id', requirePermission('TASKS', 'view'), TaskController.getTaskById);
router.post('/', requirePermission('TASKS', 'create'), taskFilesUploadMiddleware, TaskController.createTask);
router.put('/:id', requirePermission('TASKS', 'edit'), TaskController.updateTask);
router.patch('/:id/my-progress', requirePermission('TASKS', 'edit'), TaskController.updateMyProgress);
router.post('/:id/submit-review', requirePermission('TASKS', 'edit'), TaskController.submitForReview);
router.post('/:id/review', requirePermission('TASKS', 'manage'), TaskController.reviewTask);
router.post('/:id/activities', requirePermission('TASKS', 'edit'), TaskController.addTaskActivity);
router.post('/:id/attachments', requirePermission('TASKS', 'edit'), taskFilesUploadMiddleware, TaskController.uploadAttachments);
router.get('/:id/attachments/:attachmentId', requirePermission('TASKS', 'view'), TaskController.serveAttachment);
router.delete('/:id', requirePermission('TASKS', 'delete'), TaskController.deleteTask);

export default router;
