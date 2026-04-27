import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import logger from '../../config/logger';
import {
  JWT_SECRET,
  JWT_REFRESH_SECRET,
  JWT_EXPIRE,
  JWT_REFRESH_EXPIRE,
} from '../../config/env';
import { authRepository } from './auth.repository';
import { UnauthorizedError, NotFoundError, ConflictError, AppError } from '../../shared/utils/errors';
import { RoleType } from '@prisma/client';
import otpUtil from '../../shared/utils/otp.util';
import { logAudit } from '../../shared/utils/audit.helper';
import { DeviceInfo } from '../../middlewares/device.middleware';

export class AuthService {
  /**
   * Request OTP — scoped to tenant, no user existence disclosure.
   */
  async requestOtp(mobile: string, tenantId: string) {
    const user = await authRepository.findUserByMobile(mobile);
    if (!user || user.tenantId !== tenantId) {
      return { message: 'If registered, you will receive an OTP shortly' };
    }
    const otp = otpUtil.generateOtp();
    await otpUtil.storeOtp(mobile, otp);
    console.log(`[OTP DEBUG] Mobile: ${mobile}, OTP: ${otp}`);
    return { message: 'If registered, you will receive an OTP shortly' };
  }

  /**
   * Standard password login with device session tracking and suspicious-login detection.
   */
  async login(mobile: string, password: string, tenantId: string, deviceInfo?: DeviceInfo) {
    if (!mobile || !password || !tenantId) throw new AppError('Missing required fields', 400);
    
    const user = await authRepository.findUserByMobile(mobile);
    if (!user || user.tenantId !== tenantId) {
      throw new UnauthorizedError('Invalid mobile or password');
    }
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) throw new UnauthorizedError('Invalid mobile or password');

    const roles = user.roles.map(r => r.role.name as RoleType);
    const suspiciousLogin = deviceInfo
      ? await authRepository.detectSuspiciousLogin(user.id, deviceInfo.ip)
      : false;

    const tokens = await this.generateTokens(user.id, roles, user.tenantId, deviceInfo);

    // Track device session
    if (deviceInfo) {
      await authRepository.upsertDeviceSession({
        userId: user.id,
        tenantId,
        deviceId: deviceInfo.deviceId,
        deviceName: deviceInfo.deviceName,
        ip: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
      });
    }

    await logAudit({
      actorId: user.id,
      tenantId,
      action: 'LOGIN',
      entity: 'User',
      entityId: user.id,
      after: { ip: deviceInfo?.ip, deviceId: deviceInfo?.deviceId, suspiciousLogin },
    });

