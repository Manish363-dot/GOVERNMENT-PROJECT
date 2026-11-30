import { Request } from 'express';
import rateLimit from 'express-rate-limit';

const isDev = process.env.NODE_ENV === 'development';

export const resolveRentalClientIp = (req: Request): string => {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim();
  return req.ip || req.socket.remoteAddress || 'unknown';
};

/**
 * Strict Rate Limiter for Rental Admin Login (Super Admin & Sub Admin)
 * Limits attempts per 15 minutes per real client IP to block brute-force attacks.
 */
export const rentalAdminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isDev ? 100 : 10,
  keyGenerator: resolveRentalClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    success: false,
    error: 'Too many admin authentication attempts. For security reasons, please wait 15 minutes before retrying.',
    retryAfterMinutes: 15,
  },
});

/**
 * Strict Rate Limiter for Registered Rental User / Tenant Login
 * Limits attempts per 15 minutes per IP.
 */
export const rentalUserLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isDev ? 100 : 10,
  keyGenerator: resolveRentalClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    success: false,
    error: 'Too many login attempts. Your access is temporarily throttled. Please try again after 15 minutes or contact the designated officer.',
    retryAfterMinutes: 15,
  },
});

/**
 * Rate Limiter for Password Reset & Sensitive Account Operations
 * Limits to 3 attempts per 15 minutes per IP.
 */
export const rentalPasswordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 3,
  keyGenerator: resolveRentalClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many password reset requests. Please wait 15 minutes before submitting another request.',
  },
});

/**
 * Rate Limiter for Public Dues Lookup, Feedback & Transliteration
 * Prevents automated scraping / enumeration of tenant mobile numbers.
 */
export const rentalPublicLookupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 300 : 30,
  keyGenerator: resolveRentalClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'बहुत अधिक अनुरोध किए गए हैं। कृपया कुछ मिनट बाद पुनः प्रयास करें। (Too many lookup requests. Please try again shortly.)',
  },
});
