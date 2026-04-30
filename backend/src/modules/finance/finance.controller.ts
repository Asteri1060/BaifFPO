import { Response } from 'express';
import { FinanceService } from './finance.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { successResponse } from '../../shared/utils/apiResponse';
import { AuthRequest } from '../../shared/middleware/auth.middleware';

const service = new FinanceService();

export class FinanceController {
  createInvoice = asyncHandler(async (req: AuthRequest, res: Response) => {
    const invoice = await service.createInvoice(req.body, req.user!.id, req.user!.tenantId);
    return successResponse(res, 'Invoice created', invoice, 201);
  });

  listInvoices = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = '1', limit = '20', type, status } = req.query;
    const result = await service.listInvoices({
      page: parseInt(page as string), limit: parseInt(limit as string),
      type: type as string, status: status as string,
    }, req.user!.tenantId);
    return successResponse(res, 'Invoices retrieved', result.data, 200, result.meta);
  });

  getInvoice = asyncHandler(async (req: AuthRequest, res: Response) => {
    const invoice = await service.getInvoice(req.params.id as string, req.user!.tenantId);
    return successResponse(res, 'Invoice retrieved', invoice);
  });

  recordPayment = asyncHandler(async (req: AuthRequest, res: Response) => {
    const payment = await service.recordPayment(req.body, req.user!.id, req.user!.tenantId);
    return successResponse(res, 'Payment recorded', payment, 201);
  });

  listPayments = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = '1', limit = '20', status } = req.query;
    const result = await service.listPayments({
      page: parseInt(page as string), limit: parseInt(limit as string),
      status: status as string,
    }, req.user!.tenantId);
    return successResponse(res, 'Payments retrieved', result.data, 200, result.meta);
  });

  getLedger = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { entityType, entityId, page = '1', limit = '50' } = req.query;
    const result = await service.getLedger({
      entityType: entityType as string, entityId: entityId as string,
      page: parseInt(page as string), limit: parseInt(limit as string),
    }, req.user!.tenantId);
    return successResponse(res, 'Ledger entries retrieved', result.data, 200, result.meta);
  });

  getFinancialSummary = asyncHandler(async (req: AuthRequest, res: Response) => {
    const summary = await service.getFinancialSummary(req.user!.tenantId);
    return successResponse(res, 'Financial summary retrieved', summary);
  });
}
