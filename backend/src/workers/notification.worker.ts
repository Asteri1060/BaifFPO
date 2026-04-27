import { Worker, Job } from 'bullmq';
import { redisConnection } from '../config/queue';
import logger from '../config/logger';
import { notificationsService } from '../modules/notifications/notifications.service';

const notificationWorker = new Worker(
  'notifications',
  async (job: Job) => {
    logger.info(`Processing notification job ${job.id}`);
    
    const { userId, tenantId, title, message, type } = job.data;
    
    try {
      // Data Validation
      if (!userId || !tenantId || !title || !message || !type) {
        logger.error(`Validation failed for notification job ${job.id}: missing required fields`, job.data);
        return; // Skip invalid job without crashing
      }

      // 1. Save to database
      await notificationsService.sendNotification({
        userId,
        tenantId,
        title,
        message,
        type
      });
      
      logger.info(`Notification sent to user ${userId}`);
    } catch (err: any) {
      if (err.name === 'PrismaClientValidationError') {
        logger.error(`Notification job ${job.id} failed Prisma validation:`, err.message);
        return; // Don't retry validation errors as they won't fix themselves
      }
      
      logger.error(`Failed to process notification for user ${userId}:`, err);
      throw err; // Allow BullMQ to retry for other types of errors
    }
  },
  { 
    connection: redisConnection,
    concurrency: 5 
  }
);

notificationWorker.on('completed', (job) => {
  logger.info(`Notification job ${job.id} completed`);
});

notificationWorker.on('failed', (job, err) => {
  logger.error(`Notification job ${job?.id} failed:`, err);
});

export default notificationWorker;
