import { Router } from 'express';
import { usersController } from './users.controller';
import { authorize } from '../../middlewares/rbac.middleware';
import { RoleType } from '@prisma/client';

const router = Router();

// TODO: Apply authMiddleware globally or to these routes

/**
 * @route   GET /api/v1/users/me
 * @desc    Get current user profile
 * @access  Private
 */
router.get('/me', usersController.getMe);

/**
 * @route   PATCH /api/v1/users/me
 * @desc    Update current user profile
 * @access  Private
 */
router.patch('/me', usersController.updateMe);

/**
 * @route   GET /api/v1/users
 * @desc    Get all users (Admin only)
 * @access  Private/Admin
 */
router.get('/', authorize('SUPER_ADMIN'), usersController.getUsers);

/**
 * @route   GET /api/v1/users/:id
 * @desc    Get user by ID
 * @access  Private
 */
router.get('/:id', usersController.getUserById);

/**
 * @route   PATCH /api/v1/users/:id
 * @desc    Update user profile (Admin only)
 * @access  Private/Admin
 */
router.patch('/:id', authorize('SUPER_ADMIN'), usersController.updateUser);

export default router;