    return {
      user: this.sanitizeUser(user, roles),
      ...tokens,
      suspiciousLogin, // Let client show "Login from new location?" warning
    };
  }

  /**
   * OTP login — same session tracking as password login.
   */
  async loginWithOtp(mobile: string, otp: string, tenantId: string, deviceInfo?: DeviceInfo) {
    if (!mobile || !otp || !tenantId) throw new AppError('Missing required fields', 400);
    
    const user = await authRepository.findUserByMobile(mobile);
    if (!user || user.tenantId !== tenantId) throw new UnauthorizedError('Invalid credentials');

    const roles = user.roles.map(r => r.role.name as RoleType);
    try {
      const isValid = await otpUtil.verifyOtp(mobile, otp);
      if (!isValid) throw new UnauthorizedError('Invalid or expired OTP');
    } catch (error: any) {
      if (error.message && error.message.includes('Redis')) {
        throw new AppError('Authentication service temporarily unavailable', 503);
      }
      throw error;
    }

    if (deviceInfo) {
      await authRepository.upsertDeviceSession({
        userId: user.id,
        tenantId,
        deviceId: deviceInfo.deviceId,
        deviceName: deviceInfo.deviceName,
        ip: deviceInfo.ip,
        userAgent: deviceInfo.userAgent,
      });
    }

    const tokens = await this.generateTokens(user.id, roles, user.tenantId, deviceInfo);

    return { user: this.sanitizeUser(user, roles), ...tokens };
  }

  /**
   * Refresh token with rotation + reuse detection.
   *
   * If the SAME token is presented TWICE (reuse attack):
   *   → Revoke ALL sessions (nuclear revocation)
   *   → Throw UnauthorizedError
   */
  async refreshToken(token: string, deviceInfo?: DeviceInfo) {
    const refreshTokenDoc = await authRepository.findRefreshToken(token);

    // Token not found means it was already rotated — possible reuse attack
    if (!refreshTokenDoc) {
      try {
        // Decode token to find the user and nuke ALL their sessions
        const decoded = jwt.decode(token) as any;
        if (decoded && decoded.userId) {
          await this.logoutAllDevices(decoded.userId);
          logger.warn(`Refresh Token Reuse Detected! Nuking all sessions for user ${decoded.userId}.`);
        }
      } catch (err) {
         // If decoding fails, it was a completely malformed token anyway
      }
      throw new UnauthorizedError('Invalid refresh token — possible reuse detected. Please login again.');
    }

    if (refreshTokenDoc.expiresAt < new Date()) {
      await authRepository.deleteRefreshToken(token);
      throw new UnauthorizedError('Refresh token expired');
    }

    const user = refreshTokenDoc.user;
    const roles = user.roles.map(r => r.role.name as RoleType);

    // Rotate: delete old token, issue new one with incremented version
    await authRepository.deleteRefreshToken(token);
    const newVersion = refreshTokenDoc.tokenVersion + 1;
    const tokens = await this.generateTokens(user.id, roles, user.tenantId, deviceInfo, newVersion);

    return tokens;
  }

  /**
   * Logout from current device.
   */
  async logout(token: string, deviceInfo?: DeviceInfo) {
    const doc = await authRepository.findRefreshToken(token).catch(() => null);
    await authRepository.deleteRefreshToken(token).catch(() => {});
    if (doc && deviceInfo) {
      await authRepository.revokeSession(doc.userId, deviceInfo.deviceId);
    }
  }

  /**
   * Logout from ALL devices — administrator or user-triggered.
   */
  async logoutAllDevices(userId: string) {
    await authRepository.revokeAllUserTokens(userId);
    await authRepository.revokeAllSessions(userId);
    await logAudit({
      actorId: userId,
      tenantId: 'system',
      action: 'LOGOUT_ALL_DEVICES',
      entity: 'User',
      entityId: userId,
    });
  }

  /**
   * Get all active sessions for a user.
   */
  async getActiveSessions(userId: string) {
    return authRepository.getUserSessions(userId);
  }

  // ─── PRIVATE ─────────────────────────────────────────────────────────────

  private sanitizeUser(user: any, roles: RoleType[]) {
    return {
      id: user.id,
      name: user.name,
      mobile: user.mobile,
      roles,
      tenantId: user.tenantId,
    };
  }

  private async generateTokens(
    userId: string,
    roles: RoleType[],
    tenantId: string,
    deviceInfo?: DeviceInfo,
    version = 1
  ) {
    const accessToken = jwt.sign(
      { userId, roles, tenantId },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRE as any }
    );

    const refreshToken = jwt.sign(
      { userId, tenantId, version },
      JWT_REFRESH_SECRET,
      { expiresIn: JWT_REFRESH_EXPIRE as any }
    );

    const expiresAt = new Date();
    const daysMatch = (JWT_REFRESH_EXPIRE as string).match(/^(\d+)d$/);
    const days = daysMatch ? parseInt(daysMatch[1], 10) : 7;
    expiresAt.setDate(expiresAt.getDate() + days);

    await authRepository.createRefreshToken({
      token: refreshToken,
      tokenVersion: version,
      lastRotatedAt: new Date(),
      deviceId: deviceInfo?.deviceId,
      user: { connect: { id: userId } },
      tenant: { connect: { id: tenantId } },
      expiresAt,
    });

    return { accessToken, refreshToken };
  }
}

export const authService = new AuthService();
export default authService;












