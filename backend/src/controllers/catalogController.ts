import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { logAudit } from '../middleware/auditMiddleware';
import { AutoDatabaseManager } from '../services/autoDatabaseManager';

export class CatalogController {
  // ---------------- Industries Master ----------------
  static async listIndustries(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      await AutoDatabaseManager.ensureSystemIndustries();

      const { search, activeOnly, status } = req.query;
      const where: any = {};

      if (search && String(search).trim()) {
        const q = String(search).trim();
        where.OR = [
          { name: { contains: q, mode: 'insensitive' } },
          { code: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
        ];
      }

      if (activeOnly === 'true' || status === 'ACTIVE') {
        where.isActive = true;
      } else if (status === 'INACTIVE') {
        where.isActive = false;
      }

      const [industries, leadsByIndustryName] = await Promise.all([
        prisma.industry.findMany({
          where,
          include: {
            _count: { select: { leads: true, services: true } },
          },
          orderBy: { name: 'asc' },
        }),
        prisma.lead.groupBy({
          by: ['industryName'],
          _count: { id: true },
        }),
      ]);

      // Map historical leads that match by industryName cleanly
      const nameCountMap = new Map<string, number>();
      for (const row of leadsByIndustryName) {
        if (row.industryName) {
          const key = row.industryName.trim().toLowerCase();
          nameCountMap.set(key, (nameCountMap.get(key) || 0) + row._count.id);
        }
      }

      const enriched = industries.map((ind) => {
        const byName = nameCountMap.get(ind.name.trim().toLowerCase()) || 0;
        const byId = ind._count?.leads || 0;
        return {
          ...ind,
          _count: {
            leads: Math.max(byId, byName),
            services: ind._count?.services || 0,
          },
        };
      });

      res.json({ success: true, data: enriched });
    } catch (error: any) {
      console.error('List industries error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve industries' });
    }
  }

  static async createIndustry(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { name, code, description, isActive = true } = req.body;
      const cleanName = String(name || '').trim();
      if (!cleanName) {
        res.status(400).json({ success: false, message: 'Industry name is required' });
        return;
      }

      const existing = await prisma.industry.findFirst({
        where: { name: { equals: cleanName, mode: 'insensitive' } },
      });
      if (existing) {
        res.status(400).json({
          success: false,
          message: `Industry "${existing.name}" already exists.`,
        });
        return;
      }

      const industry = await prisma.industry.create({
        data: {
          name: cleanName,
          code: code?.trim() || cleanName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8),
          description: description?.trim() || null,
          isActive: Boolean(isActive),
          isSystem: false,
        },
        include: {
          _count: { select: { leads: true, services: true } },
        },
      });

      await logAudit(req, 'CREATE', 'INDUSTRY', industry.id, null, industry);
      res.status(201).json({ success: true, message: 'Industry created successfully', data: industry });
    } catch (error: any) {
      console.error('Create industry error:', error);
      res.status(500).json({ success: false, message: 'Failed to create industry' });
    }
  }

  static async updateIndustry(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { name, code, description, isActive } = req.body;

      const existing = await prisma.industry.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ success: false, message: 'Industry not found' });
        return;
      }

      const cleanName = name !== undefined ? String(name).trim() : existing.name;
      if (!cleanName) {
        res.status(400).json({ success: false, message: 'Industry name cannot be empty' });
        return;
      }

      if (cleanName.toLowerCase() !== existing.name.toLowerCase()) {
        const duplicate = await prisma.industry.findFirst({
          where: {
            id: { not: id },
            name: { equals: cleanName, mode: 'insensitive' },
          },
        });
        if (duplicate) {
          res.status(400).json({
            success: false,
            message: `Another industry named "${duplicate.name}" already exists.`,
          });
          return;
        }
      }

      const updated = await prisma.$transaction(async (tx) => {
        const ind = await tx.industry.update({
          where: { id },
          data: {
            name: cleanName,
            code: code !== undefined ? code?.trim() || null : existing.code,
            description: description !== undefined ? description?.trim() || null : existing.description,
            isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
          },
          include: {
            _count: { select: { leads: true, services: true } },
          },
        });

        // Keep cached Lead.industryName & linked ServiceCatalog.category synchronized
        if (cleanName !== existing.name) {
          await tx.lead.updateMany({
            where: { industryId: id },
            data: { industryName: cleanName },
          });
          await tx.serviceCatalog.updateMany({
            where: { industryId: id },
            data: { category: cleanName },
          });
        }

        return ind;
      });

      await logAudit(req, 'UPDATE', 'INDUSTRY', id, existing, updated);
      res.json({ success: true, message: 'Industry updated successfully', data: updated });
    } catch (error: any) {
      console.error('Update industry error:', error);
      res.status(500).json({ success: false, message: 'Failed to update industry' });
    }
  }

  static async toggleIndustryStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const existing = await prisma.industry.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ success: false, message: 'Industry not found' });
        return;
      }

      const nextActive = req.body.isActive !== undefined ? Boolean(req.body.isActive) : !existing.isActive;
      const updated = await prisma.industry.update({
        where: { id },
        data: { isActive: nextActive },
        include: { _count: { select: { leads: true, services: true } } },
      });

      await logAudit(req, 'UPDATE', 'INDUSTRY_STATUS', id, { isActive: existing.isActive }, { isActive: nextActive });
      res.json({
        success: true,
        message: `Industry "${updated.name}" is now ${nextActive ? 'Active' : 'Inactive'}`,
        data: updated,
      });
    } catch (error: any) {
      console.error('Toggle industry status error:', error);
      res.status(500).json({ success: false, message: 'Failed to update industry status' });
    }
  }

  static async deleteIndustry(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const existing = await prisma.industry.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ success: false, message: 'Industry not found' });
        return;
      }

      // Check linked leads via either industryId or cached industryName
      const linkedLeadsCount = await prisma.lead.count({
        where: {
          OR: [
            { industryId: id },
            { industryName: { equals: existing.name, mode: 'insensitive' } },
          ],
        },
      });

      if (linkedLeadsCount > 0) {
        res.status(400).json({
          success: false,
          message: `Cannot delete "${existing.name}" because it is linked to ${linkedLeadsCount} existing lead(s). Set it to Inactive instead to preserve historical records.`,
        });
        return;
      }

      await prisma.$transaction(async (tx) => {
        await tx.serviceCatalog.updateMany({
          where: { industryId: id },
          data: { industryId: null },
        });
        await tx.industry.delete({ where: { id } });
      });

      await logAudit(req, 'DELETE', 'INDUSTRY', id, existing, null);
      res.json({ success: true, message: `Industry "${existing.name}" deleted successfully` });
    } catch (error: any) {
      console.error('Delete industry error:', error);
      res.status(500).json({ success: false, message: 'Failed to delete industry' });
    }
  }

  // ---------------- Service Catalog & Pricing ----------------
  static async listServices(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { search, industryId, activeOnly, status } = req.query;
      const andConditions: any[] = [];

      if (search && String(search).trim()) {
        const q = String(search).trim();
        andConditions.push({
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { category: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        });
      }

      if (industryId && industryId !== 'ALL') {
        andConditions.push({ industryId: String(industryId) });
      }

      if (activeOnly === 'true' || status === 'ACTIVE') {
        andConditions.push({ isActive: true });
      } else if (status === 'INACTIVE') {
        andConditions.push({ isActive: false });
      }

      const services = await prisma.serviceCatalog.findMany({
        where: andConditions.length > 0 ? { AND: andConditions } : {},
        orderBy: { name: 'asc' },
        include: {
          industry: { select: { id: true, name: true, isActive: true } },
          _count: { select: { leads: true } },
        },
      });

      res.json({ success: true, data: services });
    } catch (error: any) {
      console.error('List services error:', error);
      res.status(500).json({ success: false, message: 'Failed to retrieve services' });
    }
  }

  static async createService(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        name,
        industryId,
        category,
        description,
        basePrice,
        gstPercent = 18,
        deliveryTime,
        isActive = true,
      } = req.body;

      const cleanName = String(name || '').trim();
      if (!cleanName) {
        res.status(400).json({ success: false, message: 'Service name is required' });
        return;
      }

      const existing = await prisma.serviceCatalog.findFirst({
        where: { name: { equals: cleanName, mode: 'insensitive' } },
      });
      if (existing) {
        res.status(400).json({
          success: false,
          message: `Service "${existing.name}" already exists in the catalog.`,
        });
        return;
      }

      const priceNum = Number(basePrice ?? 0);
      const gstNum = Number(gstPercent ?? 18);
      if (!Number.isFinite(priceNum) || priceNum < 0) {
        res.status(400).json({ success: false, message: 'Base price must be a non-negative number' });
        return;
      }
      if (!Number.isFinite(gstNum) || gstNum < 0 || gstNum > 100) {
        res.status(400).json({ success: false, message: 'GST percentage must be between 0 and 100' });
        return;
      }

      let resolvedIndustryId: string | null = null;
      let resolvedCategory = String(category || '').trim() || 'Software & Cloud';

      if (industryId) {
        const ind = await prisma.industry.findUnique({ where: { id: String(industryId) } });
        if (!ind) {
          res.status(400).json({ success: false, message: 'Selected industry does not exist' });
          return;
        }
        resolvedIndustryId = ind.id;
        resolvedCategory = ind.name;
      }

      const service = await prisma.serviceCatalog.create({
        data: {
          name: cleanName,
          industryId: resolvedIndustryId,
          category: resolvedCategory,
          description: description?.trim() || null,
          basePrice: priceNum,
          gstPercent: gstNum,
          deliveryTime: deliveryTime?.trim() || null,
          isActive: Boolean(isActive),
          isSystem: false,
        },
        include: {
          industry: { select: { id: true, name: true, isActive: true } },
          _count: { select: { leads: true } },
        },
      });

      await logAudit(req, 'CREATE', 'SERVICE', service.id, null, service);
      res.status(201).json({ success: true, message: 'Service created successfully', data: service });
    } catch (error: any) {
      console.error('Create service error:', error);
      res.status(500).json({ success: false, message: 'Failed to create service' });
    }
  }

  static async updateService(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const existing = await prisma.serviceCatalog.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ success: false, message: 'Service not found' });
        return;
      }

      const {
        name,
        industryId,
        category,
        description,
        basePrice,
        gstPercent,
        deliveryTime,
        isActive,
      } = req.body;

      const cleanName = name !== undefined ? String(name).trim() : existing.name;
      if (!cleanName) {
        res.status(400).json({ success: false, message: 'Service name is required' });
        return;
      }

      if (cleanName.toLowerCase() !== existing.name.toLowerCase()) {
        const duplicate = await prisma.serviceCatalog.findFirst({
          where: {
            id: { not: id },
            name: { equals: cleanName, mode: 'insensitive' },
          },
        });
        if (duplicate) {
          res.status(400).json({
            success: false,
            message: `Another service named "${duplicate.name}" already exists.`,
          });
          return;
        }
      }

      let resolvedIndustryId = existing.industryId;
      let resolvedCategory = category !== undefined ? String(category).trim() : existing.category;

      if (industryId !== undefined) {
        if (industryId) {
          const ind = await prisma.industry.findUnique({ where: { id: String(industryId) } });
          if (!ind) {
            res.status(400).json({ success: false, message: 'Selected industry does not exist' });
            return;
          }
          resolvedIndustryId = ind.id;
          resolvedCategory = ind.name;
        } else {
          resolvedIndustryId = null;
        }
      }

      const priceNum = basePrice !== undefined ? Number(basePrice) : existing.basePrice;
      const gstNum = gstPercent !== undefined ? Number(gstPercent) : existing.gstPercent;
      if (!Number.isFinite(priceNum) || priceNum < 0) {
        res.status(400).json({ success: false, message: 'Base price must be non-negative' });
        return;
      }
      if (!Number.isFinite(gstNum) || gstNum < 0 || gstNum > 100) {
        res.status(400).json({ success: false, message: 'GST percentage must be between 0 and 100' });
        return;
      }

      const updated = await prisma.serviceCatalog.update({
        where: { id },
        data: {
          name: cleanName,
          industryId: resolvedIndustryId,
          category: resolvedCategory || 'Software & Cloud',
          description: description !== undefined ? description?.trim() || null : existing.description,
          basePrice: priceNum,
          gstPercent: gstNum,
          deliveryTime: deliveryTime !== undefined ? deliveryTime?.trim() || null : existing.deliveryTime,
          isActive: isActive !== undefined ? Boolean(isActive) : existing.isActive,
        },
        include: {
          industry: { select: { id: true, name: true, isActive: true } },
          _count: { select: { leads: true } },
        },
      });

      await logAudit(req, 'UPDATE', 'SERVICE', id, existing, updated);
      res.json({ success: true, message: 'Service updated successfully', data: updated });
    } catch (error: any) {
      console.error('Update service error:', error);
      res.status(500).json({ success: false, message: 'Failed to update service' });
    }
  }

  static async toggleServiceStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const existing = await prisma.serviceCatalog.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ success: false, message: 'Service not found' });
        return;
      }

      const nextActive = req.body.isActive !== undefined ? Boolean(req.body.isActive) : !existing.isActive;
      const updated = await prisma.serviceCatalog.update({
        where: { id },
        data: { isActive: nextActive },
        include: {
          industry: { select: { id: true, name: true, isActive: true } },
          _count: { select: { leads: true } },
        },
      });

      await logAudit(req, 'UPDATE', 'SERVICE_STATUS', id, { isActive: existing.isActive }, { isActive: nextActive });
      res.json({
        success: true,
        message: `Service "${updated.name}" is now ${nextActive ? 'Active' : 'Inactive'}`,
        data: updated,
      });
    } catch (error: any) {
      console.error('Toggle service status error:', error);
      res.status(500).json({ success: false, message: 'Failed to update service status' });
    }
  }

  static async deleteService(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const existing = await prisma.serviceCatalog.findUnique({
        where: { id },
        include: { _count: { select: { leads: true } } },
      });
      if (!existing) {
        res.status(404).json({ success: false, message: 'Service not found' });
        return;
      }

      if ((existing._count?.leads || 0) > 0) {
        res.status(400).json({
          success: false,
          message: `Cannot permanently delete "${existing.name}" because it is linked to ${existing._count.leads} lead(s). Set it to Inactive instead.`,
        });
        return;
      }

      await prisma.serviceCatalog.delete({ where: { id } });
      await logAudit(req, 'DELETE', 'SERVICE', id, existing, null);
      res.json({ success: true, message: `Service "${existing.name}" deleted successfully` });
    } catch (error: any) {
      console.error('Delete service error:', error);
      res.status(500).json({ success: false, message: 'Failed to delete service' });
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

      await logAudit(req, 'UPDATE', 'DOCUMENT_TEMPLATE', id, null, updated);
      res.json({ success: true, message: 'Template updated successfully', data: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update template' });
    }
  }
}
