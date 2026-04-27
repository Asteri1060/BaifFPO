import prisma from '../../config/db';
import { NotFoundError } from '../../shared/utils/errors';
import { v4 as uuidv4 } from 'uuid';

export class FinanceService {
  async createInvoice(input: any, actorId: string) {
    const invoiceNumber = `INV-${Date.now()}`;
    return (prisma as any).invoice.create({
      data: {
        invoiceNumber,
        type: input.type,
        purchaseOrderId: input.purchaseOrderId,
        salesOrderId: input.salesOrderId,
        subtotal: input.subtotal,
        taxAmount: input.taxAmount || 0,
        totalAmount: input.totalAmount,
        dueDate: input.dueDate ? new Date(input.dueDate) : undefined,
      },
    });
  }

  async listInvoices(filters: any) {
    const where: any = {};
    if (filters.type) where.type = filters.type;
    if (filters.status) where.status = filters.status;

    const skip = (filters.page - 1) * filters.limit;
    const [data, total] = await Promise.all([
      (prisma as any).invoice.findMany({
        where, skip, take: filters.limit,
        include: { purchaseOrder: { select: { poNumber: true } }, salesOrder: { select: { orderNumber: true } }, payments: true },
        orderBy: { createdAt: 'desc' },
      }),
      (prisma as any).invoice.count({ where }),
    ]);
    return { data, meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
  }

  async getInvoice(id: string) {
    const inv = await (prisma as any).invoice.findUnique({
      where: { id },
      include: { payments: true, purchaseOrder: true, salesOrder: true },
    });
    if (!inv) throw new NotFoundError('Invoice not found');
    return inv;
  }

  async recordPayment(input: any, actorId: string) {
    return (prisma as any).$transaction(async (tx: any) => {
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
          const newPaid = parseFloat(invoice.paidAmount) + parseFloat(input.amount);
          const status = newPaid >= parseFloat(invoice.totalAmount) ? 'COMPLETED' : 'PARTIAL';
          await tx.invoice.update({
            where: { id: input.invoiceId },
            data: { paidAmount: newPaid, status },
          });
        }
      }

      // Create ledger entry
      const entityType = input.farmerId ? 'FARMER' : input.supplierId ? 'SUPPLIER' : 'BUYER';
      const entityId = input.farmerId || input.supplierId || input.buyerId;
      if (entityId) {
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
    });
  }

  async listPayments(filters: any) {
    const where: any = {};
    if (filters.status) where.status = filters.status;

    const skip = (filters.page - 1) * filters.limit;
    const [data, total] = await Promise.all([
      (prisma as any).payment.findMany({
        where, skip, take: filters.limit,
        include: { invoice: { select: { invoiceNumber: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      (prisma as any).payment.count({ where }),
    ]);
    return { data, meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
  }

  async getLedger(filters: any) {
    const where: any = {};
    if (filters.entityType) where.entityType = filters.entityType;
    if (filters.entityId) where.entityId = filters.entityId;

    const skip = (filters.page - 1) * filters.limit;
    const [data, total] = await Promise.all([
      (prisma as any).ledger.findMany({
        where, skip, take: filters.limit,
        include: { payment: { select: { id: true, paymentMethod: true, paymentRef: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      (prisma as any).ledger.count({ where }),
    ]);
    return { data, meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
  }

  async getFinancialSummary() {
    const [totalRevenue, totalPayables, totalReceivables, pendingInvoices] = await Promise.all([
      (prisma as any).payment.aggregate({ _sum: { amount: true }, where: { status: 'COMPLETED', buyerId: { not: null } } }),
      (prisma as any).payment.aggregate({ _sum: { amount: true }, where: { status: 'PENDING', supplierId: { not: null } } }),
      (prisma as any).invoice.aggregate({ _sum: { totalAmount: true }, where: { status: 'PENDING', salesOrderId: { not: null } } }),
      (prisma as any).invoice.count({ where: { status: 'PENDING' } }),
    ]);

    return {
      totalRevenue: totalRevenue._sum?.amount || 0,
      totalPayables: totalPayables._sum?.amount || 0,
      totalReceivables: totalReceivables._sum?.totalAmount || 0,
      pendingInvoices,
    };
  }
}
