import { Response } from 'express';
import { rentalAuthService } from '../services/rentalAuth.service';
import { AuthenticatedRentalRequest } from '../middleware/rentalAuth.middleware';
import { sendSuccess, sendError } from '../../../shared/utils/response.util';
import { rentalPrisma } from '../../../shared/config/rentalPrisma';
import { z } from 'zod';

const adminLoginSchema = z.object({
  identifier: z.string().min(3, 'Mobile number or Email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const subAdminCreateSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required'),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/, 'Valid 10-digit mobile number required'),
  email: z.string().trim().email('Valid email address required').optional().or(z.literal('')),
  initialPassword: z.string().min(8, 'Password must be at least 8 characters'),
  permissions: z.array(z.string()).optional(),
});

const subAdminUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').optional(),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/, 'Valid 10-digit mobile number required').optional(),
  email: z.string().trim().email('Valid email address required').optional().or(z.literal('')).nullable(),
  password: z.string().min(8, 'Password must be at least 8 characters').optional().or(z.literal('')),
  permissions: z.array(z.string()).optional(),
});

const getAdminCookieOptions = (req: AuthenticatedRentalRequest) => {
  const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() || '';
  const originHost = (() => {
    try {
      return req.headers.origin ? new URL(req.headers.origin).hostname : '';
    } catch {
      return '';
    }
  })();
  const host = (forwardedHost || originHost || req.hostname || req.headers.host || '').toLowerCase();
  const isProdDomain = host.endsWith('zilapanchayatalmora.in');
  const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host.endsWith('.localhost');
  const forwardedProto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim();
  const isHttps = req.secure || forwardedProto === 'https' || isProdDomain;

  return {
    httpOnly: true,
    secure: !isLocalHost && (process.env.NODE_ENV === 'production' || isHttps),
    sameSite: 'lax' as const,
    path: '/',
    ...(isProdDomain ? { domain: '.zilapanchayatalmora.in' } : {}),
  };
};

