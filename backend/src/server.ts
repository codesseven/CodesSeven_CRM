import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { AutoDatabaseManager } from './services/autoDatabaseManager';

// Load environment variables
dotenv.config();

// Route Imports
import authRoutes from './routes/authRoutes';
import userRoutes from './routes/userRoutes';
import leadRoutes from './routes/leadRoutes';
import clientRoutes from './routes/clientRoutes';
import catalogRoutes from './routes/catalogRoutes';
import followUpRoutes from './routes/followUpRoutes';
import proposalRoutes from './routes/proposalRoutes';
import quotationRoutes from './routes/quotationRoutes';
import financeRoutes from './routes/financeRoutes';
import projectRoutes from './routes/projectRoutes';
import taskRoutes from './routes/taskRoutes';
import clientPortalRoutes from './routes/clientPortalRoutes';
import dashboardRoutes from './routes/dashboardRoutes';
import migrationRoutes from './routes/migrationRoutes';
import integrationRoutes from './routes/integrationRoutes';
import settingsRoutes from './routes/settingsRoutes';
import reportRoutes from './routes/reportRoutes';
import rbacRoutes from './routes/rbacRoutes';
import employeeDocumentRoutes from './routes/employeeDocumentRoutes';
import { SettingsController } from './controllers/settingsController';

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 5000;

// Security Middlewares
app.use(helmet({ crossOriginResourcePolicy: false, contentSecurityPolicy: false }));

const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'https://crm.codesseven.com',
  'https://codesseven.com',
  process.env.APP_URL,
].filter(Boolean) as string[];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, or server-to-server)
      if (!origin || allowedOrigins.includes(origin) || origin.endsWith('.codesseven.com')) {
        callback(null, true);
      } else {
        callback(null, true); // Permissive in dev/staging
      }
    },
    credentials: true,
    exposedHeaders: ['Content-Disposition', 'Content-Type', 'X-Document-Id', 'X-Document-Number'],
  })
);

// Rate Limiter
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1500, // Limit each IP to 1500 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests from this IP, please try again later.' },
});
app.use('/api', limiter);

// Body Parsers
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

// Static brand assets and uploads
const brandAssetsPath = path.resolve(__dirname, '../../brand-assets');
app.use('/brand-assets', express.static(brandAssetsPath));
app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));
app.use(
  '/storage',
  (req: Request, res: Response, next: NextFunction) => {
    if (/^\/Invoice-/i.test(req.path)) {
      res.status(401).json({ success: false, message: 'Authentication required. No token provided.' });
      return;
    }
    next();
  },
  express.static(path.resolve(__dirname, '../storage'))
);

// Health Check Endpoint
app.get('/api/health', async (req: Request, res: Response) => {
  try {
    const dbDiagnostics = await AutoDatabaseManager.getDatabaseDiagnostics();
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      service: 'CodesSeven CRM API',
      version: '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      database: dbDiagnostics,
    });
  } catch (err: any) {
    res.status(503).json({
      status: 'degraded',
      timestamp: new Date().toISOString(),
      service: 'CodesSeven CRM API',
      error: err.message,
    });
  }
});

app.get('/api/health/db', async (req: Request, res: Response) => {
  try {
    const diagnostics = await AutoDatabaseManager.getDatabaseDiagnostics();
    res.json({ success: true, ...diagnostics });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Public branding metadata & company logo (accessible before login and on <img> tags)
app.get('/api/settings/public-branding', SettingsController.getPublicBranding);
app.get('/api/settings/brand-assets/logo', (req: Request, res: Response) => {
  (req.params as Record<string, string>).assetType = 'logo';
  return SettingsController.getBrandAsset(req, res);
});

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api', followUpRoutes);
app.use('/api/proposals', proposalRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/portal', clientPortalRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/migration', migrationRoutes);
app.use('/api/integrations', integrationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/rbac', rbacRoutes);
app.use('/api/employee-documents', employeeDocumentRoutes);
app.use('/api', settingsRoutes);

// Serve built Frontend SPA in single-service deployments (e.g. Render)
const frontendDistPath = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath));
  app.get('*', (req: Request, res: Response, next: NextFunction) => {
    if (
      req.path === '/api' ||
      req.path.startsWith('/api/') ||
      req.path.startsWith('/storage/') ||
      req.path.startsWith('/uploads/') ||
      req.path.startsWith('/brand-assets/')
    ) {
      return next();
    }
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
}

// Global Error Handler
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error('Unhandled Server Error:', err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' ? { stack: err.stack } : {}),
  });
});

// Start Server
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, async () => {
    console.log(`====================================================`);
    console.log(`🚀 CodesSeven Technologies CRM API Server Started`);
    console.log(`📍 Port: ${PORT}`);
    console.log(`🌐 Base URL: http://localhost:${PORT}`);
    console.log(`🛡️  Mode: ${process.env.NODE_ENV || 'development'}`);
    console.log(`====================================================`);

    try {
      await AutoDatabaseManager.initialize();
    } catch (error) {
      console.error('Fatal Auto-Database Initialization Error:', error);
    }
  });
}

export default app;
