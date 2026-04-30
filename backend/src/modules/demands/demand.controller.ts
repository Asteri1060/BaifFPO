import { Response } from 'express';
import { DemandService } from './demand.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { successResponse } from '../../shared/utils/apiResponse';
import { AuthRequest } from '../../shared/middleware/auth.middleware';

const service = new DemandService();

export class DemandController {
  create = asyncHandler(async (req: AuthRequest, res: Response) => {
    const demand = await service.create(req.user!.id, req.body);
    return successResponse(res, 'Demand raised successfully', demand, 201);
  });

  list = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = '1', limit = '20', fpoId, status, season } = req.query;
    const result = await service.list({
      page: parseInt(page as string),
      limit: parseInt(limit as string),
      fpoId: fpoId as string,
      status: status as string,
      season: season as string,
      tenantId: req.user!.tenantId, // ADD TENANT FILTER
    });
    return successResponse(res, 'Demands retrieved', result.data, 200, result.meta);
  });

  getAggregation = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { fpoId, season } = req.query;
    const data = await service.getVillageAggregation(fpoId as string, req.user!.tenantId, season as string);
    return successResponse(res, 'Demand aggregation retrieved', data);
  });

  myDemands = asyncHandler(async (req: AuthRequest, res: Response) => {
    const demands = await service.getByUserId(req.user!.id, req.user!.tenantId);
    return successResponse(res, 'My demands retrieved', demands);
  });

  getById = asyncHandler(async (req: AuthRequest, res: Response) => {
    const demand = await service.getById(req.params.id as string, req.user!.tenantId);
    return successResponse(res, 'Demand details retrieved', demand);
  });

  updateStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
    const demand = await service.updateStatus(
      req.params.id as string, 
      req.body.status, 
      req.user!.id, 
      req.user!.tenantId
    );
    return successResponse(res, 'Demand status updated', demand);
  });
}
