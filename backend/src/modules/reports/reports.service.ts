import { reportQueue } from '../../queues';
import { v4 as uuidv4 } from 'uuid';

export interface ReportRequest {
  reportType: string;
  format: 'PDF' | 'EXCEL' | 'CSV';
  tenantId: string;
  userId: string;
  filter?: any;
}

export class ReportsService {
  /**
   * Request a background report generation.
   */
  async requestReport(request: ReportRequest) {
    const { reportType, format, tenantId, userId, filter = {} } = request;
    const jobName = `report-${reportType}-${uuidv4()}`;
    const fileName = `${reportType}_${Date.now()}.${format.toLowerCase()}`;

    const job = await reportQueue.add(jobName, {
      reportType,
      tenantId,
      userId,
      format,
      filter,
      fileName
    });

    return {
      jobId: job.id,
      fileName,
      status: 'QUEUED'
    };
  }

  /**
   * Check status of a report job.
   */
  async getReportStatus(jobId: string) {
    const job = await reportQueue.getJob(jobId);
    if (!job) {
      return { status: 'NOT_FOUND' };
    }

    const state = await job.getState();
    const progress = job.progress;
    const result = job.returnvalue;

    return {
      jobId,
      state,
      progress,
      result: state === 'completed' ? result : null
    };
  }
}

export const reportsService = new ReportsService();
export default reportsService;
