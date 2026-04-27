import { Response } from 'express';
import { InventoryService } from './inventory.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { successResponse } from '../../shared/utils/apiResponse';
import { AuthRequest } from '../../shared/middleware/auth.middleware';

const service = new InventoryService();

export class InventoryController {
  list = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = '1', limit = '20', fpoId, category } = req.query;
    const result = await service.list({
      page: parseInt(page as string), limit: parseInt(limit as string),
      fpoId: fpoId as string, category: category as string,
    });
    return successResponse(res, 'Inventory retrieved', result.data, 200, result.meta);
  });

  create = asyncHandler(async (req: AuthRequest, res: Response) => {
    const item = await service.create(req.body);
    return successResponse(res, 'Inventory item created', item, 201);
  });

  getById = asyncHandler(async (req: AuthRequest, res: Response) => {
    const item = await service.getById(req.params.id as string);
    return successResponse(res, 'Inventory item retrieved', item);
  });

  update = asyncHandler(async (req: AuthRequest, res: Response) => {
    const item = await service.update(req.params.id as string, req.body);
    return successResponse(res, 'Inventory updated', item);
  });

  recordMovement = asyncHandler(async (req: AuthRequest, res: Response) => {
    const movement = await service.recordMovement(req.params.id as string, req.body, req.user!.id);
    return successResponse(res, 'Stock movement recorded', movement, 201);
  });

  getMovements = asyncHandler(async (req: AuthRequest, res: Response) => {
    const movements = await service.getMovements(req.params.id as string);
    return successResponse(res, 'Stock movements retrieved', movements);
  });

  getAlerts = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { fpoId } = req.query;
    const alerts = await service.getReorderAlerts(fpoId as string);
    return successResponse(res, 'Reorder alerts retrieved', alerts);
  });
}
