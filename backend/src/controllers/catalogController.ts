import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { logAudit } from '../middleware/auditMiddleware';

export class CatalogController {
  // ---------------- Industries ----------------
  static async listIndustries(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const industries = await prisma.industry.findMany({
        orderBy: { name: 'asc' },
        include: {
          _count: { select: { leads: true } },
        },
      });
      res.json({ success: true, data: industries });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve industries' });
    }
  }

  static async createIndustry(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { name, code, description } = req.body;
      if (!name) {
        res.status(400).json({ success: false, message: 'Industry name is required' });
        return;
      }

      const existing = await prisma.industry.findUnique({ where: { name } });
      if (existing) {
        res.status(400).json({ success: false, message: 'Industry already exists' });
        return;
      }

      const industry = await prisma.industry.create({
        data: {
          name,
          code: code || name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8),
          description,
          isSystem: false,
        },
      });

      await logAudit(req, 'CREATE', 'INDUSTRY', industry.id, null, industry);
      res.status(201).json({ success: true, message: 'Industry created successfully', data: industry });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to create industry' });
    }
  }

  static async updateIndustry(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { name, description } = req.body;

      const updated = await prisma.industry.update({
        where: { id },
        data: { name, description },
      });

      res.json({ success: true, message: 'Industry updated', data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update industry' });
    }
  }

  static async deleteIndustry(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      await prisma.industry.delete({ where: { id } });
      res.json({ success: true, message: 'Industry deleted successfully' });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to delete industry' });
    }
  }

  // ---------------- Services ----------------
  static async listServices(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const services = await prisma.serviceCatalog.findMany({
        orderBy: { name: 'asc' },
        include: {
          _count: { select: { leads: true } },
        },
      });
      res.json({ success: true, data: services });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve services' });
    }
  }

  static async createService(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { name, category, description, basePrice } = req.body;
      if (!name) {
        res.status(400).json({ success: false, message: 'Service name is required' });
        return;
      }

      const service = await prisma.serviceCatalog.create({
        data: {
          name,
          category: category || 'Software',
          description,
          basePrice: basePrice ? Number(basePrice) : 0,
          isSystem: false,
        },
      });

      await logAudit(req, 'CREATE', 'SERVICE', service.id, null, service);
      res.status(201).json({ success: true, message: 'Service created successfully', data: service });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to create service' });
    }
  }

  static async updateService(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { name, category, description, basePrice } = req.body;

      const updated = await prisma.serviceCatalog.update({
        where: { id },
        data: {
          name,
          category,
          description,
          basePrice: basePrice !== undefined ? Number(basePrice) : undefined,
        },
      });

      res.json({ success: true, message: 'Service updated', data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update service' });
    }
  }

  // ---------------- Dropdown Options ----------------
  static async listDropdowns(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { category } = req.query;
      const where = category ? { category: String(category) } : {};

      const dropdowns = await prisma.dropdownOption.findMany({
        where,
        orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }],
      });

      res.json({ success: true, data: dropdowns });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve dropdown options' });
    }
  }

  static async createDropdownOption(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { category, label, value, sortOrder } = req.body;
      if (!category || !label || !value) {
        res.status(400).json({ success: false, message: 'Category, label and value are required' });
        return;
      }

      const opt = await prisma.dropdownOption.upsert({
        where: { category_value: { category, value } },
        update: { label, sortOrder: sortOrder || 0 },
        create: { category, label, value, sortOrder: sortOrder || 0 },
      });

      res.status(201).json({ success: true, message: 'Dropdown option saved', data: opt });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to save dropdown option' });
    }
  }

  // ---------------- Document Templates ----------------
  static async listTemplates(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const templates = await prisma.documentTemplate.findMany({
        orderBy: { name: 'asc' },
      });
      res.json({ success: true, data: templates });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve document templates' });
    }
  }

  static async updateTemplate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { defaultScope, defaultFeatures, defaultDeliverables, defaultTerms, defaultTimeline, basePrice } = req.body;

      const updated = await prisma.documentTemplate.update({
        where: { id },
        data: {
          defaultScope,
          defaultFeatures,
          defaultDeliverables,
          defaultTerms,
          defaultTimeline,
          basePrice: basePrice !== undefined ? Number(basePrice) : undefined,
        },
      });

      res.json({ success: true, message: 'Template updated successfully', data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update template' });
    }
  }
}
