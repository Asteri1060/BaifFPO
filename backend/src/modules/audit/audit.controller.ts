import { Request, Response, NextFunction } from 'express';
import { auditRepository } from './audit.repository';
import { sendSuccess, sendPaginated } from '../../utils/response.util';

export class AuditController {
  /**
   * GET /audit — Fetch paginated audit logs for the current tenant.
   * Maps to the 'Audit Log' node in the architecture diagram.
   */
  async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const tenantId = (req as any).tenantId as string;
      const { page, limit, userId, entity, action, from, to } = req.query;

      const pageNum = Number(page) || 1;
      const limitNum = Number(limit) || 50;
      const skip = (pageNum - 1) * limitNum;

      const filters = {
        userId: userId as string,
        entity: entity as string,
        action: action as string,
        from: from ? new Date(from as string) : undefined,
        to: to ? new Date(to as string) : undefined,
        skip,
        take: limitNum,
      };

      const [logs, total] = await Promise.all([
        auditRepository.findAll(tenantId, filters),
        auditRepository.count(tenantId, filters),
      ]);

      return sendPaginated(res, logs, total, pageNum, limitNum, 'Audit logs fetched');
    } catch (err) {
      next(err);
    }
  }
}

export const auditController = new AuditController();
export default auditController;
