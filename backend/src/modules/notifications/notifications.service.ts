import { notificationsRepository } from './notifications.repository';
import { NotFoundError } from '../../shared/utils/errors';

export class NotificationsService {
  async getNotifications(userId: string, tenantId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [notifications, unreadCount] = await Promise.all([
      notificationsRepository.findAll(userId, tenantId, skip, limit),
      notificationsRepository.countUnread(userId, tenantId)
    ]);

    return {
      notifications,
      unreadCount,
      page,
      limit
    };
  }

  async markRead(id: string, userId: string, tenantId: string) {
    // Verify notification belongs to user and tenant
    const notification = await notificationsRepository.findById(id);
    if (!notification) throw new NotFoundError('Notification not found');
    if (notification.userId !== userId || notification.tenantId !== tenantId) {
      throw new NotFoundError('Notification not found');
    }
    return notificationsRepository.markAsRead(id);
  }

  async markAllRead(userId: string, tenantId: string) {
    return notificationsRepository.markAllAsRead(userId, tenantId);
  }

  async sendNotification(data: { userId: string; tenantId: string; title: string; message: string; type?: string }) {
    return notificationsRepository.create(data);
  }
}

export const notificationsService = new NotificationsService();
export default notificationsService;
