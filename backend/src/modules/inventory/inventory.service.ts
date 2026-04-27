import prisma from '../../config/db';
import { NotFoundError } from '../../shared/utils/errors';

export class InventoryService {
  async list(filters: any) {
    const where: any = {};
    if (filters.fpoId) where.fpoId = filters.fpoId;
    if (filters.category) where.category = filters.category;

    const skip = (filters.page - 1) * filters.limit;
    const [data, total] = await Promise.all([
      (prisma as any).inventory.findMany({
        where, skip, take: filters.limit,
        include: { stockMovements: { take: 5, orderBy: { createdAt: 'desc' } } },
        orderBy: { updatedAt: 'desc' },
      }),
      (prisma as any).inventory.count({ where }),
    ]);
    return { data, meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
  }

  async create(input: any) {
    return (prisma as any).inventory.create({ data: input });
  }

  async getById(id: string) {
    const item = await (prisma as any).inventory.findUnique({
      where: { id },
      include: { stockMovements: { orderBy: { createdAt: 'desc' } } },
    });
    if (!item) throw new NotFoundError('Inventory item not found');
    return item;
  }

  async update(id: string, data: any) {
    return (prisma as any).inventory.update({ where: { id }, data });
  }

  async recordMovement(inventoryId: string, input: any, userId: string) {
    return (prisma as any).$transaction(async (tx: any) => {
      const item = await tx.inventory.findUnique({ where: { id: inventoryId } });
      if (!item) throw new NotFoundError('Inventory item not found');

      const movement = await tx.stockMovement.create({
        data: {
          inventoryId,
          type: input.type,
          quantity: input.quantity,
          reason: input.reason,
          reference: input.reference,
          createdBy: userId,
        },
      });

      // Update quantity based on movement type
      const qtyChange = ['INWARD'].includes(input.type) ? input.quantity : -input.quantity;
      await tx.inventory.update({
        where: { id: inventoryId },
        data: { quantity: { increment: qtyChange } },
      });

      return movement;
    });
  }

  async getMovements(inventoryId: string) {
    return (prisma as any).stockMovement.findMany({
      where: { inventoryId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getReorderAlerts(fpoId?: string) {
    const where: any = { reorderLevel: { not: null } };
    if (fpoId) where.fpoId = fpoId;

    const items = await (prisma as any).inventory.findMany({ where });
    return items.filter((item: any) => item.quantity <= (item.reorderLevel || 0));
  }
}
