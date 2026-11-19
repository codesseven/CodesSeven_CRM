import { Router } from 'express';
import { IntegrationController } from '../controllers/integrationController';
import { authenticate } from '../middleware/authMiddleware';
import { requireRoles } from '../middleware/rbacMiddleware';
import { Role } from '@prisma/client';

const router = Router();

// Official WhatsApp Webhooks (Unauthenticated as Meta calls directly)
router.get('/whatsapp/webhook', IntegrationController.verifyWhatsAppWebhook);
router.post('/whatsapp/webhook', IntegrationController.handleWhatsAppWebhookEvent);

// Authenticated integration routes
router.use(authenticate);
router.use(requireRoles(Role.SUPER_ADMIN, Role.ADMIN));

router.get('/logs', IntegrationController.listCommunicationLogs);
router.post('/email/test', IntegrationController.sendTestEmail);
router.post('/whatsapp/test', IntegrationController.sendTestWhatsApp);

export default router;
