import { Response } from 'express';
import { ProcurementService } from './procurement.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { successResponse } from '../../shared/utils/apiResponse';
import { AuthRequest } from '../../shared/middleware/auth.middleware';

const service = new ProcurementService();

export class ProcurementController {
  createPO = asyncHandler(async (req: AuthRequest, res: Response) => {
    const po = await service.createPO(req.body, req.user!.id, req.user!.tenantId);
    return successResponse(res, 'Purchase order created', po, 201);
  });

  listPOs = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = '1', limit = '20', fpoId, status, supplierId } = req.query;
    const result = await service.listPOs({
      page: parseInt(page as string), limit: parseInt(limit as string),
      fpoId: fpoId as string, status: status as string, supplierId: supplierId as string,
      tenantId: req.user!.tenantId,
    });
    return successResponse(res, 'Purchase orders retrieved', result.data, 200, result.meta);
  });

  getPO = asyncHandler(async (req: AuthRequest, res: Response) => {
    const po = await service.getPO(req.params.id as string, req.user!.tenantId);
    return successResponse(res, 'Purchase order retrieved', po);
  });

  updatePOStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
    const po = await service.updatePOStatus(req.params.id as string, req.body.status, req.user!.id, req.user!.tenantId);
    return successResponse(res, 'PO status updated', po);
  });

  approvePO = asyncHandler(async (req: AuthRequest, res: Response) => {
    const po = await service.approvePO(req.params.id as string, req.user!.id, req.user!.tenantId);
    return successResponse(res, 'Purchase order approved', po);
  });

  createGRN = asyncHandler(async (req: AuthRequest, res: Response) => {
    const grn = await service.createGRN(req.body, req.user!.id, req.user!.tenantId);
    return successResponse(res, 'GRN created', grn, 201);
  });

  listGRNs = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { purchaseOrderId } = req.query;
    const grns = await service.listGRNs(purchaseOrderId as string, req.user!.tenantId);
    return successResponse(res, 'GRNs retrieved', grns);
  });

  getGRN = asyncHandler(async (req: AuthRequest, res: Response) => {
    const grn = await service.getGRN(req.params.id as string, req.user!.tenantId);
    return successResponse(res, 'GRN retrieved', grn);
  });
}
