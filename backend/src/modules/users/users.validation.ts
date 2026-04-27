import { z } from 'zod';

export const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  email: z.string().email().optional(),
  phone: z.string().min(10).optional(),
  panchayat: z.string().optional(),
  district: z.string().optional(),
  state: z.string().optional(),
  isActive: z.boolean().optional(),
});

export const createUserSchema = z.object({
  mobile: z.string().min(10),
  password: z.string().min(6),
  name: z.string().min(2),
  tenantId: z.string().uuid(),
  roles: z.array(z.string()).optional(),
});
