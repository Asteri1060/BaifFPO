import prisma from '../../config/db';
import { NotFoundError } from '../../shared/utils/errors';

export class ProduceService {
  async create(userId: string, input: any) {
    const farmer = await (prisma as any).farmer.findUnique({ where: { userId } });
    if (!farmer) throw new NotFoundError('Farmer profile not found');

    return (prisma as any).produceListing.create({
      data: {
        farmerId: farmer.id,
        fpoId: farmer.fpoId,
        cropId: input.cropId,
        quantity: input.quantity,
        unit: input.unit || 'kg',
        qualityGrade: input.qualityGrade,
        pricePerUnit: input.pricePerUnit,
        harvestDate: input.harvestDate ? new Date(input.harvestDate) : undefined,
      },
      include: { crop: true, farmer: { include: { user: { select: { name: true } } } } },
    });
  }

  async list(filters: any) {
    const where: any = {};
    if (filters.fpoId) where.fpoId = filters.fpoId;
    if (filters.cropId) where.cropId = filters.cropId;
    if (filters.available !== undefined) where.available = filters.available;

    const skip = (filters.page - 1) * filters.limit;
    const [data, total] = await Promise.all([
      (prisma as any).produceListing.findMany({
        where, skip, take: filters.limit,
        include: {
          crop: true,
          farmer: { include: { user: { select: { name: true } }, village: { select: { name: true } } } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      (prisma as any).produceListing.count({ where }),
    ]);
    return { data, meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
  }

  async getById(id: string) {
    const listing = await (prisma as any).produceListing.findUnique({
      where: { id },
      include: { crop: true, farmer: { include: { user: { select: { name: true, mobile: true } }, village: true } } },
    });
    if (!listing) throw new NotFoundError('Produce listing not found');
    return listing;
  }

  async update(id: string, data: any) {
    return (prisma as any).produceListing.update({ where: { id }, data });
  }

  async toggleAvailability(id: string) {
    const listing = await (prisma as any).produceListing.findUnique({ where: { id } });
    if (!listing) throw new NotFoundError('Produce listing not found');
    return (prisma as any).produceListing.update({
      where: { id },
      data: { available: !listing.available },
    });
  }
}
