import { describe, it, expect, vi, beforeEach } from 'vitest';
import { authService } from '../src/modules/auth/auth.service';
import { authRepository } from '../src/modules/auth/auth.repository';
import { UnauthorizedError } from '../src/shared/utils/errors';

describe('Auth Negative Tests (Hardening)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('SHOULD detect suspicious login when IP changes significantly', async () => {
    // Mock last session with different IP
    vi.spyOn(authRepository, 'detectSuspiciousLogin').mockResolvedValue(true);
    vi.spyOn(authRepository, 'findUserByMobile').mockResolvedValue({
      id: 'u1', password: 'hashed_password', tenantId: 't1', roles: [{ role: { name: 'ADMIN' } }]
    } as any);
    vi.spyOn(require('bcrypt'), 'compare').mockResolvedValue(true);

    const result = await authService.login('1234567890', 'any', 't1', {
      deviceId: 'd1', deviceName: 'phone', ip: '1.2.3.4', userAgent: 'abc'
    });

    expect(result.suspiciousLogin).toBe(true);
  });

  it('SHOULD throw UnauthorizedError on refresh token reuse detection', async () => {
    // Mock token not found (Prisma returns null if it was already rotated/deleted)
    vi.spyOn(authRepository, 'findRefreshToken').mockResolvedValue(null);

    await expect(authService.refreshToken('reused_token'))
      .rejects.toThrow('possible reuse detected');
  });

  it('SHOULD block login if tenantId does not match user account', async () => {
    vi.spyOn(authRepository, 'findUserByMobile').mockResolvedValue({
      id: 'u1', tenantId: 'CORRECT_TENANT'
    } as any);

    await expect(authService.login('123', 'pass', 'WRONG_TENANT'))
      .rejects.toThrow(UnauthorizedError);
  });
});
