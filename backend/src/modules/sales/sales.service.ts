import prisma from '../../config/db';
import { NotFoundError } from '../../shared/utils/errors';
import { logAudit } from '../../shared/utils/audit.helper';

export class SalesService {
  async createOrder(userId: string, input: any) {
    const buyer = await (prisma as any).buyer.findUnique({ where: { userId } });
    const orderNumber = `SO-${Date.now()}`;

    // Calculate total
    let totalAmount = 0;
    for (const item of input.items) {
      const listing = await (prisma as any).produceListing.findUnique({ where: { id: item.produceListingId } });
      if (listing) totalAmount += parseFloat(listing.pricePerUnit) * item.quantity;
    }

    return (prisma as any).salesOrder.create({
      data: {
        orderNumber,
        fpoId: input.fpoId,
        buyerId: buyer?.id || input.buyerId,
        totalAmount,
        taxAmount: input.taxAmount || 0,
        notes: input.notes,
        items: {
          create: input.items.map((item: any) => ({
            produceListingId: item.produceListingId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          })),
        },
      },
      include: { items: { include: { produceListing: { include: { crop: true } } } }, buyer: true },
    });
  }

  async listOrders(filters: any) {
    const where: any = {};
    if (filters.fpoId) where.fpoId = filters.fpoId;
    if (filters.status) where.status = filters.status;
    if (filters.buyerId) where.buyerId = filters.buyerId;

    const skip = (filters.page - 1) * filters.limit;
    const [data, total] = await Promise.all([
      (prisma as any).salesOrder.findMany({
        where, skip, take: filters.limit,
        include: { buyer: { include: { user: { select: { name: true } } } }, items: true },
        orderBy: { createdAt: 'desc' },
      }),
      (prisma as any).salesOrder.count({ where }),
    ]);
    return { data, meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
  }

  async getOrder(id: string) {
    const order = await (prisma as any).salesOrder.findUnique({
      where: { id },
      include: {
        items: { include: { produceListing: { include: { crop: true, farmer: { include: { user: { select: { name: true } } } } } } } },
        buyer: { include: { user: { select: { name: true, mobile: true } } } },
        invoices: true,
      },
    });
    if (!order) throw new NotFoundError('Sales order not found');
    return order;
  }

  async updateStatus(id: string, status: string, actorId: string) {
    const order = await (prisma as any).salesOrder.update({
      where: { id }, data: { status }, include: { items: true },
    });
    await logAudit({ actorId, tenantId: 'system', action: 'UPDATE_SALES_STATUS', entity: 'SalesOrder', entityId: id, after: { status } });
    return order;
  }

  async dispatch(id: string, actorId: string) {
    return this.updateStatus(id, 'DISPATCHED', actorId);
  }

  async confirmDelivery(id: string, actorId: string) {
    return (prisma as any).salesOrder.update({
      where: { id },
      data: { status: 'DELIVERED', deliveryDate: new Date() },
    });
  }
}
