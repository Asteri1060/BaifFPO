import prisma from '../../config/db';
import { Prisma } from '@prisma/client';

export class UsersRepository {
  async findById(id: string) {
    return prisma.user.findUnique({
      where: { id, deletedAt: null },
      include: {
        roles: {
          include: {
            role: true
          }
        },
        farmer: { include: { fpo: { select: { id: true, name: true } } } },
        supplier: true,
        buyer: true
      }
    });
  }

  async findAll(tenantId?: string, skip?: number, take?: number) {
    return prisma.user.findMany({
      where: { 
        tenantId,
        deletedAt: null 
      },
      skip,
      take,
      include: {
        roles: {
          include: {
            role: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  async count(tenantId?: string) {
    return prisma.user.count({
      where: { 
        tenantId,
        deletedAt: null 
      }
    });
  }

  async update(id: string, data: Prisma.UserUpdateInput) {
    return prisma.user.update({
      where: { id },
      data,
      include: {
        roles: {
          include: {
            role: true
          }
        }
      }
    });
  }

  async delete(id: string) {
    return prisma.user.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false }
    });
  }
}

export const usersRepository = new UsersRepository();
export default usersRepository;
