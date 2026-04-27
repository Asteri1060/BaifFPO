import { Router } from 'express';
import { SupplierController } from './supplier.controller';
import { authorize } from '../../middlewares/rbac.middleware';

const router = Router();
const controller = new SupplierController();

router.post('/register', authorize('FPO_ADMIN', 'SUPER_ADMIN'), controller.register);
router.get('/', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'CEO'), controller.list);
router.get('/:id', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'SUPPLIER'), controller.getById);
router.put('/:id', authorize('SUPPLIER', 'FPO_ADMIN'), controller.update);

// Product catalog
router.post('/:id/products', authorize('SUPPLIER', 'FPO_ADMIN'), controller.addProduct);
router.get('/:id/products', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'SUPPLIER'), controller.getProducts);
router.put('/products/:productId', authorize('SUPPLIER', 'FPO_ADMIN'), controller.updateProduct);

// Quotations
router.post('/quotations', authorize('SUPPLIER'), controller.submitQuotation);
router.get('/quotations/list', authorize('FPO_ADMIN', 'SUPER_ADMIN', 'SUPPLIER'), controller.listQuotations);

export default router;
