import { Request, Response, NextFunction } from 'express';
import { FarmerService } from './farmer.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { successResponse } from '../../shared/utils/apiResponse';
import { AuthRequest } from '../../shared/middleware/auth.middleware';

const farmerService = new FarmerService();

export class FarmerController {
  register = asyncHandler(async (req: AuthRequest, res: Response) => {
    const tenantId = req.user!.tenantId;
    const data = req.body;
    const farmer = await farmerService.register({ ...data, tenantId }, req.user!.id);
    return successResponse(res, 'Farmer registered successfully', farmer, 201);
  });

  getProfile = asyncHandler(async (req: AuthRequest, res: Response) => {
    const farmer = await farmerService.getByUserId(req.user!.id);
    return successResponse(res, 'Farmer profile retrieved', farmer);
  });

  getById = asyncHandler(async (req: AuthRequest, res: Response) => {
    const farmer = await farmerService.getById(req.params.id as string);
    return successResponse(res, 'Farmer details retrieved', farmer);
  });

  update = asyncHandler(async (req: AuthRequest, res: Response) => {
    const farmer = await farmerService.update(req.params.id as string, req.body, req.user!.id);
    return successResponse(res, 'Farmer updated successfully', farmer);
  });

  list = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = '1', limit = '20', search, fpoId, villageId, status } = req.query;
    const result = await farmerService.list({
      page: parseInt(page as string),
      limit: parseInt(limit as string),
      search: search as string,
      fpoId: fpoId as string,
      villageId: villageId as string,
      status: status as string,
      tenantId: req.user!.tenantId,
    });
    return successResponse(res, 'Farmers retrieved', result.data, 200, result.meta);
  });

  transactionHistory = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = '1', limit = '20' } = req.query;
    const result = await farmerService.getTransactionHistory(
      req.params.id as string,
      parseInt(page as string),
      parseInt(limit as string),
    );
    return successResponse(res, 'Transaction history retrieved', result.data, 200, result.meta);
  });

  deactivate = asyncHandler(async (req: AuthRequest, res: Response) => {
    await farmerService.deactivate(req.params.id as string, req.user!.id);
    return successResponse(res, 'Farmer deactivated successfully');
  });
}
