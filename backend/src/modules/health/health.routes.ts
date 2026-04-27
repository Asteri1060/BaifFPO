import { Router } from 'express';
import { healthController } from './health.controller';

const router = Router();

/**
 * @route   GET /api/v1/health
 * @desc    Get system health status
 * @access  Public
 */
router.get('/', healthController.getHealth);

export default router;
