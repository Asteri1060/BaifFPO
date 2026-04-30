import prisma from '../../config/db';

export class NotificationsRepository {
  async findAll(userId: string, tenantId: string, skip?: number, take?: number) {
    return prisma.notification.findMany({
      where: { userId, tenantId },
      skip,
      take,
      orderBy: { createdAt: 'desc' }
    });
  }

  async findById(id: string) {
    return prisma.notification.findUnique({ where: { id } });
  }

  async countUnread(userId: string, tenantId: string) {
    return prisma.notification.count({
      where: { userId, tenantId, read: false }
    });
  }

  async markAsRead(id: string) {
    return prisma.notification.update({
      where: { id },
      data: { read: true }
    });
  }

  async markAllAsRead(userId: string, tenantId: string) {
    return prisma.notification.updateMany({
      where: { userId, tenantId, read: false },
      data: { read: true }
    });
  }

  async create(data: { userId: string; tenantId: string; title: string; message: string; type?: string }) {
    return prisma.notification.create({
      data: {
        ...data,
        type: (data.type || 'SYSTEM') as any
      }
    });
  }
}

export const notificationsRepository = new NotificationsRepository();
export default notificationsRepository;
