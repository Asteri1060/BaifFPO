import { Response } from 'express';
import { BuyerService } from './buyer.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { successResponse } from '../../shared/utils/apiResponse';
import { AuthRequest } from '../../shared/middleware/auth.middleware';

const service = new BuyerService();

export class BuyerController {
  register = asyncHandler(async (req: AuthRequest, res: Response) => {
    const buyer = await service.register(req.body, req.user!.tenantId, req.user!.id);
    return successResponse(res, 'Buyer registered successfully', buyer, 201);
  });

  list = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = '1', limit = '20', search } = req.query;
    const result = await service.list(parseInt(page as string), parseInt(limit as string), search as string);
    return successResponse(res, 'Buyers retrieved', result.data, 200, result.meta);
  });

  getById = asyncHandler(async (req: AuthRequest, res: Response) => {
    const buyer = await service.getById(req.params.id as string, req.user!.tenantId);
    return successResponse(res, 'Buyer details retrieved', buyer);
  });

  update = asyncHandler(async (req: AuthRequest, res: Response) => {
    const buyer = await service.update(req.params.id as string, req.body, req.user!.tenantId);
    return successResponse(res, 'Buyer updated', buyer);
  });

  getOrders = asyncHandler(async (req: AuthRequest, res: Response) => {
    const orders = await service.getOrders(req.params.id as string, req.user!.tenantId);
    return successResponse(res, 'Buyer orders retrieved', orders);
  });

  getPayments = asyncHandler(async (req: AuthRequest, res: Response) => {
    const payments = await service.getPayments(req.params.id as string, req.user!.tenantId);
    return successResponse(res, 'Buyer payments retrieved', payments);
  });
}
