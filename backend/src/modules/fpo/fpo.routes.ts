import { Router } from 'express';
import { FPOController } from './fpo.controller';
import { authorize } from '../../middlewares/rbac.middleware';

const router = Router();
const c = new FPOController();

router.post('/', authorize('SUPER_ADMIN'), c.create);
router.get('/', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'CEO', 'PROJECT_TEAM'), c.list);
router.get('/:id', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'CEO'), c.getById);
router.put('/:id', authorize('FPO_ADMIN', 'SUPER_ADMIN'), c.update);
router.get('/:id/farmers', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'CEO'), c.getFarmers);
router.get('/:id/stats', authorize('FPO_ADMIN', 'CEO', 'SUPER_ADMIN'), c.getStats);

export default router;
