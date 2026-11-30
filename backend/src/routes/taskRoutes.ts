import { Router } from 'express';
import { TaskController, ActivityController } from '../controllers/taskController';
import { authenticate } from '../middleware/authMiddleware';
import { requireRoles } from '../middleware/rbacMiddleware';
import { Role } from '@prisma/client';

const router = Router();

// All task routes require authentication
router.use(authenticate);

// 1. List tasks with strict server-side scoping
router.get('/', TaskController.listTasks);

// 2. Fetch active staff / employees for assignment dropdowns
router.get('/staff', TaskController.getStaff);

// 3. Task & Project role-based analytics
router.get('/analytics', TaskController.getTaskAnalytics);

// 4. Get single task by ID (Strict ownership validation)
router.get('/:id', TaskController.getTaskById);

// 5. Create new task (Super Admin / Admin can assign to anyone; employee assigns to self)
router.post('/', TaskController.createTask);

// 6. Update task (Super Admin edits all; Employee can only update status/remarks of own task)
router.put('/:id', TaskController.updateTask);

// 7. Submit task for Admin Review (Assigned employee)
router.post('/:id/submit-review', TaskController.submitForReview);

// 8. Admin review: Approve or Reject (Super Admin & Admin only)
router.post('/:id/review', requireRoles(Role.SUPER_ADMIN, Role.ADMIN), TaskController.reviewTask);

// 9. Add task progress remarks, notes or attachment
router.post('/:id/activities', TaskController.addTaskActivity);

// 10. Delete task (Super Admin & Admin only - 403 for employees)
router.delete('/:id', TaskController.deleteTask);

// 11. Legacy CRM activity routes
router.get('/system/activities', ActivityController.listActivities);
router.post('/system/activities', ActivityController.createActivity);

export default router;
