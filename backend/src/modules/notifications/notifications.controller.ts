import { Response } from 'express';
import { AuthRequest } from '../../shared/middleware/auth.middleware';
import { notificationsService } from './notifications.service';
import { successResponse } from '../../shared/utils/apiResponse';
import asyncHandler from '../../shared/utils/asyncHandler';

export class NotificationsController {
  getMyNotifications = asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user?.id;
    const tenantId = req.user?.tenantId;
    if (!userId || !tenantId) return res.status(401).json({ success: false });

    const page = parseInt(req.query.page as any) || 1;
    const limit = parseInt(req.query.limit as any) || 20;

    const result = await notificationsService.getNotifications(userId, tenantId, page, limit);
    return successResponse(res, 'Notifications retrieved successfully', result.notifications, 200, {
      unreadCount: result.unreadCount,
      page: result.page,
      limit: result.limit
    });
  });

  markAsRead = asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user?.id;
    const tenantId = req.user?.tenantId;
    if (!userId || !tenantId) return res.status(401).json({ success: false });
    const notification = await notificationsService.markRead(req.params.id as string, userId, tenantId);
    return successResponse(res, 'Notification marked as read', notification);
  });

  markAllAsRead = asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user?.id;
    const tenantId = req.user?.tenantId;
    if (!userId || !tenantId) return res.status(401).json({ success: false });

    await notificationsService.markAllRead(userId, tenantId);
    return successResponse(res, 'All notifications marked as read');
  });
}

export const notificationsController = new NotificationsController();
export default notificationsController;
