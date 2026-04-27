import { Response } from 'express';
import { ProduceService } from './produce.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { successResponse } from '../../shared/utils/apiResponse';
import { AuthRequest } from '../../shared/middleware/auth.middleware';

const service = new ProduceService();

export class ProduceController {
  createListing = asyncHandler(async (req: AuthRequest, res: Response) => {
    const listing = await service.create(req.user!.id, req.body);
    return successResponse(res, 'Produce listing created', listing, 201);
  });

  list = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = '1', limit = '20', fpoId, cropId, available } = req.query;
    const result = await service.list({
      page: parseInt(page as string), limit: parseInt(limit as string),
      fpoId: fpoId as string, cropId: cropId as string,
      available: available === 'true' ? true : available === 'false' ? false : undefined,
    });
    return successResponse(res, 'Produce listings retrieved', result.data, 200, result.meta);
  });

  getById = asyncHandler(async (req: AuthRequest, res: Response) => {
    const listing = await service.getById(req.params.id as string);
    return successResponse(res, 'Produce listing retrieved', listing);
  });

  update = asyncHandler(async (req: AuthRequest, res: Response) => {
    const listing = await service.update(req.params.id as string, req.body);
    return successResponse(res, 'Produce listing updated', listing);
  });

  toggleAvailability = asyncHandler(async (req: AuthRequest, res: Response) => {
    const listing = await service.toggleAvailability(req.params.id as string);
    return successResponse(res, 'Availability toggled', listing);
  });
}
