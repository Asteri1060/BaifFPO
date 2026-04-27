import { Router } from 'express';
import { notificationsController } from './notifications.controller';

const router = Router();

/**
 * @route   GET /api/v1/notifications
 * @desc    Get user's notifications
 * @access  Private
 */
router.get('/', notificationsController.getMyNotifications);

/**
 * @route   PATCH /api/v1/notifications/:id/read
 * @desc    Mark notification as read
 * @access  Private
 */
router.patch('/:id/read', notificationsController.markAsRead);

/**
 * @route   PATCH /api/v1/notifications/read-all
 * @desc    Mark all user's notifications as read
 * @access  Private
 */
router.patch('/read-all', notificationsController.markAllAsRead);

export default router;
