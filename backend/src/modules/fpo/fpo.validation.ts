import { z } from 'zod';

export const createFpoSchema = z.object({
  name: z.string().min(2),
  hindiName: z.string().optional(),
  registrationNumber: z.string().optional(),
  address: z.string().optional(),
  taxId: z.string().optional(),
  bankDetails: z.record(z.string(), z.any()).optional(),
  adminId: z.string().uuid().optional(),
});

export const updateFpoSchema = z.object({
  name: z.string().min(2).optional(),
  hindiName: z.string().optional(),
  registrationNumber: z.string().optional(),
  address: z.string().optional(),
  taxId: z.string().optional(),
  bankDetails: z.record(z.string(), z.string()).optional(),
});


