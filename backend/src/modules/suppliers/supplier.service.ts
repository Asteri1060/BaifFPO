import prisma from '../../config/db';
import bcrypt from 'bcrypt';
import { NotFoundError, ConflictError } from '../../shared/utils/errors';
import { logAudit } from '../../shared/utils/audit.helper';
import { v4 as uuidv4 } from 'uuid';

export class SupplierService {
  async register(input: any, tenantId: string, actorId: string) {
    const existing = await (prisma as any).user.findUnique({ where: { mobile: input.mobile } });
    if (existing) throw new ConflictError('Mobile number already registered');

    const hashedPwd = await bcrypt.hash(input.password || uuidv4().slice(0, 8), 12);

    return (prisma as any).$transaction(async (tx: any) => {
      const user = await tx.user.create({
        data: {
          mobile: input.mobile,
          name: input.name,
          email: input.email,
          password: hashedPwd,
          tenantId,
          roles: {
            create: { role: { connectOrCreate: { where: { name: 'SUPPLIER' }, create: { name: 'SUPPLIER' } } } },
          },
        },
      });

      const supplier = await tx.supplier.create({
        data: {
          userId: user.id,
          companyName: input.companyName,
          gstNumber: input.gstNumber,
          address: input.address,
          district: input.district,
          state: input.state,
        },
        include: { user: { select: { id: true, name: true, mobile: true } } },
      });

      await logAudit({ actorId, tenantId, action: 'REGISTER_SUPPLIER', entity: 'Supplier', entityId: supplier.id });
      return supplier;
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
      (prisma as any).supplier.findMany({
        where, skip, take: limit,
        include: { user: { select: { id: true, name: true, mobile: true } }, _count: { select: { products: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      (prisma as any).supplier.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getById(id: string) {
    const s = await (prisma as any).supplier.findUnique({
      where: { id },
      include: { user: { select: { id: true, name: true, mobile: true, email: true } }, products: true },
    });
    if (!s) throw new NotFoundError('Supplier not found');
    return s;
  }

  async update(id: string, data: any) {
    return (prisma as any).supplier.update({ where: { id }, data });
  }

  async addProduct(supplierId: string, input: any) {
    return (prisma as any).supplierProduct.create({
      data: { supplierId, ...input },
    });
  }

  async getProducts(supplierId: string) {
    return (prisma as any).supplierProduct.findMany({
      where: { supplierId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateProduct(productId: string, data: any) {
    return (prisma as any).supplierProduct.update({ where: { id: productId }, data });
  }

  async submitQuotation(userId: string, input: any) {
    const supplier = await (prisma as any).supplier.findUnique({ where: { userId } });
    if (!supplier) throw new NotFoundError('Supplier profile not found');

    const refNo = `QT-${Date.now()}`;
    return (prisma as any).quotation.create({
      data: {
        supplierId: supplier.id,
        referenceNo: refNo,
        validUntil: input.validUntil,
        totalAmount: input.totalAmount || 0,
        notes: input.notes,
        items: {
          create: input.items.map((item: any) => ({
            supplierProductId: item.supplierProductId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          })),
        },
      },
      include: { items: { include: { supplierProduct: true } } },
    });
  }

  async listQuotations(filters: any) {
    const where: any = {};
    if (filters.supplierId) where.supplierId = filters.supplierId;
    if (filters.status) where.status = filters.status;

    const skip = (filters.page - 1) * filters.limit;
    const [data, total] = await Promise.all([
      (prisma as any).quotation.findMany({
        where, skip, take: filters.limit,
        include: { supplier: { include: { user: { select: { name: true } } } }, items: true },
        orderBy: { createdAt: 'desc' },
      }),
      (prisma as any).quotation.count({ where }),
    ]);
    return { data, meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
  }
}
