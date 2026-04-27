import { Response } from 'express';
import { SalesService } from './sales.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { successResponse } from '../../shared/utils/apiResponse';
import { AuthRequest } from '../../shared/middleware/auth.middleware';

const service = new SalesService();

export class SalesController {
  createOrder = asyncHandler(async (req: AuthRequest, res: Response) => {
    const order = await service.createOrder(req.user!.id, req.body);
    return successResponse(res, 'Sales order created', order, 201);
  });

  listOrders = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { page = '1', limit = '20', fpoId, status, buyerId } = req.query;
    const result = await service.listOrders({
      page: parseInt(page as string), limit: parseInt(limit as string),
      fpoId: fpoId as string, status: status as string, buyerId: buyerId as string,
    });
    return successResponse(res, 'Sales orders retrieved', result.data, 200, result.meta);
  });

  getOrder = asyncHandler(async (req: AuthRequest, res: Response) => {
    const order = await service.getOrder(req.params.id as string);
    return successResponse(res, 'Sales order retrieved', order);
  });

  updateOrderStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
    const order = await service.updateStatus(req.params.id as string, req.body.status, req.user!.id);
    return successResponse(res, 'Order status updated', order);
  });

  dispatch = asyncHandler(async (req: AuthRequest, res: Response) => {
    const order = await service.dispatch(req.params.id as string, req.user!.id);
    return successResponse(res, 'Order dispatched', order);
  });

  confirmDelivery = asyncHandler(async (req: AuthRequest, res: Response) => {
    const order = await service.confirmDelivery(req.params.id as string, req.user!.id);
    return successResponse(res, 'Delivery confirmed', order);
  });
}
