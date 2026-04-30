import prisma from '../../config/db';
import { NotFoundError } from '../../shared/utils/errors';

export class FPOService {
  async create(input: any, tenantId: string) {
    return (prisma as any).fPO.create({
      data: { ...input, tenantId },
    });
  }

  async list(tenantId: string, page: number, limit: number) {
    const where = { tenantId };
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      (prisma as any).fPO.findMany({
        where, skip, take: limit,
        include: { _count: { select: { farmers: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      (prisma as any).fPO.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getById(id: string) {
    const fpo = await (prisma as any).fPO.findUnique({
      where: { id },
      include: { _count: { select: { farmers: true, demands: true, purchaseOrders: true, salesOrders: true } } },
    });
    if (!fpo) throw new NotFoundError('FPO not found');
    return fpo;
  }

  async update(id: string, data: any) {
    return (prisma as any).fPO.update({ where: { id }, data });
  }

  async getFarmers(fpoId: string, tenantId: string, page: number, limit: number) {
    // Verify FPO belongs to tenant
    const fpo = await (prisma as any).fPO.findUnique({
      where: { id: fpoId },
      select: { tenantId: true }
    });
    if (!fpo || fpo.tenantId !== tenantId) {
      throw new NotFoundError('FPO not found or access denied');
    }

    const where = { fpoId };
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      (prisma as any).farmer.findMany({
        where, skip, take: limit,
        include: { user: { select: { id: true, name: true, mobile: true } }, village: true },
        orderBy: { createdAt: 'desc' },
      }),
      (prisma as any).farmer.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getStats(fpoId: string, tenantId: string) {
    // Verify FPO belongs to tenant
    const fpo = await (prisma as any).fPO.findUnique({
      where: { id: fpoId },
      select: { tenantId: true }
    });
    if (!fpo || fpo.tenantId !== tenantId) {
      throw new NotFoundError('FPO not found or access denied');
    }

    const [totalFarmers, activeFarmers, totalDemands, totalPOs, totalSales] = await Promise.all([
      (prisma as any).farmer.count({ where: { fpoId } }),
      (prisma as any).farmer.count({ where: { fpoId, isActive: true } }),
      (prisma as any).demand.count({ where: { fpoId } }),
      (prisma as any).purchaseOrder.count({ where: { fpoId } }),
      (prisma as any).salesOrder.count({ where: { fpoId } }),
    ]);
    return { totalFarmers, activeFarmers, totalDemands, totalPOs, totalSales };
  }
}
