import { Request, Response } from 'express';
import { authService } from './auth.service';
import { successResponse } from '../../shared/utils/apiResponse';
import asyncHandler from '../../shared/utils/asyncHandler';
import { loginSchema, refreshTokenSchema, requestOtpSchema } from './auth.validation';

import { Tenant } from '@prisma/client';

// Extend Request to include tenant and user from middlewares
interface TenantRequest extends Request {
  tenant?: Tenant;
}

export class AuthController {
  login = asyncHandler(async (req: TenantRequest, res: Response) => {
    const validatedData = loginSchema.parse(req.body);
    const tenantId = req.tenant?.id;

    if (!tenantId) {
      return res.status(400).json({ status: 'error', message: 'Tenant context missing' });
    }

    let result;
    if (validatedData.password) {
      result = await authService.login(validatedData.mobile, validatedData.password, tenantId);
    } else if (validatedData.otp) {
      result = await authService.loginWithOtp(validatedData.mobile, validatedData.otp, tenantId);
    } else {
      return res.status(400).json({ status: 'error', message: 'Password or OTP required' });
    }
    
    return successResponse(res, 'Login successful', result);
  });

  refresh = asyncHandler(async (req: Request, res: Response) => {
    const { refreshToken } = refreshTokenSchema.parse(req.body);
    const tokens = await authService.refreshToken(refreshToken);
    
    return successResponse(res, 'Token refreshed', tokens);
  });

  logout = asyncHandler(async (req: Request, res: Response) => {
    const { refreshToken } = refreshTokenSchema.parse(req.body);
    await authService.logout(refreshToken);
    
    return successResponse(res, 'Logout successful');
  });

  requestOtp = asyncHandler(async (req: TenantRequest, res: Response) => {
    const { mobile } = requestOtpSchema.parse(req.body);
    const tenantId = req.tenant?.id;

    if (!tenantId) {
      return res.status(400).json({ status: 'error', message: 'Tenant context missing' });
    }

    const result = await authService.requestOtp(mobile, tenantId);
    return successResponse(res, result.message);
  });
}

export const authController = new AuthController();
export default authController;
