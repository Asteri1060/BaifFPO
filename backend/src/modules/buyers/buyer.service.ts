import prisma from '../../config/db';
import bcrypt from 'bcrypt';
import { NotFoundError, ConflictError } from '../../shared/utils/errors';
import { logAudit } from '../../shared/utils/audit.helper';
import { v4 as uuidv4 } from 'uuid';

export class BuyerService {
  async register(input: any, tenantId: string, actorId: string) {
    const existing = await (prisma as any).user.findUnique({ where: { mobile: input.mobile } });
    if (existing) throw new ConflictError('Mobile number already registered');

    const hashedPwd = await bcrypt.hash(input.password || uuidv4().slice(0, 8), 12);

    return (prisma as any).$transaction(async (tx: any) => {
      const user = await tx.user.create({
        data: {
          mobile: input.mobile, name: input.name, email: input.email,
          password: hashedPwd, tenantId,
          roles: { create: { role: { connectOrCreate: { where: { name: 'BUYER' }, create: { name: 'BUYER' } } } } },
        },
      });

      const buyer = await tx.buyer.create({
        data: {
          userId: user.id, companyName: input.companyName, gstNumber: input.gstNumber,
          address: input.address, district: input.district, state: input.state, buyerType: input.buyerType,
        },
        include: { user: { select: { id: true, name: true, mobile: true } } },
      });

      await logAudit({ actorId, tenantId, action: 'REGISTER_BUYER', entity: 'Buyer', entityId: buyer.id });
      return buyer;
    });
  }

  async list(page: number, limit: number, search?: string) {
    const where: any = {};
    if (search) {
      where.OR = [
        { companyName: { contains: search, mode: 'insensitive' } },
        { user: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      (prisma as any).buyer.findMany({
        where, skip, take: limit,
        include: { user: { select: { id: true, name: true, mobile: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      (prisma as any).buyer.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getById(id: string) {
    const b = await (prisma as any).buyer.findUnique({
      where: { id },
      include: { user: { select: { id: true, name: true, mobile: true, email: true } } },
    });
    if (!b) throw new NotFoundError('Buyer not found');
    return b;
  }

  async update(id: string, data: any) {
    return (prisma as any).buyer.update({ where: { id }, data });
  }

  async getOrders(buyerId: string) {
    return (prisma as any).salesOrder.findMany({
      where: { buyerId },
      include: { items: { include: { produceListing: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getPayments(buyerId: string) {
    return (prisma as any).payment.findMany({
      where: { buyerId },
      include: { invoice: true },
      orderBy: { createdAt: 'desc' },
    });
  }
}
