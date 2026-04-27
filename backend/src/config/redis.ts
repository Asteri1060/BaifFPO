import Redis from 'ioredis';
import { REDIS_HOST, REDIS_PORT, REDIS_PASSWORD } from './env';
import logger from './logger';

const redisOptions = {
  host: REDIS_HOST,
  port: REDIS_PORT,
  password: REDIS_PASSWORD,
  retryStrategy: (times: number) => {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
  maxRetriesPerRequest: null, // Critical for BullMQ
};

const redisConnection = new Redis(redisOptions);

redisConnection.on('connect', () => {
  logger.info('✅ Redis connection has been established successfully.');
});

redisConnection.on('error', (err: any) => {
  logger.error('❌ Redis connection error:', err);
});

export default redisConnection;