export class RentalAuthController {
  /**
   * POST /api/rental/auth/admin/login
   * Administrator Login (Super Admin & Sub Admin) with rate limiting
   */
  async adminLogin(req: AuthenticatedRentalRequest, res: Response) {
    try {
      const parsed = adminLoginSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(res, parsed.error.issues[0]?.message || 'Invalid input data', 400);
      }

      const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || 'Unknown';
      const result = await rentalAuthService.adminLogin(parsed.data.identifier, parsed.data.password, clientIp);

      const cookieOpts = getAdminCookieOptions(req);
      if (cookieOpts.domain) {
        res.clearCookie('rental_admin_token', { path: '/' });
      }
      res.cookie('rental_admin_token', result.token, {
        ...cookieOpts,
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      });

      return sendSuccess(res, { admin: result.admin }, 'Administrator logged in successfully');
    } catch (err: any) {
      return sendError(res, err.message || 'Authentication failed', 401);
    }
  }

  /**
   * POST /api/rental/auth/admin/logout
   * Clear admin session cookie
   */
  async adminLogout(req: AuthenticatedRentalRequest, res: Response) {
    res.clearCookie('rental_admin_token', getAdminCookieOptions(req));
    res.clearCookie('rental_admin_token');
    return sendSuccess(res, null, 'Administrator logged out successfully');
  }

  /**
   * GET /api/rental/auth/admin/me
   * Get current authenticated administrator profile session
   */
  async getAdminProfile(req: AuthenticatedRentalRequest, res: Response) {
    try {
      if (!req.rentalAdmin) {
        return sendError(res, 'Administrator authentication required', 401);
      }

      const admin = await rentalPrisma.rentalAdmin.findUnique({
        where: { id: req.rentalAdmin.adminId },
        select: {
          id: true,
          full_name: true,
          role: true,
          mobile: true,
          email: true,
          permissions: true,
        },
      });

      if (!admin) {
        return sendError(res, 'Administrator record not found', 404);
      }

      return sendSuccess(
        res,
        {
          admin: {
            id: admin.id,
            fullName: admin.full_name,
            role: admin.role,
            mobile: admin.mobile,
            email: admin.email,
            permissions: admin.permissions,
          },
        },
        'Administrator profile retrieved'
      );
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to fetch admin profile', 500);
    }
  }

  /**
   * POST /api/rental/auth/admin/subadmins
   * Create Sub Admin (Super Admin only)
   */
  async createSubAdmin(req: AuthenticatedRentalRequest, res: Response) {
    try {
      if (!req.rentalAdmin || req.rentalAdmin.role !== 'SUPER_ADMIN') {
        return sendError(res, 'Only Super Admin can create sub administrator accounts', 403);
      }

      const parsed = subAdminCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(res, parsed.error.issues[0]?.message || 'Invalid sub-admin data', 400);
      }

      const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || 'Unknown';
      const result = await rentalAuthService.createSubAdmin(
        req.rentalAdmin.adminId,
        {
          ...parsed.data,
          email: parsed.data.email || undefined,
        },
        clientIp
      );

      return sendSuccess(res, result, 'Sub Admin created successfully', 201);
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to create Sub Admin', 400);
    }
  }

  /**
   * PATCH/PUT /api/rental/auth/admin/subadmins/:id
   * Update Sub Admin Profile (Super Admin only)
   */
  async updateSubAdmin(req: AuthenticatedRentalRequest, res: Response) {
    try {
      if (!req.rentalAdmin || req.rentalAdmin.role !== 'SUPER_ADMIN') {
        return sendError(res, 'Only Super Admin can update sub administrator profiles', 403);
      }

      const { id } = req.params;
      if (!id) {
        return sendError(res, 'Sub Admin ID is required', 400);
      }

      const parsed = subAdminUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(res, parsed.error.issues[0]?.message || 'Invalid sub-admin profile data', 400);
      }

      const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || 'Unknown';
      const result = await rentalAuthService.updateSubAdmin(req.rentalAdmin.adminId, id, parsed.data, clientIp);

      return sendSuccess(res, result, 'Sub Admin profile updated successfully');
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to update Sub Admin profile', 400);
    }
  }

  /**
   * GET /api/rental/auth/admin/subadmins
   * List all Sub Admins (Super Admin only)
   */
  async listSubAdmins(req: AuthenticatedRentalRequest, res: Response) {
    try {
      if (!req.rentalAdmin || req.rentalAdmin.role !== 'SUPER_ADMIN') {
        return sendError(res, 'Access restricted to Super Admin', 403);
      }

      const list = await rentalAuthService.listSubAdmins();
      return sendSuccess(res, list, 'Sub Admins retrieved successfully');
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to retrieve Sub Admins', 500);
    }
  }

  /**
   * PATCH /api/rental/auth/admin/subadmins/:id/status
   * Toggle Sub Admin Status (Super Admin only)
   */
  async toggleSubAdminStatus(req: AuthenticatedRentalRequest, res: Response) {
    try {
      if (!req.rentalAdmin || req.rentalAdmin.role !== 'SUPER_ADMIN') {
        return sendError(res, 'Access restricted to Super Admin', 403);
      }

      const { id } = req.params;
      const { status } = req.body;

      if (!id || !['ACTIVE', 'INACTIVE'].includes(status)) {
        return sendError(res, 'Valid ID and status (ACTIVE / INACTIVE) are required', 400);
      }

      const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || 'Unknown';
      const result = await rentalAuthService.toggleSubAdminStatus(req.rentalAdmin.adminId, id, status, clientIp);

      return sendSuccess(res, result, `Sub Admin account ${status.toLowerCase()}d successfully`);
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to update Sub Admin status', 400);
    }
  }

  /**
   * DELETE /api/rental/auth/admin/subadmins/:id
   * Delete Sub Admin (Super Admin only)
   */
  async deleteSubAdmin(req: AuthenticatedRentalRequest, res: Response) {
    try {
      if (!req.rentalAdmin || req.rentalAdmin.role !== 'SUPER_ADMIN') {
        return sendError(res, 'Access restricted to Super Admin', 403);
      }

      const { id } = req.params;
      if (!id) {
        return sendError(res, 'Valid Sub Admin ID is required', 400);
      }

      const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || 'Unknown';
      const result = await rentalAuthService.deleteSubAdmin(req.rentalAdmin.adminId, id, clientIp);

      return sendSuccess(res, result, 'Sub Admin deleted successfully');
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to delete Sub Admin', 400);
    }
  }
}

export const rentalAuthController = new RentalAuthController();
