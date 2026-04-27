import { Request, Response } from 'express';
import { reportsService } from './reports.service';
import { successResponse } from '../../shared/utils/apiResponse';
import asyncHandler from '../../shared/utils/asyncHandler';

import { AuthRequest } from '../../shared/middleware/auth.middleware';

export class ReportsController {
  /**
   * Endpoint to trigger a report generation.
   */
  requestReport = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { reportType, format, filter } = req.body;
    
    const result = await reportsService.requestReport({
      reportType,
      format: format || 'PDF',
      tenantId: req.user!.tenantId,
      userId: req.user!.id,
      filter: filter || {}
    });

    return successResponse(res, 'Report generation queued', result);
  });

  /**
   * Endpoint to check report progress/result.
   */
  getReportStatus = asyncHandler(async (req: Request, res: Response) => {
    const { jobId } = req.params;

    const status = await reportsService.getReportStatus(jobId as any);
    return successResponse(res, 'Report status fetched', status);
  });
}

export const reportsController = new ReportsController();
export default reportsController;
