import { Router } from 'express';
import { FinanceController } from './finance.controller';
import { authorize } from '../../middlewares/rbac.middleware';

const router = Router();
const c = new FinanceController();

// Invoices
router.post('/invoices', authorize('FPO_ADMIN'), c.createInvoice);
router.get('/invoices', authorize('FPO_ADMIN', 'CEO', 'SUPER_ADMIN'), c.listInvoices);
router.get('/invoices/:id', authorize('FPO_ADMIN', 'CEO'), c.getInvoice);

// Payments
router.post('/payments', authorize('FPO_ADMIN'), c.recordPayment);
router.get('/payments', authorize('FPO_ADMIN', 'CEO', 'SUPER_ADMIN'), c.listPayments);

// Ledger
router.get('/ledger', authorize('FPO_ADMIN', 'CEO', 'SUPER_ADMIN'), c.getLedger);
router.get('/summary', authorize('CEO', 'SUPER_ADMIN', 'FPO_ADMIN'), c.getFinancialSummary);

export default router;
