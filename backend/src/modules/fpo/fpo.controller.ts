import { Response } from 'express';
import { FPOService } from './fpo.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { successResponse } from '../../shared/utils/apiResponse';
import { AuthRequest } from '../../shared/middleware/auth.middleware';

const service = new FPOService();

export class FPOController {
  create = asyncHandler(async (req: AuthRequest, res: Response) => {
    const fpo = await service.create(req.body, req.user!.tenantId);
    return successResponse(res, 'FPO created', fpo, 201);
  });

  list = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = '1', limit = '20' } = req.query;
    const result = await service.list(req.user!.tenantId, parseInt(page as string), parseInt(limit as string));
    return successResponse(res, 'FPOs retrieved', result.data, 200, result.meta);
  });

  getById = asyncHandler(async (req: AuthRequest, res: Response) => {
    const fpo = await service.getById(req.params.id as string);
    return successResponse(res, 'FPO details retrieved', fpo);
  });

  update = asyncHandler(async (req: AuthRequest, res: Response) => {
    const fpo = await service.update(req.params.id as string, req.body);
    return successResponse(res, 'FPO updated', fpo);
  });

  getFarmers = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = '1', limit = '20' } = req.query;
    const result = await service.getFarmers(req.params.id as string, req.user!.tenantId, parseInt(page as string), parseInt(limit as string));
    return successResponse(res, 'FPO farmers retrieved', result.data, 200, result.meta);
  });

  getStats = asyncHandler(async (req: AuthRequest, res: Response) => {
    const stats = await service.getStats(req.params.id as string, req.user!.tenantId);
    return successResponse(res, 'FPO statistics', stats);
  });

  // getStats = asyncHandler(async (req: AuthRequest, res: Response) => {
  //   const stats = await service.getStats(req.params.id as string, req.user!.tenantId);
  //   return successResponse(res, 'FPO statistics', stats);
  // });
}
