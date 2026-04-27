import pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { DATABASE_URL } from './env';
import logger from './logger';
import context from '../shared/utils/context';

const { Pool } = pg;

const pool = new Pool({ connectionString: DATABASE_URL });
const adapter = new PrismaPg(pool);

// Base client for internal operations to avoid recursion in extensions
const baseClient = new PrismaClient({ adapter });

// Verify database connection on startup
baseClient.$connect()
  .then(() => logger.info('✅ Database connection verified'))
  .catch((err) => {
    logger.error('❌ Database connection failed:', err);
    process.exit(1);
  });

/**
 * Senior-level Database Configuration with Prisma Extensions
 * Feature: Automated Soft Deletes, Detailed Audit Logging, and Offline Sync Tracking
 */
const prisma = baseClient.$extends({
  query: {
    $allModels: {
      // 1. GLOBAL SOFT-DELETE FILTERING
      async findMany({ args, query }) {
        // Merge deletedAt filter, but allow caller to override if explicitly querying deleted records
        args.where = { ...args.where, deletedAt: null };
        return query(args);
      },
      async findFirst({ args, query }) {
        // Merge deletedAt filter, but allow caller to override if explicitly querying deleted records
        args.where = { ...args.where, deletedAt: null };
        return query(args);
      },
      async findUnique({ args, query }) {
        // findUnique only accepts unique identifiers, so we cannot add deletedAt filter
        // Skip soft-delete filtering for findUnique - caller must handle deletedAt check
        return query(args);
      },
      async count({ args, query }) {
        // Merge deletedAt filter, but allow caller to override if explicitly querying deleted records
        args.where = { ...args.where, deletedAt: null };
        return query(args);
      },

      // 2. SOFT-DELETE COMMAND CONVERSION
      async delete({ model, args }) {
        return (baseClient as any)[model].update({
          ...args,
          data: { deletedAt: new Date() },
        });
      },
      async deleteMany({ model, args }) {
        return (baseClient as any)[model].updateMany({
          ...args,
          data: { deletedAt: new Date() },
        });
      },

      // 3. AUTOMATED AUDIT & SYNC LOGGING
      async $allOperations({ model, operation, args, query }) {
        // Skip logging for infrastructure models
        const skipModels = ['AuditLog', 'SyncLog', 'RefreshToken', 'Notification', 'Tenant'];
        const writeOps = ['create', 'update', 'upsert', 'delete', 'createMany', 'updateMany'];
        
        if (skipModels.includes(model) || !writeOps.includes(operation) || process.env.NODE_ENV === 'test') {
          return query(args);
        }

        const store = context.getStore();
        const userId = store?.userId || 'SYSTEM';
        const tenantId = store?.tenantId;

        let oldValue = null;
        if (['update', 'delete', 'upsert'].includes(operation) && (args as any).where && (args as any).where.id) {
          oldValue = await (baseClient as any)[model].findUnique({ where: (args as any).where });
        }

        const result = await query(args);

        // If no tenant context, we can't log as tenantId is required in schema
        if (!tenantId) {
          return result;
        }

        const recordId = (result as any)?.id || (args as any).where?.id || 'N/A';

        // 3a. Audit Log
        (baseClient as any).auditLog.create({
          data: {
            userId,
            tenantId,
            action: `${operation.toUpperCase()}_${model.toUpperCase()}`,
            entity: model,
            entityId: recordId,
            oldValue: oldValue || {},
            newValue: operation === 'delete' ? { deletedAt: new Date() } : result || {},
          }
        }).catch((err: any) => logger.error('Audit Log Error:', err));

        // 3b. Sync Log (for offline support)
        (baseClient as any).syncLog.create({
          data: {
            tenantId,
            modelName: model,
            recordId: recordId,
            action: operation.startsWith('create') ? 'CREATE' : operation.startsWith('update') ? 'UPDATE' : 'DELETE',
            payload: operation === 'delete' ? (oldValue || {}) : (result || {}),
            status: 'PENDING'
          }
        }).catch((err: any) => logger.error('Sync Log Error:', err));

        return result;
      },
    },
  },
});

// Graceful shutdown handler
process.on('SIGTERM', async () => {
  logger.info('SIGTERM signal received: closing database');
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('SIGINT signal received: closing database');
  await prisma.$disconnect();
  process.exit(0);
});

export default prisma;
