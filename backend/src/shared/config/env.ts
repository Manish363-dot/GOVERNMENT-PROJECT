import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const envSchema = z.object({
  PORT: z.string().default('3001'),
  NODE_ENV: z.string().default('development'),
  DATABASE_URL: z.string().url('DATABASE_URL must be a valid URL'),
  RENTAL_DATABASE_URL: z.string().optional(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  ADMIN_PASSKEY: z.string().optional(),
  RENTAL_SUPERADMIN_MOBILE: z.string().optional(),
  RENTAL_SUPERADMIN_INITIAL_PASSWORD: z.string().optional(),
  RENTAL_SUPERADMIN_EMAIL: z.string().optional(),
  RENTAL_SUPERADMIN_NAME: z.string().optional(),
  WEBHOOK_API_KEY: z.string().min(1, 'WEBHOOK_API_KEY is required'),
  MILLITRACK_USER: z.string().optional(),
  MILLITRACK_PASSWORD: z.string().optional(),
  FRONTEND_URL: z.string().default('http://localhost:5175'),
  GOOGLE_CLIENT_ID: z.string().optional(),
  WHATSAPP_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_API_VERSION: z.string().default('v20.0'),
  WHATSAPP_RENTAL_NOTICE_TEMPLATE: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

/**
 * Parse FRONTEND_URL into an array of allowed origins.
 * Supports comma-separated values in the env var.
 * Strips trailing slashes to prevent mismatches.
 */
export function getCorsOrigins(): string[] {
  return env.FRONTEND_URL.split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

/**
 * Strictly and safely validates whether an incoming origin is allowed.
 * 
 * Security Guarantees:
 * 1. Requests with no origin (mobile apps, server-to-server, curl) -> Allowed
 * 2. Explicitly configured origins in FRONTEND_URL (e.g. deployed domain) -> Allowed
 * 3. Localhost & 127.0.0.1 on any port (for local dev/testing) -> Allowed
 * 4. Any external/unauthorized website (e.g. evil.com) -> Blocked
 */
export function isOriginAllowed(origin?: string): boolean {
  if (!origin) return true;

  const normalized = origin.trim().replace(/\/+$/, '');
  const allowed = getCorsOrigins();

  // Allow configured production origins (plus any subdomain under zilapanchayatalmora.in)
  if (allowed.includes(normalized) || /^https:\/\/([a-z0-9-]+\.)?zilapanchayatalmora\.in$/i.test(normalized)) {
    return true;
  }

  // Allow localhost, *.localhost & 127.0.0.1 on any port only during development
  if (env.NODE_ENV !== 'production') {
    const isLocalhost = /^https?:\/\/(([a-z0-9-]+\.)?localhost|127\.0\.0\.1)(:[0-9]+)?$/.test(normalized);
    if (isLocalhost) {
      return true;
    }
  }

  return false;
}
