import { Router } from 'express';
import reportsController from './report.controller';
import protect from '../../middlewares/auth.middleware';
import restrictTo from '../../middlewares/role.middleware';

const router = Router();

// Protect all routes in this module
router.use(protect);

// Only Admins or CEO can request reports
router.post('/request', restrictTo('SUPER_ADMIN', 'CEO', 'FPO_ADMIN'), reportsController.requestReport);
router.get('/status/:jobId', reportsController.getReportStatus);

export default router;
