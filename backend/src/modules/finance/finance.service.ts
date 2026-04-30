import prisma from '../../config/db';
import { Prisma } from '@prisma/client';
import { NotFoundError, ValidationError } from '../../shared/utils/errors';
import { v4 as uuidv4 } from 'uuid';

export class FinanceService {
  async createInvoice(input: any, actorId: string, tenantId: string) {
    // Validate: exactly one of purchaseOrderId or salesOrderId
    const hasPO = !!input.purchaseOrderId;
    const hasSO = !!input.salesOrderId;
    if (hasPO === hasSO) {
      throw new ValidationError('Exactly one of purchaseOrderId or salesOrderId must be provided');
    }

    // Verify PO/SO belongs to tenant and get subtotal if not provided
    let subtotal = input.subtotal;
    let invoiceType = input.type;

    if (hasPO) {
      const po = await prisma.purchaseOrder.findUnique({
        where: { id: input.purchaseOrderId },
        select: { fpo: { select: { tenantId: true } }, totalAmount: true, status: true }
      });
      if (!po || po.fpo?.tenantId !== tenantId) {
        throw new NotFoundError('Purchase order not found or access denied');
      }
      if (po.status !== 'DELIVERED' && po.status !== 'SENT') {
        throw new ValidationError(`Cannot invoice PO in status: ${po.status}`);
      }
      invoiceType = 'PURCHASE';
      subtotal = subtotal || po.totalAmount;
    } else if (hasSO) {
      const so = await prisma.salesOrder.findUnique({
        where: { id: input.salesOrderId },
        select: { fpo: { select: { tenantId: true } }, totalAmount: true, status: true }
      });
      if (!so || so.fpo?.tenantId !== tenantId) {
        throw new NotFoundError('Sales order not found or access denied');
      }
      if (so.status !== 'DELIVERED') {
        throw new ValidationError(`Cannot invoice SO in status: ${so.status}`);
      }
      invoiceType = 'SALES';
      subtotal = subtotal || so.totalAmount;
    }

    const invoiceNumber = `INV-${Date.now()}`;
    const totalAmount = subtotal + (input.taxAmount || 0);

    return prisma.invoice.create({
      data: {
        invoiceNumber,
        type: invoiceType,
        purchaseOrderId: input.purchaseOrderId,
        salesOrderId: input.salesOrderId,
        subtotal,
        taxAmount: input.taxAmount || 0,
        totalAmount,
        dueDate: input.dueDate ? new Date(input.dueDate) : undefined,
        status: 'PENDING',
      },
      include: {
        purchaseOrder: { select: { poNumber: true } },
        salesOrder: { select: { orderNumber: true } },
        payments: true,
      },
    });
  }

