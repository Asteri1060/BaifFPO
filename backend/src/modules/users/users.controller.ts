import { Response } from 'express';
import { AuthRequest } from '../../shared/middleware/auth.middleware';
import { usersService } from './users.service';
import { successResponse } from '../../shared/utils/apiResponse';
import asyncHandler from '../../shared/utils/asyncHandler';
import { updateUserSchema } from './users.validation';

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
    const updatedProfile = await usersService.updateProfile(userId, validatedData);
    
    return successResponse(res, 'Profile updated successfully', updatedProfile);
  });

  getUsers = asyncHandler(async (req: AuthRequest, res: Response) => {
    const tenantId = req.user?.tenantId;
    const page = parseInt(req.query.page as any) || 1;
    const limit = parseInt(req.query.limit as any) || 20;

    const result = await usersService.getAllUsers(tenantId, page, limit);
    return successResponse(res, 'Users retrieved successfully', result.users, 200, {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages
    });
  });

  getUserById = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    const user = await usersService.getProfile(id as any);
    return successResponse(res, 'User retrieved successfully', user);
  });

  updateUser = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    const validatedData = updateUserSchema.parse(req.body);
    const updatedUser = await usersService.updateProfile(id as any, validatedData);
    
    return successResponse(res, 'User updated successfully', updatedUser);
  });
}

export const usersController = new UsersController();
export default usersController;
