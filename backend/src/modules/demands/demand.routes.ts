import { Router } from 'express';
import { DemandController } from './demand.controller';
import { authorize } from '../../middlewares/rbac.middleware';

const router = Router();
const controller = new DemandController();

router.post('/', authorize('FARMER'), controller.create);
router.get('/', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'CEO', 'PROJECT_TEAM'), controller.list);
router.get('/aggregation', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'CEO'), controller.getAggregation);
router.get('/my-demands', authorize('FARMER'), controller.myDemands);
router.get('/:id', authorize('FARMER', 'FPO_ADMIN', 'SUPER_ADMIN'), controller.getById);
router.patch('/:id/status', authorize('FPO_ADMIN', 'SUPER_ADMIN'), controller.updateStatus);

export default router;
