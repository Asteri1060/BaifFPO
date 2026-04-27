import { Request, Response, NextFunction } from 'express';
import Redis from 'ioredis';
import { REDIS_HOST, REDIS_PORT, REDIS_PASSWORD } from '../../config/env';
import { errorResponse } from '../utils/apiResponse';

const redis = new Redis({
  host: REDIS_HOST,
  port: REDIS_PORT,
  password: REDIS_PASSWORD,
});

/**
 * Sliding Window Rate Limiting using Redis
 * @param windowMs Time window in milliseconds
 * @param max Requests allowed in the window
 */
export const rateLimitMiddleware = (windowMs = 60000, max = 100) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    const key = `ratelimit:${req.ip}:${req.originalUrl}`;
    const now = Date.now();
    const windowStart = now - windowMs;

    try {
      const multi = redis.multi();
      multi.zremrangebyscore(key, 0, windowStart);
      multi.zadd(key, now, now.toString());
      multi.zcard(key);
      multi.expire(key, Math.ceil(windowMs / 1000));
      
      const results = await multi.exec();
      if (!results) return next();

      const requestCount = results[2][1] as number;

      if (requestCount > max) {
        return errorResponse(res, 'Too many requests, please try again later.', 429);
      }

      next();
    } catch (err) {
      // Fail open in case of Redis failure to not block users, but log it
      console.error('Rate Limit Redis Error:', err);
      next();
    }
  };
};

export default rateLimitMiddleware;
