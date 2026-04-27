import { Router } from 'express';
import { DashboardController } from './dashboard.controller';
import { authorize } from '../../middlewares/rbac.middleware';

const router = Router();
const c = new DashboardController();

router.get('/ceo', authorize('CEO', 'SUPER_ADMIN'), c.ceoDashboard);
router.get('/operations', authorize('FPO_ADMIN', 'CEO', 'SUPER_ADMIN', 'PROJECT_TEAM'), c.operationsDashboard);
router.get('/farmer-report', authorize('FPO_ADMIN', 'CEO', 'SUPER_ADMIN'), c.farmerReport);
router.get('/crop-sales', authorize('FPO_ADMIN', 'CEO', 'SUPER_ADMIN'), c.cropSalesReport);
router.get('/procurement-report', authorize('FPO_ADMIN', 'CEO', 'SUPER_ADMIN'), c.procurementReport);
router.get('/village-performance', authorize('FPO_ADMIN', 'CEO', 'SUPER_ADMIN'), c.villagePerformance);

export default router;
