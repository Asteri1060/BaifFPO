import prisma from '../../config/db';
import { POStatus } from '@prisma/client';
import { NotFoundError, ValidationError } from '../../shared/utils/errors';
import { logAudit } from '../../shared/utils/audit.helper';

export class ProcurementService {
  async createPO(input: any, actorId: string, tenantId: string) {
    // Verify FPO belongs to tenant
    const fpo = await prisma.fPO.findUnique({
      where: { id: input.fpoId },
      select: { tenantId: true }
    });
    if (!fpo || fpo.tenantId !== tenantId) {
      throw new NotFoundError('FPO not found or access denied');
    }

    // Verify supplier belongs to tenant
    const supplier = await prisma.supplier.findUnique({
      where: { id: input.supplierId },
      include: { user: { select: { tenantId: true } } }
    });
    if (!supplier || supplier.user?.tenantId !== tenantId) {
      throw new NotFoundError('Supplier not found or access denied');
    }

    const poNumber = `PO-${Date.now()}`;
    let totalAmount = 0;

    // Validate items exist and belong to supplier
    for (const item of input.items) {
      const product = await prisma.supplierProduct.findUnique({
        where: { id: item.supplierProductId }
      });
      if (!product || product.supplierId !== input.supplierId) {
        throw new NotFoundError(`Supplier product ${item.supplierProductId} not found or does not belong to supplier`);
      }
      if (item.quantity <= 0) {
        throw new ValidationError('Item quantity must be positive');
      }
      if (item.unitPrice < 0) {
        throw new ValidationError('Unit price cannot be negative');
      }
      totalAmount += item.unitPrice * item.quantity;
    }

    // FIX: persist validated items using items.create
    return prisma.purchaseOrder.create({
      data: {
        poNumber,
        fpoId: input.fpoId,
        supplierId: input.supplierId,
        totalAmount,
        taxAmount: input.taxAmount || 0,
        deliveryDate: input.deliveryDate ? new Date(input.deliveryDate) : undefined,
        notes: input.notes,
        status: 'DRAFT',
        items: {
          create: input.items.map((item: any) => ({
            supplierProductId: item.supplierProductId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: item.unitPrice * item.quantity,
          })),
        },
      },
      include: {
        items: { include: { supplierProduct: true } },
        supplier: { include: { user: { select: { name: true } } } }
      },
    });
  }

  async listPOs(filters: any) {
    if (!filters.tenantId) {
      throw new ValidationError('tenantId constraint is missing');
    }
    const where: any = { fpo: { tenantId: filters.tenantId } };
    if (filters.fpoId) where.fpoId = filters.fpoId;
    if (filters.status) where.status = filters.status;
    if (filters.supplierId) where.supplierId = filters.supplierId;

    const skip = (filters.page - 1) * filters.limit;
    const [data, total] = await Promise.all([
      prisma.purchaseOrder.findMany({
        where, skip, take: filters.limit,
        include: { supplier: { include: { user: { select: { name: true } } } }, _count: { select: { items: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.purchaseOrder.count({ where }),
    ]);
    return { data, meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
  }

  async getPO(id: string, tenantId: string) {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        items: { include: { supplierProduct: true } },
        supplier: { include: { user: { select: { name: true, mobile: true } } } },
        goodsReceipts: { include: { items: true } },
        invoices: true,
        fpo: { select: { tenantId: true } },
      },
    });
    if (!po) throw new NotFoundError('Purchase order not found');

    if (po.fpo?.tenantId !== tenantId) {
      throw new NotFoundError('Purchase order not found or access denied');
    }

    return po;
  }

  async updatePOStatus(id: string, status: string, actorId: string, tenantId: string) {
    if (!Object.values(POStatus).includes(status as any)) {
      throw new ValidationError(`Invalid PO status: ${status}`);
    }
    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      select: { id: true, status: true, fpo: { select: { tenantId: true } } }
    });
    if (!po || po.fpo?.tenantId !== tenantId) {
      throw new NotFoundError('Purchase order not found or access denied');
    }

    const updated = await prisma.purchaseOrder.update({
      where: { id },
      data: { status: status as any },
    });

    await logAudit({
      actorId,
      tenantId,
      action: 'UPDATE_PO_STATUS',
      entity: 'PurchaseOrder',
      entityId: id,
      after: { status },
    });

    return updated;
  }

  async approvePO(id: string, actorId: string, tenantId: string) {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      select: { id: true, status: true, fpo: { select: { tenantId: true } } }
    });
    if (!po || po.fpo?.tenantId !== tenantId) {
      throw new NotFoundError('Purchase order not found or access denied');
    }

