import { z } from 'zod';

export const loginSchema = z.object({
  mobile: z.string().min(10).max(15),
  password: z.string().min(6).optional(),
  otp: z.string().length(6).optional(),
}).refine(data => data.password || data.otp, {
  message: "Either password or OTP must be provided",
  path: ["password"]
});

export const requestOtpSchema = z.object({
  mobile: z.string().min(10).max(15),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1),
});
