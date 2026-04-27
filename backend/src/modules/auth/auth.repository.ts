import prisma from '../../config/db';
import { Prisma } from '@prisma/client';

export class AuthRepository {
  async findUserByMobile(mobile: string) {
    return prisma.user.findUnique({
      where: { mobile, deletedAt: null },
      include: {
        roles: { include: { role: true } },
        farmer: { include: { fpo: { select: { id: true, name: true } } } },
        supplier: true,
        buyer: true,
      },
    });
  }

  // ─── REFRESH TOKEN ────────────────────────────────────────────────────────

  async createRefreshToken(data: Prisma.RefreshTokenCreateInput) {
    return prisma.refreshToken.create({ data });
  }

  async findRefreshToken(token: string) {
    return prisma.refreshToken.findUnique({
      where: { token },
      include: {
        user: { include: { roles: { include: { role: true } } } },
      },
    });
  }

  /**
   * Find token AND validate its tokenVersion matches expected.
   * Token reuse detection: if version doesn't match, the token is stale/reused.
   */
  async findRefreshTokenWithVersion(token: string, expectedVersion: number) {
    return prisma.refreshToken.findFirst({
      where: { token, tokenVersion: expectedVersion },
      include: {
        user: { include: { roles: { include: { role: true } } } },
      },
    });
  }

  async deleteRefreshToken(token: string) {
    return prisma.refreshToken.delete({ where: { token } }).catch(() => null);
  }

  /**
   * Revoke ALL refresh tokens for a user across all devices.
   * Called on token-reuse detection — nuclear option.
   */
  async revokeAllUserTokens(userId: string) {
    return prisma.refreshToken.deleteMany({ where: { userId } });
  }

  async deleteUserRefreshTokens(userId: string) {
    return prisma.refreshToken.deleteMany({ where: { userId } });
  }

  // ─── DEVICE SESSIONS ─────────────────────────────────────────────────────

  /**
   * Upsert device session — creates on first login, updates on re-login.
   */
  async upsertDeviceSession(data: {
    userId: string;
    tenantId: string;
    deviceId: string;
    deviceName?: string;
    ip?: string;
    userAgent?: string;
  }) {
    return prisma.deviceSession.upsert({
      where: { userId_deviceId: { userId: data.userId, deviceId: data.deviceId } },
      update: {
        lastActive: new Date(),
        ip: data.ip,
        userAgent: data.userAgent,
        isActive: true,
      },
      create: {
        userId: data.userId,
        tenantId: data.tenantId,
        deviceId: data.deviceId,
        deviceName: data.deviceName ?? 'Unknown Device',
        ip: data.ip,
        userAgent: data.userAgent,
        isActive: true,
      },
    });
  }

  /** Fetch all active device sessions for a user. */
  async getUserSessions(userId: string) {
    return prisma.deviceSession.findMany({
      where: { userId, isActive: true },
      orderBy: { lastActive: 'desc' },
    });
  }

  /** Deactivate all sessions (logout all devices). */
  async revokeAllSessions(userId: string) {
    return prisma.deviceSession.updateMany({
      where: { userId, isActive: true },
      data: { isActive: false },
    });
  }

  /** Revoke a single device session. */
  async revokeSession(userId: string, deviceId: string) {
    return prisma.deviceSession.updateMany({
      where: { userId, deviceId },
      data: { isActive: false },
    });
  }

  /**
   * Suspicious login detection: compare new IP location against last known.
   * Returns true if a different location is detected (simple state-level check).
   */
  async detectSuspiciousLogin(userId: string, currentIp: string): Promise<boolean> {
    const lastSession = await prisma.deviceSession.findFirst({
      where: { userId, isActive: true },
      orderBy: { lastActive: 'desc' },
    });
    if (!lastSession || !lastSession.ip) return false;
    // Flag if IP changed significantly (a full geo check would replace this)
    return lastSession.ip !== currentIp;
  }
}

export const authRepository = new AuthRepository();
export default authRepository;