    if (po.status !== 'DRAFT') {
      throw new ValidationError(`Cannot approve PO in status: ${po.status}`);
    }

    const updated = await prisma.purchaseOrder.update({
      where: { id },
      data: { status: 'SENT', approvedBy: actorId },
    });

    await logAudit({
      actorId,
      tenantId,
      action: 'APPROVE_PO',
      entity: 'PurchaseOrder',
      entityId: id,
      after: { status: 'SENT' },
    });

    return updated;
  }

  async createGRN(input: any, actorId: string, tenantId: string) {
    const grnNumber = `GRN-${Date.now()}`;

    return prisma.$transaction(async (tx: any) => {
      // FIX: verify PO using po.tenantId directly
      const po = await tx.purchaseOrder.findUnique({
        where: { id: input.purchaseOrderId },
        select: { id: true, fpo: { select: { tenantId: true } } }
      });
      if (!po || po.fpo?.tenantId !== tenantId) {
        throw new NotFoundError('Purchase order not found or access denied');
      }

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

      // Update PO item received quantities with validation
      for (const item of input.items) {
        if (item.poItemId) {
          const poItem = await tx.pOItem.findUnique({
            where: { id: item.poItemId }
          });

          if (!poItem || poItem.purchaseOrderId !== input.purchaseOrderId) {
            throw new ValidationError(`PO item ${item.poItemId} does not belong to purchase order ${input.purchaseOrderId}`);
          }

          // FIX: coalesce null/undefined to 0 before adding
          const newReceivedQty = (poItem.receivedQty ?? 0) + (item.receivedQty ?? 0);
          if (newReceivedQty > poItem.quantity) {
            throw new ValidationError(`Over-receipt: Item ${poItem.id} ordered ${poItem.quantity}, but total received would be ${newReceivedQty}`);
          }

          await tx.pOItem.update({
            where: { id: item.poItemId },
            data: { receivedQty: newReceivedQty },
          });
        }
      }

      return grn;
    });
  }

  async listGRNs(purchaseOrderId?: string, tenantId?: string) {
    const where: any = {};

    if (purchaseOrderId) {
      // Verify PO belongs to tenant if provided
      const po = await prisma.purchaseOrder.findUnique({
        where: { id: purchaseOrderId },
        select: { fpo: { select: { tenantId: true } } }
      });
      if (!po || po.fpo?.tenantId !== tenantId) {
        throw new NotFoundError('Purchase order not found or access denied');
      }
      where.purchaseOrderId = purchaseOrderId;
    }

    // FIX: always apply tenantId filter via purchaseOrder join so GRNs from other tenants are excluded
    if (tenantId) {
      where.purchaseOrder = { fpo: { tenantId } };
    }

    return prisma.goodsReceipt.findMany({
      where,
      include: { items: true, purchaseOrder: { select: { poNumber: true, fpo: { select: { tenantId: true } } } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getGRN(id: string, tenantId: string) {
    const grn = await prisma.goodsReceipt.findUnique({
      where: { id },
      include: { items: true, purchaseOrder: { select: { poNumber: true, fpo: { select: { tenantId: true } } } } },
    });
    if (!grn) throw new NotFoundError('GRN not found');

    if (grn.purchaseOrder?.fpo?.tenantId !== tenantId) {
      throw new NotFoundError('GRN not found or access denied');
    }

    return grn;
  }
}

export const procurementService = new ProcurementService();
export default procurementService;
