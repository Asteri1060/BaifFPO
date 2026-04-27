import { Request, Response } from 'express';
import prisma from '../../config/db';
import redisConnection from '../../config/redis';
import { successResponse, errorResponse } from '../../shared/utils/apiResponse';
import asyncHandler from '../../shared/utils/asyncHandler';
import logger from '../../config/logger';

export class HealthController {
  /**
   * Comprehensive Health Check
   * Checks Database and Redis connectivity.
   */
  getHealth = asyncHandler(async (req: Request, res: Response) => {
    const healthStatus: any = {
      status: 'UP',
      timestamp: new Date().toISOString(),
      services: {
        database: { status: 'UP' },
        redis: { status: 'UP' }
      }
    };

    let isHealthy = true;

    // 1. Check Database
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch (err: any) {
      logger.error('Health Check: Database DOWN', err.message);
      healthStatus.services.database = { 
        status: 'DOWN', 
        error: err.message 
      };
      isHealthy = false;
    }

    // 2. Check Redis
    try {
      // BullMQ redisConnection is an ioredis instance
      const ping = await redisConnection.ping();
      if (ping !== 'PONG') {
        throw new Error('Redis ping failed');
      }
    } catch (err: any) {
      logger.error('Health Check: Redis DOWN', err.message);
      healthStatus.services.redis = { 
        status: 'DOWN', 
        error: err.message 
      };
      isHealthy = false;
    }

    if (!isHealthy) {
      healthStatus.status = 'DEGRADED';
      return res.status(503).json(healthStatus);
    }

    return successResponse(res, 'System is healthy', healthStatus);
  });
}

export const healthController = new HealthController();
export default healthController;
