import { Worker, Job } from 'bullmq';
import redisConnection from '../config/redis';
import prisma from '../config/db';
import logger from '../config/logger';

export interface ReportJobData {
  tenantId: string;
  requestedBy: string;
  reportType: 'FARMER_REPORT' | 'CROP_SALES' | 'PROCUREMENT_REPORT' | 'VILLAGE_PERFORMANCE';
  filters?: Record<string, any>;
  format?: 'PDF' | 'EXCEL';
}

/**
 * Report Worker — Async processing for all report generation tasks.
 * Maps to the 'Celery / BullMQ (Async Processing)' + Report queue node
 * in the architecture diagram.
 */
const reportWorker = new Worker<ReportJobData>(
  'report-queue',
  async (job: Job<ReportJobData>) => {
    const { tenantId, requestedBy, reportType, filters, format = 'PDF' } = job.data;

    try {
      logger.info(`[ReportWorker] Processing job ${job.id}: ${reportType} for tenant ${tenantId}`);

      // 1. Update job status to PROCESSING in QueueJob table (Safe check)
      try {
        await prisma.queueJob.updateMany({
          where: { 
            tenantId, 
            data: { path: ['jobId'], equals: job.id } as any 
          },
          data: { status: 'PROCESSING' },
        });
      } catch (e) {
        // Silently fail if QueueJob tracking is not configured correctly
        logger.debug(`[ReportWorker] QueueJob tracking update failed (likely missing record): ${job.id}`);
      }

      let reportData: any;

      // 2. Aggregate data based on report type
      switch (reportType) {
        case 'FARMER_REPORT':
          reportData = await prisma.farmer.findMany({
            where: { user: { tenantId }, deletedAt: null },
            include: { user: true, village: true },
          });
          break;

        case 'CROP_SALES':
          reportData = await prisma.produceListing.findMany({
            where: { farmer: { user: { tenantId } }, ...filters },
            include: { crop: true },
          });
          break;

        case 'PROCUREMENT_REPORT':
          reportData = await prisma.purchaseOrder.findMany({
            where: { ...filters },
            include: { items: true },
          });
          break;

        case 'VILLAGE_PERFORMANCE':
          reportData = await prisma.village.findMany({
            where: { ...filters },
          });
          break;

        default:
          throw new Error(`Unknown report type: ${reportType}`);
      }

      // 3. Log job completion
      logger.info(`[ReportWorker] Job ${job.id} (${reportType}) completed. Records: ${reportData?.length ?? 0}`);

      // 4. Mark completed (Safe check)
      try {
        await prisma.queueJob.updateMany({
          where: { 
            tenantId, 
            data: { path: ['jobId'], equals: job.id } as any 
          },
          data: { status: 'COMPLETED' },
        });
      } catch (e) {
        logger.debug(`[ReportWorker] QueueJob completion update failed: ${job.id}`);
      }

      return { reportType, recordCount: reportData?.length ?? 0, format };
    } catch (error: any) {
      if (error.name === 'PrismaClientValidationError') {
        logger.error(`[ReportWorker] Job ${job.id} failed Prisma validation: ${error.message}`);
        // Don't throw if it's a validation error that will just re-crash the server on retry
        return { error: 'Validation failed', message: error.message };
      }

      logger.error(`[ReportWorker] Job ${job.id} failed: ${error.message}`);
      
      try {
        await prisma.queueJob.updateMany({
          where: { 
            tenantId, 
            data: { path: ['jobId'], equals: job.id } as any 
          },
          data: { status: 'FAILED', error: error.message },
        });
      } catch (e) {}

      throw error;
    }
  },
  {
    connection: redisConnection,
    concurrency: 3,
    limiter: { max: 10, duration: 60_000 },
  }
);

reportWorker.on('completed', (job) => {
  logger.info(`[ReportWorker] Job ${job.id} completed successfully`);
});

reportWorker.on('failed', (job, err) => {
  logger.error(`[ReportWorker] Job ${job?.id} failed: ${err.message}`);
});

export default reportWorker;
