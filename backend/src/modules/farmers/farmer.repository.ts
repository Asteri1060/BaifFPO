import prisma from '../../config/db';
import bcrypt from 'bcrypt';

export class FarmerRepository {
  async findByMobile(mobile: string) {
    return (prisma as any).user.findUnique({ where: { mobile } });
  }

  async countFarmersByFpo(fpoId: string): Promise<number> {
    return (prisma as any).farmer.count({ where: { fpoId } });
  }

  async create(input: any) {
    const hashedPassword = await bcrypt.hash(input.user.password, 12);

    return (prisma as any).$transaction(async (tx: any) => {
      // Create user with FARMER role
      const user = await tx.user.create({
        data: {
          mobile: input.user.mobile,
          name: input.user.name,
          password: hashedPassword,
          tenantId: input.user.tenantId,
          roles: {
            create: {
              role: {
                connectOrCreate: {
                  where: { name: 'FARMER' },
                  create: { name: 'FARMER' },
                },
              },
            },
          },
        },
      });

      // Create farmer profile
      const farmer = await tx.farmer.create({
        data: {
          userId: user.id,
          membershipId: input.membershipId,
          fpoId: input.fpoId,
          villageId: input.villageId,
          address: input.address,
          landholding: input.landholding,
          aadhaar: input.aadhaar,
          pan: input.pan,
          bankAccount: input.bankAccount,
          geoTag: input.geoTag,
        },
        include: { user: { select: { id: true, name: true, mobile: true } }, village: true },
      });

      // Create crop mappings
      if (input.crops?.length) {
        await tx.farmerCrop.createMany({
          data: input.crops.map((c: any) => ({
            farmerId: farmer.id,
            cropId: c.cropId,
            acreage: c.acreage,
            season: c.season,
            year: c.year,
          })),
        });
      }

      return farmer;
    });
  }

  async findByUserId(userId: string) {
    return (prisma as any).farmer.findUnique({
      where: { userId },
      include: {
        user: { select: { id: true, name: true, mobile: true, email: true } },
        village: true,
        fpo: { select: { id: true, name: true } },
        crops: { include: { crop: true } },
      },
    });
  }

  async findById(id: string) {
    return (prisma as any).farmer.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, mobile: true, email: true } },
        village: true,
        fpo: { select: { id: true, name: true } },
        crops: { include: { crop: true } },
      },
    });
  }

  async update(id: string, data: any) {
    const { crops, ...farmerData } = data;

    return (prisma as any).$transaction(async (tx: any) => {
      const farmer = await tx.farmer.update({
        where: { id },
        data: farmerData,
        include: {
          user: { select: { id: true, name: true, mobile: true } },
          village: true,
          crops: { include: { crop: true } },
        },
      });

      if (crops?.length) {
        await tx.farmerCrop.deleteMany({ where: { farmerId: id } });
        await tx.farmerCrop.createMany({
          data: crops.map((c: any) => ({
            farmerId: id,
            cropId: c.cropId,
            acreage: c.acreage,
            season: c.season,
            year: c.year,
          })),
        });
      }

      return farmer;
    });
  }

  async findMany(filters: any): Promise<[any[], number]> {
    const where: any = {};

    if (filters.fpoId) where.fpoId = filters.fpoId;
    if (filters.villageId) where.villageId = filters.villageId;
    if (filters.status === 'active') where.isActive = true;
    if (filters.status === 'inactive') where.isActive = false;

    if (filters.search) {
      where.OR = [
        { membershipId: { contains: filters.search, mode: 'insensitive' } },
        { user: { name: { contains: filters.search, mode: 'insensitive' } } },
        { user: { mobile: { contains: filters.search } } },
      ];
    }

    const [data, total] = await Promise.all([
      (prisma as any).farmer.findMany({
        where,
        skip: filters.skip,
        take: filters.take,
        include: {
          user: { select: { id: true, name: true, mobile: true } },
          village: { select: { id: true, name: true } },
          fpo: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      (prisma as any).farmer.count({ where }),
    ]);

    return [data, total];
  }

  async getTransactions(farmerId: string, skip: number, take: number): Promise<[any[], number]> {
    const where = { farmerId };

    const [payments, total] = await Promise.all([
      (prisma as any).payment.findMany({
        where,
        skip,
        take,
        include: { invoice: true },
        orderBy: { createdAt: 'desc' },
      }),
      (prisma as any).payment.count({ where }),
    ]);

    return [payments, total];
  }

  async deactivate(id: string) {
    return (prisma as any).farmer.update({
      where: { id },
      data: { isActive: false, deletedAt: new Date() },
    });
  }
}