  async listInvoices(filters: any, tenantId: string) {
    const where: any = {
      OR: [
        { purchaseOrder: { fpo: { tenantId } } },
        { salesOrder: { fpo: { tenantId } } },
      ]
    };
    if (filters.type) where.type = filters.type;
    if (filters.status) where.status = filters.status;

    const skip = (filters.page - 1) * filters.limit;
    const [data, total] = await Promise.all([
      prisma.invoice.findMany({
        where, skip, take: filters.limit,
        include: { 
          purchaseOrder: { select: { poNumber: true } }, 
          salesOrder: { select: { orderNumber: true } }, 
          payments: true 
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.invoice.count({ where }),
    ]);
    return { data, meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
  }

  async getInvoice(id: string, tenantId: string) {
    const inv = await prisma.invoice.findUnique({
      where: { id },
      include: { 
        payments: true, 
        purchaseOrder: { select: { fpo: { select: { tenantId: true } } } },
        salesOrder: { select: { fpo: { select: { tenantId: true } } } }
      },
    });
    if (!inv) throw new NotFoundError('Invoice not found');

    // Tenant isolation via PO/SO
    const belongsToTenant = 
      (inv.purchaseOrder?.fpo?.tenantId === tenantId) ||
      (inv.salesOrder?.fpo?.tenantId === tenantId);
    
    if (!belongsToTenant) {
      throw new NotFoundError('Invoice not found or access denied');
    }

    return inv;
  }

  async recordPayment(input: any, actorId: string, tenantId: string) {
    // Validate: must have invoiceId OR party reference
    if (!input.invoiceId && !input.farmerId && !input.supplierId && !input.buyerId) {
      throw new ValidationError('Either invoiceId or party reference (farmerId/supplierId/buyerId) is required');
    }

    // If invoiceId provided, verify belongs to tenant
    if (input.invoiceId) {
      const invoice = await prisma.invoice.findUnique({
        where: { id: input.invoiceId },
        select: { 
          status: true, 
          totalAmount: true, 
          paidAmount: true,
          purchaseOrder: { select: { fpo: { select: { tenantId: true } } } },
          salesOrder: { select: { fpo: { select: { tenantId: true } } } }
        }
      });
      const isInvoiceTenant = 
        (invoice?.purchaseOrder?.fpo?.tenantId === tenantId) ||
        (invoice?.salesOrder?.fpo?.tenantId === tenantId);
      if (!invoice || !isInvoiceTenant) {
        throw new NotFoundError('Invoice not found or access denied');
      }
    } else {
      // If party reference provided, verify tenant membership
      if (input.farmerId) {
        const farmer = await prisma.farmer.findUnique({
          where: { id: input.farmerId },
          include: { fpo: { select: { tenantId: true } } }
        });
        if (!farmer || !farmer.fpo || farmer.fpo.tenantId !== tenantId) {
          throw new NotFoundError('Farmer not found or access denied');
        }
      }
      if (input.supplierId) {
        const supplier = await prisma.supplier.findUnique({
          where: { id: input.supplierId },
          include: { user: { select: { tenantId: true } } }
        });
        if (!supplier || !supplier.user || supplier.user.tenantId !== tenantId) {
          throw new NotFoundError('Supplier not found or access denied');
        }
      }
      if (input.buyerId) {
        const buyer = await prisma.buyer.findUnique({
          where: { id: input.buyerId },
          include: { user: { select: { tenantId: true } } }
        });
        if (!buyer || !buyer.user || buyer.user.tenantId !== tenantId) {
          throw new NotFoundError('Buyer not found or access denied');
        }
      }
    }

    // Atomic idempotency: use exception trapping to avoid TOCTOU race condition
    if (input.idempotencyKey) {
      try {
        return await prisma.$transaction(async (tx: any) => {
          return this._createPaymentInTx(tx, input, tenantId);
        });
      } catch (error: any) {
        if (error.code === 'P2002') {
          const existing = await prisma.payment.findUnique({
            where: { idempotencyKey: input.idempotencyKey }
          });
          if (existing) return existing;
        }
        throw error;
      }
    }

    return prisma.$transaction(async (tx: any) => {
      return this._createPaymentInTx(tx, input, tenantId);
    });
  }

  private async _createPaymentInTx(tx: any, input: any, tenantId: string) {
    const payment = await tx.payment.create({
      data: {
        invoiceId: input.invoiceId,
        farmerId: input.farmerId,
        supplierId: input.supplierId,
        buyerId: input.buyerId,
        amount: input.amount,
        paymentMethod: input.paymentMethod,
        paymentRef: input.paymentRef,
        status: 'COMPLETED',
        idempotencyKey: input.idempotencyKey || uuidv4(),
        notes: input.notes,
      },
    });

    // Update invoice paid amount if linked
    if (input.invoiceId) {
      const invoice = await tx.invoice.findUnique({ where: { id: input.invoiceId } });
      if (invoice) {
        const paidAmountDec = new Prisma.Decimal(invoice.paidAmount);
        const inputAmountDec = new Prisma.Decimal(input.amount);
        const totalAmountDec = new Prisma.Decimal(invoice.totalAmount);
        const newPaidDec = paidAmountDec.plus(inputAmountDec);
        const status = newPaidDec.gte(totalAmountDec) ? 'COMPLETED' : 'PARTIAL';
        await tx.invoice.update({
          where: { id: input.invoiceId },
          data: { paidAmount: newPaidDec, status },
        });
      }
    }

    // Create ledger entry
    const entityType = input.farmerId ? 'FARMER' : input.supplierId ? 'SUPPLIER' : input.buyerId ? 'BUYER' : null;
    const entityId = input.farmerId || input.supplierId || input.buyerId;
    if (entityId && entityType) {
      await tx.ledger.create({
        data: {
          paymentId: payment.id,
          entityType,
          entityId,
          type: input.farmerId ? 'CREDIT' : 'DEBIT',
          amount: input.amount,
          description: input.notes || `Payment ${payment.id}`,
          reference: input.paymentRef,
        },
      });
    }

    return payment;
  }

  async listPayments(filters: any, tenantId: string) {
    const where: any = {
      OR: [
        { invoice: { purchaseOrder: { fpo: { tenantId } } } },
        { invoice: { salesOrder: { fpo: { tenantId } } } },
        { farmer: { fpo: { tenantId } } },
        { supplier: { user: { tenantId } } },
        { buyer: { user: { tenantId } } },
      ]
    };
    if (filters.status) where.status = filters.status;

    const skip = (filters.page - 1) * filters.limit;
    const [data, total] = await Promise.all([
      prisma.payment.findMany({
        where, skip, take: filters.limit,
        include: { invoice: { select: { invoiceNumber: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.payment.count({ where }),
    ]);
    return { data, meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
  }

  async getLedger(filters: any, tenantId: string) {
    const where: any = {
      payment: {
        OR: [
          { invoice: { purchaseOrder: { fpo: { tenantId } } } },
          { invoice: { salesOrder: { fpo: { tenantId } } } },
          { farmer: { fpo: { tenantId } } },
          { supplier: { user: { tenantId } } },
          { buyer: { user: { tenantId } } },
        ]
      }
    };
    if (filters.entityType) where.entityType = filters.entityType;
    if (filters.entityId) where.entityId = filters.entityId;

    const skip = (filters.page - 1) * filters.limit;
    const [data, total] = await Promise.all([
      prisma.ledger.findMany({
        where, skip, take: filters.limit,
        include: { 
          payment: { select: { id: true, paymentMethod: true, paymentRef: true, amount: true } } 
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.ledger.count({ where }),
    ]);
    return { data, meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
  }

  async getFinancialSummary(tenantId: string) {
    const [totalRevenue, totalExpenses, pendingInvoices] = await Promise.all([
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: { 
          status: 'COMPLETED', 
          buyerId: { not: null },
          buyer: { user: { tenantId } }
        }
      }),
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: { 
          status: 'COMPLETED', 
          supplierId: { not: null },
          supplier: { user: { tenantId } }
        }
      }),
      prisma.invoice.count({ 
        where: { 
          status: { in: ['PENDING', 'PARTIAL'] },
          OR: [
            { purchaseOrder: { fpo: { tenantId } } },
            { salesOrder: { fpo: { tenantId } } }
          ]
        } 
      }),
    ]);

    // Compute outstanding balances as (totalAmount - paidAmount) for PENDING/PARTIAL invoices
    const pendingReceivables = await prisma.invoice.findMany({
      where: { 
        status: { in: ['PENDING', 'PARTIAL'] }, 
        salesOrderId: { not: null },
        salesOrder: { fpo: { tenantId } }
      },
      select: { totalAmount: true, paidAmount: true }
    });
    const outstandingReceivables = pendingReceivables.reduce(
      (sum, inv) => sum.plus(new Prisma.Decimal(inv.totalAmount).minus(new Prisma.Decimal(inv.paidAmount))), 
      new Prisma.Decimal(0)
    ).toNumber();

    const pendingPayables = await prisma.invoice.findMany({
      where: { 
        status: { in: ['PENDING', 'PARTIAL'] }, 
        purchaseOrderId: { not: null },
        purchaseOrder: { fpo: { tenantId } }
      },
      select: { totalAmount: true, paidAmount: true }
    });
    const outstandingPayables = pendingPayables.reduce(
      (sum, inv) => sum.plus(new Prisma.Decimal(inv.totalAmount).minus(new Prisma.Decimal(inv.paidAmount))), 
      new Prisma.Decimal(0)
    ).toNumber();

    return {
      totalRevenue: totalRevenue._sum?.amount || 0,
      totalExpenses: totalExpenses._sum?.amount || 0,
      totalPayables: outstandingPayables,
      totalReceivables: outstandingReceivables,
      pendingInvoices,
    };
  }
}

export const financeService = new FinanceService();
export default financeService;
