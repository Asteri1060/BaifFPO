import { Router } from 'express';
import { InventoryController } from './inventory.controller';
import { authorize } from '../../middlewares/rbac.middleware';

const router = Router();
const c = new InventoryController();

router.get('/', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'CEO', 'STOCK_HANDLER'), c.list);
router.post('/', authorize('FPO_ADMIN', 'STOCK_HANDLER'), c.create);
router.get('/alerts', authorize('FPO_ADMIN', 'CEO', 'STOCK_HANDLER'), c.getAlerts);
router.get('/:id', authorize('FPO_ADMIN', 'STOCK_HANDLER'), c.getById);
router.put('/:id', authorize('FPO_ADMIN', 'STOCK_HANDLER'), c.update);
router.post('/:id/movement', authorize('FPO_ADMIN', 'STOCK_HANDLER'), c.recordMovement);
router.get('/:id/movements', authorize('FPO_ADMIN', 'STOCK_HANDLER'), c.getMovements);

export default router;
