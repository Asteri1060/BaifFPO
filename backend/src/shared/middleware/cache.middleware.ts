import { Request, Response, NextFunction } from 'express';
import cache from '../utils/cache';
import logger from '../../config/logger';

/**
 * Global Response Caching Middleware
 * @param ttlInSeconds Cache duration
 */
export const cacheMiddleware = (ttlInSeconds = 300) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    // Only cache GET requests
    if (req.method !== 'GET') {
      return next();
    }

    const tenantId = (req as any).tenant?.id || 'public';
    const cacheKey = `response:${tenantId}:${req.originalUrl}`;

    try {
      const cachedResponse = await cache.get(cacheKey);

      if (cachedResponse) {
        logger.debug(`Cache Hit: ${cacheKey}`);
        return res.status(200).json(cachedResponse);
      }

      // Mock the res.json to capture response before sending
      const originalJson = res.json.bind(res);
      res.json = (body: any) => {
        // Only cache successful responses
        if (res.statusCode >= 200 && res.statusCode < 300) {
          cache.set(cacheKey, body, ttlInSeconds);
        }
        return originalJson(body);
      };

      next();
    } catch (err) {
      logger.error('Cache Middleware Error:', err);
      next();
    }
  };
};

export default cacheMiddleware;
