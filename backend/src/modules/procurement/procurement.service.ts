import prisma from '../../config/db';
import { NotFoundError } from '../../shared/utils/errors';
import { logAudit } from '../../shared/utils/audit.helper';

export class ProcurementService {
  async createPO(input: any, actorId: string) {
    const poNumber = `PO-${Date.now()}`;
    let totalAmount = 0;

    for (const item of input.items) {
      totalAmount += item.unitPrice * item.quantity;
    }

    return (prisma as any).purchaseOrder.create({
      data: {
        poNumber,
        fpoId: input.fpoId,
        supplierId: input.supplierId,
        totalAmount,
        taxAmount: input.taxAmount || 0,
        deliveryDate: input.deliveryDate ? new Date(input.deliveryDate) : undefined,
        notes: input.notes,
        items: {
          create: input.items.map((item: any) => ({
            supplierProductId: item.supplierProductId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          })),
        },
      },
      include: { items: { include: { supplierProduct: true } }, supplier: { include: { user: { select: { name: true } } } } },
    });
  }

  async listPOs(filters: any) {
    const where: any = {};
    if (filters.fpoId) where.fpoId = filters.fpoId;
    if (filters.status) where.status = filters.status;
    if (filters.supplierId) where.supplierId = filters.supplierId;

    const skip = (filters.page - 1) * filters.limit;
    const [data, total] = await Promise.all([
      (prisma as any).purchaseOrder.findMany({
        where, skip, take: filters.limit,
        include: { supplier: { include: { user: { select: { name: true } } } }, _count: { select: { items: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      (prisma as any).purchaseOrder.count({ where }),
    ]);
    return { data, meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
  }

  async getPO(id: string) {
    const po = await (prisma as any).purchaseOrder.findUnique({
      where: { id },
      include: {
        items: { include: { supplierProduct: true } },
        supplier: { include: { user: { select: { name: true, mobile: true } } } },
        goodsReceipts: { include: { items: true } },
        invoices: true,
      },
    });
    if (!po) throw new NotFoundError('Purchase order not found');
    return po;
  }

  async updatePOStatus(id: string, status: string, actorId: string) {
    const po = await (prisma as any).purchaseOrder.update({ where: { id }, data: { status } });
    await logAudit({ actorId, tenantId: 'system', action: 'UPDATE_PO_STATUS', entity: 'PurchaseOrder', entityId: id, after: { status } });
    return po;
  }

  async approvePO(id: string, actorId: string) {
    return (prisma as any).purchaseOrder.update({
      where: { id },
      data: { status: 'SENT', approvedBy: actorId },
    });
  }

  async createGRN(input: any, actorId: string) {
    const grnNumber = `GRN-${Date.now()}`;

    return (prisma as any).$transaction(async (tx: any) => {
      const grn = await tx.goodsReceipt.create({
        data: {
          purchaseOrderId: input.purchaseOrderId,
          grnNumber,
          receivedBy: actorId,
          notes: input.notes,
          items: {
            create: input.items.map((item: any) => ({
              itemName: item.itemName,
              expectedQty: item.expectedQty,
              receivedQty: item.receivedQty,
              rejectedQty: item.rejectedQty || 0,
              batchNumber: item.batchNumber,
            })),
          },
        },
        include: { items: true },
      });

      // Update PO item received quantities
      for (const item of input.items) {
        if (item.poItemId) {
          await tx.pOItem.update({
            where: { id: item.poItemId },
            data: { receivedQty: { increment: item.receivedQty } },
          });
        }
      }

      return grn;
    });
  }

  async listGRNs(purchaseOrderId?: string) {
    const where: any = {};
    if (purchaseOrderId) where.purchaseOrderId = purchaseOrderId;

    return (prisma as any).goodsReceipt.findMany({
      where,
      include: { items: true, purchaseOrder: { select: { poNumber: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getGRN(id: string) {
    const grn = await (prisma as any).goodsReceipt.findUnique({
      where: { id },
      include: { items: true, purchaseOrder: { include: { supplier: true } } },
    });
    if (!grn) throw new NotFoundError('GRN not found');
    return grn;
  }
}
