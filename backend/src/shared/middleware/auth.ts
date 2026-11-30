import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { rentalPrisma, withRentalDbRetry } from '../config/rentalPrisma';
import { AuthenticatedRequest } from '../types';

const swmRentalAdminCache = new Map<
  string,
  { role: 'super_admin' | 'admin'; mobile: string; expiresAt: number }
>();

/**
 * Middleware: Verify custom JWT from Authorization header or cookie.
 * Supports both unified Rental Admin tokens (rental_admin_token / Bearer) and legacy SWM tokens.
 */
export async function authMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.split(' ')[1]?.trim() : null;
    const candidates = [bearer, req.cookies?.rental_admin_token, req.cookies?.access_token].filter(
      Boolean
    ) as string[];

    if (candidates.length === 0) {
      res.status(401).json({ error: 'Missing or invalid authentication token' });
      return;
    }

    let decoded: any = null;
    for (const candidate of candidates) {
      try {
        decoded = jwt.verify(candidate, env.JWT_SECRET, { algorithms: ['HS256'] }) as any;
        if (decoded) break;
      } catch {
        // Try next token source if available
      }
    }

    if (!decoded) {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }

    // Unified Rental Admin token -> grants access to SWM Portal modules too
    if (decoded.adminId && ['SUPER_ADMIN', 'SUB_ADMIN'].includes(decoded.role)) {
      const cached = swmRentalAdminCache.get(decoded.adminId);
      if (cached && cached.expiresAt > Date.now()) {
        req.userId = decoded.adminId;
        req.userEmail = cached.mobile;
        req.userRole = cached.role;
        next();
        return;
      }

      const adminRecord = await withRentalDbRetry(() =>
        rentalPrisma.rentalAdmin.findUnique({
          where: { id: decoded.adminId },
          select: { id: true, role: true, status: true, mobile: true },
        })
      );

      if (!adminRecord || adminRecord.status !== 'ACTIVE') {
        swmRentalAdminCache.delete(decoded.adminId);
        res.status(403).json({ error: 'Administrator account is deactivated or suspended.' });
        return;
      }

      const mappedRole: 'super_admin' | 'admin' =
        adminRecord.role === 'SUPER_ADMIN' ? 'super_admin' : 'admin';

      swmRentalAdminCache.set(decoded.adminId, {
        role: mappedRole,
        mobile: adminRecord.mobile,
        expiresAt: Date.now() + 60_000,
      });

      req.userId = adminRecord.id;
      req.userEmail = adminRecord.mobile;
      req.userRole = mappedRole;
      next();
      return;
    }

    req.userId = decoded.userId;
    req.userEmail = decoded.email;
    req.userRole = decoded.role;
    next();
  } catch {
    res.status(401).json({ error: 'Authentication failed' });
  }
}

/**
 * Middleware: Optional authentication.
 * If valid token is present, sets user data on request; otherwise proceeds as guest without 401.
 */
export async function optionalAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token = req.cookies?.access_token || (authHeader?.startsWith('Bearer ') ? authHeader.split(' ')[1] : null);

    if (!token) {
      return next();
    }

    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as any;
      req.userId = decoded.userId;
      req.userEmail = decoded.email;
      req.userRole = decoded.role;
    } catch {
      // Ignored for guests
    }
    next();
  } catch {
    next();
  }
}

/**
 * Middleware factory: Require a specific role to access a route.
 * Must be used AFTER authMiddleware.
 */
export function requireRole(...roles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.userRole || !roles.includes(req.userRole)) {
      res.status(403).json({ error: `Insufficient permissions. Required role: ${roles.join(' or ')}.` });
      return;
    }
    next();
  };
}

export const requireAdmin = requireRole('admin', 'super_admin');
export const requireSuperAdmin = requireRole('super_admin');
