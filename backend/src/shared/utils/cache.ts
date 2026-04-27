import Redis from 'ioredis';
import { REDIS_HOST, REDIS_PORT, REDIS_PASSWORD } from '../../config/env';
import logger from '../../config/logger';

class CacheService {
  private redis: Redis;

  constructor() {
    this.redis = new Redis({
      host: REDIS_HOST,
      port: REDIS_PORT,
      password: REDIS_PASSWORD,
      retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
    });

    this.redis.on('connect', () => {
      logger.info('✅ Connected to Redis successfully');
    });

    this.redis.on('error', (err) => {
      logger.error('❌ Redis Connection Error:', err);
    });
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const data = await this.redis.get(key);
      return data ? JSON.parse(data) : null;
    } catch (err) {
      logger.error(`Error getting key ${key} from cache:`, err);
      return null;
    }
  }

  async set(key: string, value: any, ttlInSeconds = 3600): Promise<void> {
    try {
      const data = JSON.stringify(value);
      await this.redis.set(key, data, 'EX', ttlInSeconds);
    } catch (err) {
      logger.error(`Error setting key ${key} in cache:`, err);
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.redis.del(key);
    } catch (err) {
      logger.error(`Error deleting key ${key} from cache:`, err);
    }
  }

  async flushNamespace(namespace: string): Promise<void> {
    try {
      const keys = await this.redis.keys(`${namespace}:*`);
      if (keys.length > 0) {
        await this.redis.del(...keys);
      }
    } catch (err) {
      logger.error(`Error flushing namespace ${namespace}:`, err);
    }
  }

  // Helper for generating keys
  genKey(namespace: string, id: string): string {
    return `${namespace}:${id}`;
  }
}

export const cache = new CacheService();
export default cache;
