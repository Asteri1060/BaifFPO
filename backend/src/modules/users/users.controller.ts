import { Response } from 'express';
import { AuthRequest } from '../../shared/middleware/auth.middleware';
import { usersService } from './users.service';
import { successResponse } from '../../shared/utils/apiResponse';
import asyncHandler from '../../shared/utils/asyncHandler';
import { updateUserSchema } from './users.validation';
import prisma from '../../config/db';

export class UsersController {
  getMe = asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    const profile = await usersService.getProfile(userId);
    return successResponse(res, 'Profile retrieved successfully', profile);
  });

  updateMe = asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    const validatedData = updateUserSchema.parse(req.body);
    
    // Map phone to mobile if present
    const { phone, email, ...rest } = validatedData;
    const updateData: any = { ...rest };
    
    if (email) {
      const existingEmail = await prisma.user.findFirst({
        where: {
          tenantId: req.user?.tenantId,
          email,
          id: { not: userId },
          deletedAt: null,
        }
      });
      if (existingEmail) {
        return res.status(409).json({ success: false, message: 'Email already exists within this tenant' });
      }
      updateData.email = email;
    }

    if (phone) {
      const existingPhone = await prisma.user.findFirst({
        where: {
          tenantId: req.user?.tenantId,
          mobile: phone,
          id: { not: userId },
          deletedAt: null,
        }
      });
      if (existingPhone) {
        return res.status(409).json({ success: false, message: 'Phone number already exists within this tenant' });
      }
      updateData.mobile = phone;
    }

    const updatedProfile = await usersService.updateProfile(userId, updateData);
    return successResponse(res, 'Profile updated successfully', updatedProfile);
  });

  getUsers = asyncHandler(async (req: AuthRequest, res: Response) => {
    const tenantId = req.user?.tenantId;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const result = await usersService.getAllUsers(tenantId, page, limit);
    return successResponse(res, 'Users retrieved successfully', result.users, 200, {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
    });
  });

  getUserById = asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const requester = req.user;
    if (!requester) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const targetUser = await usersService.getProfile(id);
    
    // Strict tenant isolation for everyone
    if (String(targetUser.tenantId) !== String(requester.tenantId)) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Permission checks: SuperAdmin, FPO_ADMIN, CEO can view anyone in the same tenant.
    // Regular users can only view themselves.
    if (
      String(targetUser.id) !== String(requester.id) &&
      !requester.roles.includes('SUPER_ADMIN') &&
      !requester.roles.includes('FPO_ADMIN') &&
      !requester.roles.includes('CEO')
    ) {
      return res.status(403).json({ success: false, message: 'Insufficient permissions' });
    }

    return successResponse(res, 'User retrieved', targetUser);
  });

  updateUser = asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = String(req.params.id);
    const requester = req.user;
    if (!requester) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const targetUser = await usersService.getProfile(id);

    // Strict tenant isolation for everyone
    if (String(targetUser.tenantId) !== String(requester.tenantId)) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (
      id !== String(requester.id) &&
      !requester.roles.includes('SUPER_ADMIN') &&
      !requester.roles.includes('FPO_ADMIN') &&
      !requester.roles.includes('CEO')
    ) {
      return res.status(403).json({ success: false, message: 'Cannot update other users' });
    }

    const validatedData = updateUserSchema.parse(req.body);
    
    const { phone, email, ...rest } = validatedData;
    const updateData: any = { ...rest };

    if (email) {
      const existingEmail = await prisma.user.findFirst({
        where: {
          tenantId: requester.tenantId,
          email,
          id: { not: id },
          deletedAt: null,
        }
      });
      if (existingEmail) {
        return res.status(409).json({ success: false, message: 'Email already exists within this tenant' });
      }
      updateData.email = email;
    }

    if (phone) {
      const existingPhone = await prisma.user.findFirst({
        where: {
          tenantId: requester.tenantId,
          mobile: phone,
          id: { not: id },
          deletedAt: null,
        }
      });
      if (existingPhone) {
        return res.status(409).json({ success: false, message: 'Phone number already exists within this tenant' });
      }
      updateData.mobile = phone;
    }

    const updatedUser = await usersService.updateProfile(id, updateData);
    return successResponse(res, 'User updated', updatedUser);
  });
}

export const usersController = new UsersController();
export default usersController;

