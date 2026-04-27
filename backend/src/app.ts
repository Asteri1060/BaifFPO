import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { NODE_ENV, RATE_LIMIT_WINDOW, RATE_LIMIT_MAX, CORS_ORIGIN } from './config/env';
import errorMiddleware from './middlewares/error.middleware';
import { NotFoundError } from './shared/utils/errors';

// Module Routes
import authRoutes from './modules/auth/auth.routes';
import usersRoutes from './modules/users/users.routes';
import farmerRoutes from './modules/farmers/farmer.routes';
import fpoRoutes from './modules/fpo/fpo.routes';
import demandRoutes from './modules/demands/demand.routes';
import supplierRoutes from './modules/suppliers/supplier.routes';
import buyerRoutes from './modules/buyers/buyer.routes';
import inventoryRoutes from './modules/inventory/inventory.routes';
import produceRoutes from './modules/produce/produce.routes';
import salesRoutes from './modules/sales/sales.routes';
import purchaseOrderRoutes from './modules/procurement/procurement.routes';
import financeRoutes from './modules/finance/finance.routes';
import dashboardRoutes from './modules/dashboard/dashboard.routes';
import notificationRoutes from './modules/notifications/notifications.routes';
import reportRoutes from './modules/reports/report.routes';
import auditRoutes from './modules/audit/audit.routes';
import healthRoutes from './modules/health/health.routes';

// Swagger
import { swaggerSpec, swaggerUi } from './config/swagger';

// Shared Middlewares
import authMiddleware from './shared/middleware/auth.middleware';
import { tenantMiddleware } from './middlewares/tenant.middleware';
import { deviceMiddleware } from './middlewares/device.middleware';

const app = express();

// ─── Global Middlewares ──────────────────────────────────────────────────────

app.use(helmet());
app.use(cors({ origin: CORS_ORIGIN, credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate Limiting
const limiter = rateLimit({
  windowMs: RATE_LIMIT_WINDOW,
  max: RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});
app.use('/api/', limiter);

// Multi-tenant Context
app.use(tenantMiddleware);

// Device Tracking
app.use(deviceMiddleware);

// Logging
if (NODE_ENV === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Static file serving for uploads
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// ─── Swagger Docs ────────────────────────────────────────────────────────────

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'FPO Platform API Docs',
}));

// ─── Health Check ────────────────────────────────────────────────────────────

app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'UP',
    timestamp: new Date(),
    environment: NODE_ENV,
    version: '2.0.0',
  });
});

// ─── Public Routes ───────────────────────────────────────────────────────────

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/health', healthRoutes);

// ─── Protected Routes ────────────────────────────────────────────────────────

app.use('/api/v1/users', authMiddleware, usersRoutes);
app.use('/api/v1/farmers', authMiddleware, farmerRoutes);
app.use('/api/v1/fpos', authMiddleware, fpoRoutes);
app.use('/api/v1/demands', authMiddleware, demandRoutes);
app.use('/api/v1/suppliers', authMiddleware, supplierRoutes);
app.use('/api/v1/buyers', authMiddleware, buyerRoutes);
app.use('/api/v1/inventory', authMiddleware, inventoryRoutes);
app.use('/api/v1/produce', authMiddleware, produceRoutes);
app.use('/api/v1/sales', authMiddleware, salesRoutes);
app.use('/api/v1/procurement', authMiddleware, purchaseOrderRoutes);
app.use('/api/v1/finance', authMiddleware, financeRoutes);
app.use('/api/v1/dashboard', authMiddleware, dashboardRoutes);
app.use('/api/v1/notifications', authMiddleware, notificationRoutes);
app.use('/api/v1/reports', authMiddleware, reportRoutes);
app.use('/api/v1/audit', authMiddleware, auditRoutes);

// ─── 404 Handler ─────────────────────────────────────────────────────────────

app.use('*', (req: Request, _res: Response, next: NextFunction) => {
  next(new NotFoundError(`Route ${req.originalUrl} not found on this server`));
});

// ─── Global Error Handler ────────────────────────────────────────────────────

app.use(errorMiddleware);

export default app;
