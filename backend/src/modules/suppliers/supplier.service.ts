import prisma from '../../config/db';
import { NotFoundError, ValidationError } from '../../shared/utils/errors';
import { v4 as uuidv4 } from 'uuid';
import { logAudit } from '../../shared/utils/audit.helper';

export class SupplierService {
  async getProfile(userId: string) {
    const supplier = await (prisma as any).supplier.findUnique({
      where: { userId },
      include: { user: { select: { name: true, mobile: true, email: true } }, products: true },
    });
    if (!supplier) throw new NotFoundError('Supplier profile not found');
    return supplier;
  }

  async getProfileBySupplierId(supplierId: string, tenantId: string) {
    const supplier = await (prisma as any).supplier.findUnique({
      where: { id: supplierId },
      include: { user: { select: { name: true, mobile: true, email: true } } },
    });
    if (!supplier || supplier.tenantId !== tenantId) {
      throw new NotFoundError('Supplier profile not found or access denied');
    }
    return supplier;
  }

  async updateProfile(userId: string, data: any) {
    const supplier = await (prisma as any).supplier.findUnique({ where: { userId } });
    if (!supplier) throw new NotFoundError('Supplier profile not found');

    return (prisma as any).supplier.update({
      where: { userId },
      data: {
        companyName: data.companyName,
        address: data.address,
        pincode: data.pincode,
        gstNumber: data.gstNumber,
        bankAccount: data.bankAccount,
        ifscCode: data.ifscCode,
      },
    });
  }

  async listProducts(supplierId: string, tenantId: string) {
    // Verify supplier belongs to tenant before listing
    const supplier = await (prisma as any).supplier.findUnique({
      where: { id: supplierId },
      select: { tenantId: true }
    });
    if (!supplier || supplier.tenantId !== tenantId) {
      throw new NotFoundError('Supplier not found or access denied');
    }

    return (prisma as any).supplierProduct.findMany({
      where: { supplierId },
      include: { crop: true },
    });
  }

  async addProduct(userId: string, input: any, tenantId: string) {
    const supplier = await (prisma as any).supplier.findUnique({ where: { userId } });
    if (!supplier) throw new NotFoundError('Supplier profile not found');

    if (supplier.tenantId !== tenantId) {
      throw new NotFoundError('Supplier not found or access denied');
    }

    // FIX: validate unitPrice positivity before persisting
    if (input.unitPrice === undefined || input.unitPrice === null) {
      throw new ValidationError('unitPrice is required');
    }
    const unitPriceNum = parseFloat(input.unitPrice);
    if (isNaN(unitPriceNum) || unitPriceNum < 0) {
      throw new ValidationError('unitPrice must be a non-negative number');
    }

    // FIX: validate validUntil is a real future date if provided
    if (input.validUntil !== undefined && input.validUntil !== null) {
      const dateVal = new Date(input.validUntil);
      if (isNaN(dateVal.getTime())) {
        throw new ValidationError('validUntil must be a valid date string');
      }
      if (dateVal <= new Date()) {
        throw new ValidationError('validUntil must be a future date');
      }
    }

    return (prisma as any).supplierProduct.create({
      data: {
        supplierId: supplier.id,
        cropId: input.cropId,
        productName: input.productName,
        description: input.description,
        unitPrice: unitPriceNum,
        unit: input.unit,
        minOrderQuantity: input.minOrderQuantity || 1,
        availableQuantity: input.availableQuantity,
        validUntil: input.validUntil ? new Date(input.validUntil) : undefined,
        isActive: true,
      },
    });
  }

  async updateProduct(productId: string, userId: string, data: any, tenantId: string) {
    const product = await (prisma as any).supplierProduct.findUnique({
      where: { id: productId },
      include: { supplier: { select: { userId: true, tenantId: true } } },
    });

    if (!product || product.supplier?.tenantId !== tenantId) {
      throw new NotFoundError('Product not found or access denied');
    }
    if (product.supplier?.userId !== userId) {
      throw new NotFoundError('Product not found or access denied');
    }

    if (data.unitPrice !== undefined) {
      const up = parseFloat(data.unitPrice);
      if (isNaN(up) || up < 0) throw new ValidationError('unitPrice must be a non-negative number');
      data.unitPrice = up;
    }

    if (data.validUntil !== undefined && data.validUntil !== null) {
      const dv = new Date(data.validUntil);
      if (isNaN(dv.getTime())) throw new ValidationError('validUntil must be a valid date');
      if (dv <= new Date()) throw new ValidationError('validUntil must be a future date');
      data.validUntil = dv;
    }

    return (prisma as any).supplierProduct.update({ where: { id: productId }, data });
  }

