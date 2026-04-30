import prisma from '../../config/db';
import bcrypt from 'bcrypt';
import { NotFoundError, ConflictError, ValidationError } from '../../shared/utils/errors';
import { logAudit } from '../../shared/utils/audit.helper';
import { v4 as uuidv4 } from 'uuid';

export class BuyerService {
  async register(input: any, tenantId: string, actorId: string) {
    const existing = await prisma.user.findFirst({
      where: { mobile: input.mobile },
      select: { id: true }
    });
    if (existing) throw new ConflictError('Mobile number already registered');

    const hashedPwd = await bcrypt.hash(input.password || uuidv4().slice(0, 8), 12);

    return prisma.$transaction(async (tx: any) => {
      const user = await tx.user.create({
        data: {
          mobile: input.mobile, name: input.name, email: input.email,
          password: hashedPwd, tenantId,
          roles: { create: { role: { connectOrCreate: { where: { name: 'BUYER' }, create: { name: 'BUYER' } } } } },
        },
      });

      const buyer = await tx.buyer.create({
        data: {
          userId: user.id, 
          companyName: input.companyName, 
          gstNumber: input.gstNumber,
          address: input.address, 
          district: input.district, 
          state: input.state, 
          buyerType: input.buyerType,
        },
        include: { user: { select: { id: true, name: true, mobile: true } } },
      });

      await logAudit({ actorId, tenantId, action: 'REGISTER_BUYER', entity: 'Buyer', entityId: buyer.id });
      return buyer;
    });
  }

  async list(page: number, limit: number, search?: string, tenantId?: string) {
    const where: any = {};
    if (tenantId) where.user = { tenantId }; // Filter by tenant via user
    if (search) {
      where.OR = [
        { companyName: { contains: search, mode: 'insensitive' } },
        { user: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      prisma.buyer.findMany({
        where, skip, take: limit,
        include: { user: { select: { id: true, name: true, mobile: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.buyer.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getById(id: string, tenantId: string) {
    const buyer = await prisma.buyer.findUnique({
      where: { id },
      include: { user: { select: { id: true, name: true, mobile: true, email: true, tenantId: true } } },
    });
    if (!buyer) throw new NotFoundError('Buyer not found');
    
    if (buyer.user.tenantId !== tenantId) {
      throw new NotFoundError('Buyer not found or access denied');
    }
    
    return buyer;
  }

  async update(id: string, data: any, tenantId: string) {
    // Verify buyer belongs to tenant
    const buyer = await prisma.buyer.findUnique({
      where: { id },
      select: { user: { select: { tenantId: true } } }
    });
    if (!buyer || buyer.user.tenantId !== tenantId) {
      throw new NotFoundError('Buyer not found or access denied');
    }

    // Prevent updating tenantId or userId
    const { tenantId: _, userId, ...safeData } = data;
    return prisma.buyer.update({
      where: { id },
      data: safeData,
    });
  }

  async getOrders(buyerId: string, tenantId: string) {
    // Verify buyer belongs to tenant
    const buyer = await prisma.buyer.findUnique({
      where: { id: buyerId },
      select: { user: { select: { tenantId: true } } }
    });
    if (!buyer || buyer.user.tenantId !== tenantId) {
      throw new NotFoundError('Buyer not found or access denied');
    }

    return prisma.salesOrder.findMany({
      where: { buyerId },
      include: { 
        items: { include: { produceListing: { include: { crop: true, farmer: { include: { user: { select: { name: true } } } } } } } }
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getPayments(buyerId: string, tenantId: string) {
    // Verify buyer belongs to tenant
    const buyer = await prisma.buyer.findUnique({
      where: { id: buyerId },
      select: { user: { select: { tenantId: true } } }
    });
    if (!buyer || buyer.user.tenantId !== tenantId) {
      throw new NotFoundError('Buyer not found or access denied');
    }

    return prisma.payment.findMany({
      where: { buyerId }, // Removed tenantId as it's not on Payment model
      include: { invoice: true },
      orderBy: { createdAt: 'desc' },
    });
  }
}

export const buyerService = new BuyerService();
export default buyerService;
