import { Router } from 'express';
import { IntegrationController } from '../controllers/integrationController';
import { authenticate } from '../middleware/authMiddleware';
import { requirePermission, requireStaff } from '../middleware/rbacMiddleware';

const router = Router();

// Official WhatsApp Webhooks (Unauthenticated as Meta calls directly)
router.get('/whatsapp/webhook', IntegrationController.verifyWhatsAppWebhook);
router.post('/whatsapp/webhook', IntegrationController.handleWhatsAppWebhookEvent);

// Authenticated integration routes (enforced by effective RBAC permissions)
router.use(authenticate);
router.use(requireStaff());

router.get('/logs', requirePermission('COMMUNICATIONS', 'view'), IntegrationController.listCommunicationLogs);
router.post('/email/test', requirePermission('SETTINGS_EMAIL', 'edit'), IntegrationController.sendTestEmail);
router.post('/whatsapp/test', requirePermission('SETTINGS_WHATSAPP', 'edit'), IntegrationController.sendTestWhatsApp);

export default router;
