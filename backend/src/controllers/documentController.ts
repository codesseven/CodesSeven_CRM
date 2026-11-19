import { Response } from 'express';
import path from 'path';
import fs from 'fs';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { logAudit } from '../middleware/auditMiddleware';

const UPLOAD_DIR = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export class DocumentController {
  static async listDocuments(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { clientId, projectId, leadId, category } = req.query;
      const where: any = {};
      if (clientId) where.clientId = String(clientId);
      if (projectId) where.projectId = String(projectId);
      if (leadId) where.leadId = String(leadId);
      if (category) where.category = String(category);

      const docs = await prisma.document.findMany({
        where,
        include: {
          uploadedBy: { select: { id: true, name: true } },
          client: { select: { id: true, companyName: true } },
          project: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ success: true, data: docs });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve documents' });
    }
  }

  static async uploadDocument(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.file) {
        res.status(400).json({ success: false, message: 'File is required' });
        return;
      }

      const { title, clientId, projectId, leadId, category = 'OTHER', isClientVisible = 'false' } = req.body;

      const safeFilename = `${Date.now()}_${req.file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
      const destPath = path.join(UPLOAD_DIR, safeFilename);

      fs.writeFileSync(destPath, req.file.buffer);

      const doc = await prisma.document.create({
        data: {
          title: title || req.file.originalname,
          fileName: req.file.originalname,
          filePath: safeFilename,
          fileSize: req.file.size,
          mimeType: req.file.mimetype,
          category,
          isClientVisible: isClientVisible === 'true',
          clientId: clientId || null,
          projectId: projectId || null,
          leadId: leadId || null,
          uploadedById: req.user!.userId,
        },
      });

      await logAudit(req, 'UPLOAD_DOCUMENT', 'DOCUMENT', doc.id, null, { title: doc.title, filename: doc.fileName });

      res.status(201).json({ success: true, message: 'File uploaded successfully', data: doc });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to upload document' });
    }
  }

  static async downloadDocument(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const doc = await prisma.document.findUnique({ where: { id } });

      if (!doc) {
        res.status(404).json({ success: false, message: 'Document not found' });
        return;
      }

      const filePath = path.join(UPLOAD_DIR, doc.filePath);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ success: false, message: 'File not found on storage' });
        return;
      }

      res.download(filePath, doc.fileName);
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Download failed' });
    }
  }
}

export class AuditController {
  static async listAuditLogs(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { entity, action, userId, search, page = '1', limit = '50' } = req.query;
      const where: any = {};
      if (entity) where.entity = String(entity);
      if (action) where.action = String(action);
      if (userId) where.userId = String(userId);
      if (search) {
        where.OR = [
          { action: { contains: String(search), mode: 'insensitive' } },
          { entity: { contains: String(search), mode: 'insensitive' } },
          { entityId: { contains: String(search), mode: 'insensitive' } },
          { user: { name: { contains: String(search), mode: 'insensitive' } } },
        ];
      }

      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const take = Math.min(100, Math.max(1, parseInt(String(limit), 10) || 50));
      const skip = (pageNum - 1) * take;

      const [logs, total] = await Promise.all([
        prisma.auditLog.findMany({
          where,
          include: {
            user: { select: { id: true, name: true, employeeId: true, role: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take,
        }),
        prisma.auditLog.count({ where }),
      ]);

      res.json({
        success: true,
        data: logs,
        pagination: {
          total,
          page: pageNum,
          limit: take,
          totalPages: Math.ceil(total / take),
        },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve audit logs' });
    }
  }
}

export class NotificationController {
  static async listNotifications(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const notifications = await prisma.notification.findMany({
        where: { userId: req.user!.userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      });

      res.json({ success: true, data: notifications });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve notifications' });
    }
  }

  static async markAsRead(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      await prisma.notification.update({
        where: { id },
        data: { isRead: true },
      });
      res.json({ success: true, message: 'Marked as read' });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update notification' });
    }
  }
}
