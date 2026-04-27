import { Response } from 'express';
import { DashboardService } from './dashboard.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { successResponse } from '../../shared/utils/apiResponse';
import { AuthRequest } from '../../shared/middleware/auth.middleware';

const service = new DashboardService();

export class DashboardController {
  ceoDashboard = asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = await service.getCeoDashboard();
    return successResponse(res, 'CEO dashboard data', data);
  });

  operationsDashboard = asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = await service.getOperationsDashboard();
    return successResponse(res, 'Operations dashboard data', data);
  });

  farmerReport = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { fpoId, startDate, endDate } = req.query;
    const data = await service.getFarmerReport(fpoId as string, startDate as string, endDate as string);
    return successResponse(res, 'Farmer report', data);
  });

  cropSalesReport = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { fpoId } = req.query;
    const data = await service.getCropSalesReport(fpoId as string);
    return successResponse(res, 'Crop sales report', data);
  });

  procurementReport = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { fpoId } = req.query;
    const data = await service.getProcurementReport(fpoId as string);
    return successResponse(res, 'Procurement report', data);
  });

  villagePerformance = asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = await service.getVillagePerformance();
    return successResponse(res, 'Village performance', data);
  });
}
