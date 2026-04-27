import { Router } from 'express';
import { ProcurementController } from './procurement.controller';
import { authorize } from '../../middlewares/rbac.middleware';

const router = Router();
const c = new ProcurementController();

// Purchase Orders
router.post('/po', authorize('FPO_ADMIN', 'CEO'), c.createPO);
router.get('/po', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'CEO', 'SUPPLIER'), c.listPOs);
router.get('/po/:id', authorize('FPO_ADMIN', 'SUPPLIER'), c.getPO);
router.patch('/po/:id/status', authorize('FPO_ADMIN', 'CEO'), c.updatePOStatus);
router.patch('/po/:id/approve', authorize('CEO', 'SUPER_ADMIN'), c.approvePO);

// Goods Receipt Notes
router.post('/grn', authorize('FPO_ADMIN', 'STOCK_HANDLER'), c.createGRN);
router.get('/grn', authorize('FPO_ADMIN', 'STOCK_HANDLER'), c.listGRNs);
router.get('/grn/:id', authorize('FPO_ADMIN', 'STOCK_HANDLER'), c.getGRN);

export default router;
