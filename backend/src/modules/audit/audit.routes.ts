import { Router } from 'express';
import { auditController } from './audit.controller';
import authMiddleware from '../../shared/middleware/auth.middleware';

import { authorize } from '../../middlewares/rbac.middleware';

const router = Router();

/**
 * Audit Module Routes
 * Base path: /api/audit
 * Access: SUPER_ADMIN, CEO only
 */

// All routes require authentication + admin roles
router.use(authMiddleware, authorize('SUPER_ADMIN', 'CEO'));
router.get('/', auditController.getAll.bind(auditController));

export default router;
