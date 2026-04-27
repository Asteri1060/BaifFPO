import { Router } from 'express';
import { auditController } from './audit.controller';

const router = Router();

/**
 * Audit Module Routes
 * Base path: /api/audit
 *
 * Architecture diagram coverage:
 *  - Audit Log node → GET /
 */

// List audit logs (admin only — add RBAC middleware as needed)
router.get('/', auditController.getAll.bind(auditController));

export default router;
