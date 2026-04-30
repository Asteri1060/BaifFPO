import { Router } from 'express';
import { DashboardController } from './dashboard.controller';
import { authorize } from '../../middlewares/rbac.middleware';

const router = Router();
const controller = new DashboardController();

router.get('/ceo', authorize('CEO', 'SUPER_ADMIN'), controller.ceoDashboard);
router.get('/operations', authorize('FPO_ADMIN', 'CEO', 'SUPER_ADMIN', 'PROJECT_TEAM'), controller.operationsDashboard);
router.get('/farmer-report', authorize('FPO_ADMIN', 'CEO', 'SUPER_ADMIN', 'PROJECT_TEAM'), controller.farmerReport);
router.get('/crop-sales', authorize('FPO_ADMIN', 'CEO', 'SUPER_ADMIN', 'PROJECT_TEAM'), controller.cropSales);
router.get('/procurement-report', authorize('FPO_ADMIN', 'CEO', 'SUPER_ADMIN', 'PROJECT_TEAM'), controller.procurementReport);
router.get('/village-performance', authorize('FPO_ADMIN', 'CEO', 'SUPER_ADMIN', 'PROJECT_TEAM'), controller.villagePerformance);

export default router;
