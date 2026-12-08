import { Router } from 'express';
import { FollowUpController } from '../controllers/followUpController';
import { ActivityController } from '../controllers/taskController';
import { authenticate } from '../middleware/authMiddleware';
import { requirePermission, requireStaff } from '../middleware/rbacMiddleware';

const router = Router();

router.use(authenticate);
router.use(['/followups', '/activities'], requireStaff());

// Follow-ups
router.get('/followups', requirePermission('FOLLOWUPS', 'view'), FollowUpController.listFollowUps);
router.get('/followups/analytics', requirePermission('FOLLOWUPS', 'view'), FollowUpController.getAnalytics);
router.get('/followups/reminders', requirePermission('FOLLOWUPS', 'view'), FollowUpController.getReminders);
router.get('/followups/history', requirePermission('FOLLOWUPS', 'view'), FollowUpController.getHistory);
router.get('/followups/export', requirePermission('FOLLOWUPS', 'export'), FollowUpController.exportFollowUps);
router.get('/followups/staff', requirePermission('FOLLOWUPS', 'view'), FollowUpController.listStaff);
router.get('/followups/:id', requirePermission('FOLLOWUPS', 'view'), FollowUpController.getFollowUpById);
router.post('/followups', requirePermission('FOLLOWUPS', 'create'), FollowUpController.createFollowUp);
router.put('/followups/:id', requirePermission('FOLLOWUPS', 'edit'), FollowUpController.updateFollowUp);
router.delete('/followups/:id', requirePermission('FOLLOWUPS', 'delete'), FollowUpController.deleteFollowUp);

// Activities
router.get('/activities', requirePermission('TASKS', 'view'), ActivityController.listActivities);
router.post('/activities', requirePermission('TASKS', 'create'), ActivityController.createActivity);

export default router;
