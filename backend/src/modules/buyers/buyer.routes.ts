import { Router } from 'express';
import { BuyerController } from './buyer.controller';
import { authorize } from '../../middlewares/rbac.middleware';

const router = Router();
const controller = new BuyerController();

router.post('/register', authorize('FPO_ADMIN', 'SUPER_ADMIN'), controller.register);
router.get('/', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'CEO'), controller.list);
router.get('/:id', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'BUYER'), controller.getById);
router.put('/:id', authorize('BUYER', 'FPO_ADMIN'), controller.update);
router.get('/:id/orders', authorize('BUYER', 'FPO_ADMIN'), controller.getOrders);
router.get('/:id/payments', authorize('BUYER', 'FPO_ADMIN'), controller.getPayments);

export default router;
