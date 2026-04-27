import redis from '../../config/redis';
import crypto from 'crypto';

/**
 * OTP Utility for generating and verifying numeric codes.
 * Uses Redis for storage and TTL enforcement.
 */

const OTP_EXPIRY = 300; // 5 minutes in seconds

export const otpUtil = {
  /**
   * Generate a random 6-digit numeric OTP.
   */
  generateOtp(): string {
    return crypto.randomInt(100000, 999999).toString();
  },

  /**
   * Store OTP in Redis with mobile number as key.
   */
  async storeOtp(mobile: string, otp: string): Promise<void> {
    const key = `otp:${mobile}`;
    try {
      await redis.set(key, otp, 'EX', OTP_EXPIRY);
    } catch (error: any) {
      throw new Error(`Redis error during OTP storage: ${error.message}`);
    }
  },

  /**
   * Verify OTP against stored value in Redis.
   */
  async verifyOtp(mobile: string, otp: string): Promise<boolean> {
    const key = `otp:${mobile}`;
    try {
      const storedOtp = await redis.get(key);
      if (!storedOtp) return false;
      const isValid = storedOtp === otp;
      if (isValid) {
        // Delete OTP after successful verification to prevent reuse
        await redis.del(key);
      }
      return isValid;
    } catch (error: any) {
      throw new Error(`Redis error during OTP verification: ${error.message}`);
    }
  }
};

export default otpUtil;

