import prisma from '../../config/db';
import { NotFoundError, ValidationError } from '../../shared/utils/errors';
import { logAudit } from '../../shared/utils/audit.helper';

export class SalesService {
  async createOrder(userId: string, input: any) {
    const buyer = await (prisma as any).buyer.findUnique({ where: { userId } });
    if (!buyer) throw new NotFoundError('Buyer profile not found');

    const orderNumber = `SO-${Date.now()}`;
    const tenantId = buyer.tenantId; // Use buyer's tenant for isolation

    // Validate each produce listing: exists, available, sufficient quantity, same tenant
    let totalAmount = 0;
    // Store listing per item so the correct one is used inside the transaction
    const orderItems: Array<{
      produceListingId: string;
      quantity: number;
      unitPrice: any;
      listingQuantity: number;
    }> = [];

    for (const item of input.items) {
      const listing = await (prisma as any).produceListing.findUnique({
        where: { id: item.produceListingId },
        include: { farmer: { include: { fpo: { select: { tenantId: true } } } } }
      });

      if (!listing) {
        throw new NotFoundError(`Produce listing ${item.produceListingId} not found`);
      }

      // Tenant isolation: producer's FPO must belong to same tenant as buyer
      if (listing.farmer?.fpo?.tenantId !== tenantId) {
        throw new NotFoundError('Produce listing not available');
      }

      // Availability check
      if (!listing.available) {
        throw new ValidationError(`Produce ${listing.id} is not available for sale`);
      }

      // Quantity check
      if (item.quantity > listing.quantity) {
        throw new ValidationError(`Insufficient quantity for ${listing.id}. Requested: ${item.quantity}, Available: ${listing.quantity}`);
      }

      const unitPrice = listing.pricePerUnit;
      totalAmount += parseFloat(unitPrice) * item.quantity;

      // FIX: store per-item listing quantity so transaction uses the correct value
      orderItems.push({
        produceListingId: item.produceListingId,
        quantity: item.quantity,
        unitPrice,
        listingQuantity: listing.quantity,
      });
    }

    // Create order within transaction
    return (prisma as any).$transaction(async (tx: any) => {
      const order = await tx.salesOrder.create({
        data: {
          orderNumber,
          fpoId: input.fpoId,
          buyerId: buyer.id,
          totalAmount,
          taxAmount: input.taxAmount || 0,
          notes: input.notes,
          status: 'PENDING',
          tenantId,
        },
        include: { buyer: true },
      });

      // Create order items and reduce produce quantity atomically
      for (const item of orderItems) {
        // Dynamic state re-evaluation inside the transaction to avoid TOCTOU
        const listingInTx = await tx.produceListing.findUnique({
          where: { id: item.produceListingId },
        });

        if (!listingInTx) {
          throw new NotFoundError(`Produce listing ${item.produceListingId} not found`);
        }
        if (!listingInTx.available) {
          throw new ValidationError(`Produce ${listingInTx.id} is not available for sale`);
        }
        if (item.quantity > listingInTx.quantity) {
          throw new ValidationError(`Insufficient quantity for ${listingInTx.id}. Requested: ${item.quantity}, Available: ${listingInTx.quantity}`);
        }

        await tx.salesItem.create({
          data: {
            salesOrderId: order.id,
            produceListingId: item.produceListingId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          },
        });

        const newQuantity = listingInTx.quantity - item.quantity;
        await tx.produceListing.update({
          where: { id: item.produceListingId },
          data: {
            quantity: newQuantity,
            available: newQuantity > 0,
          },
        });
      }

      return order;
    });
  }

  async listOrders(filters: any) {
    // FIX: validate tenantId is present before building query
    if (!filters.tenantId) {
      throw new ValidationError('tenantId is required for listing orders');
    }
    const where: any = { tenantId: filters.tenantId };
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
