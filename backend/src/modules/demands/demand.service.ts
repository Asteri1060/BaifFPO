import prisma from '../../config/db';
import { NotFoundError } from '../../shared/utils/errors';
import { logAudit } from '../../shared/utils/audit.helper';

export class DemandService {
  async create(userId: string, input: any) {
    // Find farmer by userId
    const farmer = await (prisma as any).farmer.findUnique({
      where: { userId },
      include: { fpo: true },
    });
    if (!farmer) throw new NotFoundError('Farmer profile not found');

    return (prisma as any).demand.create({
      data: {
        farmerId: farmer.id,
        fpoId: farmer.fpoId,
        season: input.season,
        notes: input.notes,
        items: {
          create: input.items.map((item: any) => ({
            itemName: item.itemName,
            category: item.category,
            quantity: item.quantity,
            unit: item.unit || 'kg',
            cropId: item.cropId,
            notes: item.notes,
          })),
        },
      },
      include: { items: true, farmer: { include: { user: { select: { name: true } } } } },
    });
  }

  async list(filters: any) {
    const where: any = {};
    if (filters.fpoId) where.fpoId = filters.fpoId;
    if (filters.status) where.status = filters.status;
    if (filters.season) where.season = filters.season;

    const skip = (filters.page - 1) * filters.limit;
    const [data, total] = await Promise.all([
      (prisma as any).demand.findMany({
        where,
        skip,
        take: filters.limit,
        include: {
          items: true,
          farmer: { include: { user: { select: { name: true, mobile: true } }, village: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      (prisma as any).demand.count({ where }),
    ]);

    return {
      data,
      meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) },
    };
  }

  async getVillageAggregation(fpoId: string, season?: string) {
    const where: any = { fpoId };
    if (season) where.season = season;

    // Get all demands with village info
    const demands = await (prisma as any).demand.findMany({
      where,
      include: {
        items: true,
        farmer: { include: { village: true } },
      },
    });

    // Aggregate by village and item category
    const aggregation: Record<string, any> = {};
    for (const demand of demands) {
      const villageName = demand.farmer?.village?.name || 'Unknown';
      if (!aggregation[villageName]) {
        aggregation[villageName] = { village: villageName, categories: {}, totalDemands: 0 };
      }
      aggregation[villageName].totalDemands++;
      for (const item of demand.items) {
        if (!aggregation[villageName].categories[item.category]) {
          aggregation[villageName].categories[item.category] = { totalQuantity: 0, count: 0, unit: item.unit };
        }
        aggregation[villageName].categories[item.category].totalQuantity += item.quantity;
        aggregation[villageName].categories[item.category].count++;
      }
    }

    return Object.values(aggregation);
  }

  async getByUserId(userId: string) {
    const farmer = await (prisma as any).farmer.findUnique({ where: { userId } });
    if (!farmer) throw new NotFoundError('Farmer profile not found');

    return (prisma as any).demand.findMany({
      where: { farmerId: farmer.id },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getById(id: string) {
    const demand = await (prisma as any).demand.findUnique({
      where: { id },
      include: {
        items: { include: { crop: true } },
        farmer: { include: { user: { select: { name: true } }, village: true } },
      },
    });
    if (!demand) throw new NotFoundError('Demand not found');
    return demand;
  }

  async updateStatus(id: string, status: string, actorId: string) {
    const demand = await (prisma as any).demand.findUnique({ where: { id } });
    if (!demand) throw new NotFoundError('Demand not found');

    const updated = await (prisma as any).demand.update({
      where: { id },
      data: { status },
      include: { items: true },
    });

    await logAudit({
      actorId,
      tenantId: 'system',
      action: 'UPDATE_DEMAND_STATUS',
      entity: 'Demand',
      entityId: id,
      before: { status: demand.status },
      after: { status },
    });

    return updated;
  }
}
