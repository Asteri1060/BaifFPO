import { Router } from 'express';
import { ProduceController } from './produce.controller';
import { authorize } from '../../middlewares/rbac.middleware';

const router = Router();
const c = new ProduceController();

router.post('/', authorize('FARMER', 'FPO_ADMIN'), c.createListing);
router.get('/', authorize('FARMER', 'FPO_ADMIN', 'BUYER', 'CEO'), c.list);
router.get('/:id', c.getById);
router.put('/:id', authorize('FARMER', 'FPO_ADMIN'), c.update);
router.patch('/:id/availability', authorize('FARMER', 'FPO_ADMIN'), c.toggleAvailability);

export default router;
