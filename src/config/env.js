import 'dotenv/config';
import { z } from 'zod';
export const env = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().default('127.0.0.1'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3100),
    DATABASE_URL: z.url().refine((s) => ['postgres:', 'postgresql:'].includes(new URL(s).protocol)),
    JWT_SECRET: z
      .string()
      .min(32)
      .refine((s) => !/REPLACE_|CHANGE_ME/.test(s)),
    CORS_ORIGINS: z
      .string()
      .default(process.env.RENDER_EXTERNAL_URL || 'http://127.0.0.1:3100,http://localhost:3100'),
    TRUST_PROXY: z.enum(['0', '1']).default('0'),
  })
  .parse(process.env);
