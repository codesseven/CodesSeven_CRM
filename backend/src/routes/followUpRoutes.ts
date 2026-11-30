import { Router } from 'express';
import { FollowUpController } from '../controllers/followUpController';
import { TaskController, ActivityController } from '../controllers/taskController';
import { authenticate } from '../middleware/authMiddleware';
import { requireStaff } from '../middleware/rbacMiddleware';

const router = Router();

router.use(authenticate);
router.use(['/followups', '/tasks', '/activities'], requireStaff());

// Follow-ups
router.get('/followups', FollowUpController.listFollowUps);
router.get('/followups/analytics', FollowUpController.getAnalytics);
router.get('/followups/reminders', FollowUpController.getReminders);
router.get('/followups/history', FollowUpController.getHistory);
router.get('/followups/export', FollowUpController.exportFollowUps);
router.get('/followups/staff', FollowUpController.listStaff);
router.get('/followups/:id', FollowUpController.getFollowUpById);
router.post('/followups', FollowUpController.createFollowUp);
router.put('/followups/:id', FollowUpController.updateFollowUp);
router.delete('/followups/:id', FollowUpController.deleteFollowUp);

// Tasks
router.get('/tasks', TaskController.listTasks);
router.post('/tasks', TaskController.createTask);
router.put('/tasks/:id', TaskController.updateTask);
router.delete('/tasks/:id', TaskController.deleteTask);

// Activities
router.get('/activities', ActivityController.listActivities);
router.post('/activities', ActivityController.createActivity);

export default router;
