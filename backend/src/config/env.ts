import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.string().transform(Number).pipe(z.number().int().positive().min(1).max(65535)).default(5000),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_EXPIRE: z.string().default('15m'),
  JWT_REFRESH_EXPIRE: z.string().default('7d'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  REDIS_HOST: z.string().default('127.0.0.1'),
  REDIS_PORT: z.string().transform(Number).pipe(z.number().int().positive().min(1).max(65535)).default(6379),
  REDIS_PASSWORD: z.string().optional(),
  UPLOAD_DIR: z.string().default('./uploads'),
  MAX_FILE_SIZE: z.string().transform(Number).pipe(z.number().positive()).default(10485760), // 10MB
  RATE_LIMIT_WINDOW: z.string().transform(Number).pipe(z.number().positive()).default(900000), // 15min
  RATE_LIMIT_MAX: z.string().transform(Number).pipe(z.number().positive()).default(100),
  CORS_ORIGIN: z.string().default('*'),
  SENTRY_DSN: z.string().optional(),
});

const envVars = envSchema.safeParse(process.env);

if (!envVars.success) {
  console.error('❌ Invalid environment variables:', envVars.error.format());
  process.exit(1);
}

export const {
  NODE_ENV,
  PORT,
  DATABASE_URL,
  JWT_SECRET,
  JWT_REFRESH_SECRET,
  JWT_EXPIRE,
  JWT_REFRESH_EXPIRE,
  LOG_LEVEL,
  REDIS_HOST,
  REDIS_PORT,
  REDIS_PASSWORD,
  UPLOAD_DIR,
  MAX_FILE_SIZE,
  RATE_LIMIT_WINDOW,
  RATE_LIMIT_MAX,
  CORS_ORIGIN,
  SENTRY_DSN,
} = envVars.data;
