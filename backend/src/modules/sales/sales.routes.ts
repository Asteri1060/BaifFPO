import { Router } from 'express';
import { SalesController } from './sales.controller';
import { authorize } from '../../middlewares/rbac.middleware';

const router = Router();
const c = new SalesController();

router.post('/orders', authorize('BUYER', 'FPO_ADMIN'), c.createOrder);
router.get('/orders', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'CEO', 'BUYER'), c.listOrders);
router.get('/orders/:id', authorize('FPO_ADMIN', 'BUYER'), c.getOrder);
router.patch('/orders/:id/status', authorize('FPO_ADMIN'), c.updateOrderStatus);
router.patch('/orders/:id/dispatch', authorize('FPO_ADMIN', 'STOCK_HANDLER'), c.dispatch);
router.patch('/orders/:id/deliver', authorize('FPO_ADMIN'), c.confirmDelivery);

export default router;
