import { Queue, ConnectionOptions } from 'bullmq';
import { REDIS_HOST, REDIS_PORT, REDIS_PASSWORD } from './env';
import logger from './logger';

export const redisConnection: ConnectionOptions = {
  host: REDIS_HOST,
  port: REDIS_PORT,
  password: REDIS_PASSWORD,
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
};

// Define Queues
export const notificationQueue = new Queue('notifications', { connection: redisConnection });
export const reportQueue = new Queue('reports', { connection: redisConnection });
export const syncQueue = new Queue('sync', { connection: redisConnection });

// Verify Redis connection
notificationQueue.client.then(client => client.ping()).then(() => {
  logger.info('✅ Redis connection verified for BullMQ');
}).catch((err: any) => {
  logger.error('❌ Failed to connect to Redis:', err);
});

logger.info('🚀 BullMQ Queues initialized');

// Graceful shutdown handler
export async function closeQueues() {
  try {
    await notificationQueue.close();
    await reportQueue.close();
    await syncQueue.close();
    logger.info('✅ All queues closed gracefully');
  } catch (err) {
    logger.error('❌ Error closing queues:', err);
    throw err;
  }
}
