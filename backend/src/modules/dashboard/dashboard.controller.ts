import { Response } from 'express';
import { DashboardService } from './dashboard.service';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { successResponse } from '../../shared/utils/apiResponse';
import { AuthRequest } from '../../shared/middleware/auth.middleware';

const service = new DashboardService();

export class DashboardController {
  ceoDashboard = asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = await service.getCeoDashboard(req.user!.tenantId);
    return successResponse(res, 'CEO dashboard retrieved', data);
  });

  operationsDashboard = asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = await service.getOperationsDashboard(req.user!.tenantId);
    return successResponse(res, 'Operations dashboard retrieved', data);
  });

  farmerReport = asyncHandler(async (req: AuthRequest, res: Response) => {
    // Coerce string[] to string (take first element)
    const fpoIdRaw = req.query.fpoId;
    const startDateRaw = req.query.startDate;
    const endDateRaw = req.query.endDate;

    const validatedFpoId = Array.isArray(fpoIdRaw) ? fpoIdRaw[0] as string : fpoIdRaw as string | undefined;
    const validatedStartDate = Array.isArray(startDateRaw) ? startDateRaw[0] as string : startDateRaw as string | undefined;
    const validatedEndDate = Array.isArray(endDateRaw) ? endDateRaw[0] as string : endDateRaw as string | undefined;

    // Validate date formats if provided
    if (validatedStartDate && isNaN(new Date(validatedStartDate).getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid startDate format' });
    }
    if (validatedEndDate && isNaN(new Date(validatedEndDate).getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid endDate format' });
    }

    const data = await service.getFarmerReport(req.user!.tenantId, validatedFpoId, validatedStartDate, validatedEndDate);
    return successResponse(res, 'Farmer report retrieved', data);
  });

  cropSales = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { fpoId } = req.query;
    const data = await service.getCropSalesReport(req.user!.tenantId, fpoId as string);
    return successResponse(res, 'Crop sales report retrieved', data);
  });

  procurementReport = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { fpoId } = req.query;
    const data = await service.getProcurementReport(req.user!.tenantId, fpoId as string);
    return successResponse(res, 'Procurement report retrieved', data);
  });

  villagePerformance = asyncHandler(async (req: AuthRequest, res: Response) => {
    const data = await service.getVillagePerformance(req.user!.tenantId);
    return successResponse(res, 'Village performance retrieved', data);
  });
}
