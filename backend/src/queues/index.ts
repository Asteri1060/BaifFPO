import { Queue, QueueOptions } from 'bullmq';
import redisConnection from '../config/redis';

// Centralized queue options
const defaultOptions: QueueOptions = {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: true,
    removeOnFail: false,
  },
};

// Initialize Queues as per Specification
export const notificationQueue = new Queue('notifications', defaultOptions);
export const reportQueue = new Queue('reports', defaultOptions);
export const syncQueue = new Queue('data-sync', defaultOptions);
export const maintenanceQueue = new Queue('maintenance', defaultOptions); // For escalation and consistency checks

export default {
  notificationQueue,
  reportQueue,
  syncQueue,
  maintenanceQueue,
};