  async deleteProduct(productId: string, userId: string, tenantId: string) {
    const product = await (prisma as any).supplierProduct.findUnique({
      where: { id: productId },
      include: { supplier: { select: { userId: true, tenantId: true } } },
    });

    if (!product || product.supplier?.tenantId !== tenantId) {
      throw new NotFoundError('Product not found or access denied');
    }
    if (product.supplier?.userId !== userId) {
      throw new NotFoundError('Product not found or access denied');
    }

    return (prisma as any).supplierProduct.delete({ where: { id: productId } });
  }

  async createQuotation(userId: string, input: any, tenantId: string) {
    const supplier = await (prisma as any).supplier.findUnique({ where: { userId } });
    if (!supplier) throw new NotFoundError('Supplier profile not found');
    if (supplier.tenantId !== tenantId) {
      throw new NotFoundError('Supplier not found or access denied');
    }

    if (!Array.isArray(input.items) || input.items.length === 0) {
      throw new ValidationError('Items cannot be empty');
    }

    if (input.validUntil !== undefined && input.validUntil !== null) {
      const dv = new Date(input.validUntil);
      if (isNaN(dv.getTime())) throw new ValidationError('validUntil must be a valid date');
      if (dv <= new Date()) throw new ValidationError('validUntil must be a future date');
    }

    // FIX: replace Date.now()-only refNo with UUID to prevent collision under concurrency
    const refNo = `QT-${uuidv4()}`;
    let totalAmount = 0;

    for (const item of input.items) {
      if (item.quantity <= 0) throw new ValidationError('Quotation item quantity must be positive');
      if (item.unitPrice < 0) throw new ValidationError('Quotation item unitPrice cannot be negative');
      totalAmount += item.unitPrice * item.quantity;
    }

    return (prisma as any).quotation.create({
      data: {
        refNo,
        supplierId: supplier.id,
        demandId: input.demandId,
        notes: input.notes,
        validUntil: input.validUntil ? new Date(input.validUntil) : undefined,
        totalAmount,
        status: 'PENDING',
        items: {
          create: input.items.map((item: any) => ({
            productName: item.productName,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: item.unitPrice * item.quantity,
            unit: item.unit,
          })),
        },
      },
      include: { items: true },
    });
  }

  async listQuotations(supplierId: string, tenantId: string) {
    // Verify supplier belongs to tenant
    const supplier = await (prisma as any).supplier.findUnique({
      where: { id: supplierId },
      select: { tenantId: true }
    });
    if (!supplier || supplier.tenantId !== tenantId) {
      throw new NotFoundError('Supplier not found or access denied');
    }

    return (prisma as any).quotation.findMany({
      where: { supplierId },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getQuotation(id: string, tenantId: string) {
    const q = await (prisma as any).quotation.findUnique({
      where: { id },
      include: { items: true, supplier: { select: { tenantId: true } } },
    });
    if (!q || q.supplier?.tenantId !== tenantId) {
      throw new NotFoundError('Quotation not found or access denied');
    }
    return q;
  }

  async approveQuotation(id: string, tenantId: string, actorId: string) {
    const q = await (prisma as any).quotation.findUnique({
      where: { id },
      include: { supplier: { select: { tenantId: true } } },
    });
    if (!q || q.supplier?.tenantId !== tenantId) {
      throw new NotFoundError('Quotation not found or access denied');
    }
    if (q.status !== 'PENDING') {
      throw new ValidationError(`Cannot approve quotation in status: ${q.status}`);
    }

    const updated = await (prisma as any).quotation.update({
      where: { id },
      data: { status: 'APPROVED' },
    });

    await logAudit({ actorId, tenantId, action: 'APPROVE_QUOTATION', entity: 'Quotation', entityId: id });
    return updated;
  }

  async rejectQuotation(id: string, tenantId: string, actorId: string) {
    const q = await (prisma as any).quotation.findUnique({
      where: { id },
      include: { supplier: { select: { tenantId: true } } },
    });
    if (!q || q.supplier?.tenantId !== tenantId) {
      throw new NotFoundError('Quotation not found or access denied');
    }
    if (q.status !== 'PENDING') {
      throw new ValidationError(`Cannot reject quotation in status: ${q.status}`);
    }

    const updated = await (prisma as any).quotation.update({
      where: { id },
      data: { status: 'REJECTED' },
    });

    await logAudit({ actorId, tenantId, action: 'REJECT_QUOTATION', entity: 'Quotation', entityId: id });
    return updated;
  }
}

export const supplierService = new SupplierService();
export default supplierService;
