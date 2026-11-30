import { Router } from 'express';
import { rentalPaymentController } from '../controllers/rentalPayment.controller';
import {
  rentalAdminAuth,
  rentalUserAuth,
  requireRentalPermission,
} from '../middleware/rentalAuth.middleware';

const router = Router();

// ── Tenant: Initiate Online Payment ──────────────────────────────────────────
router.post(
  '/initiate',
  rentalUserAuth,
  (req: any, res: any) => rentalPaymentController.initiatePayment(req, res)
);

// ── Tenant / Signed Gateway Callback: Verify Payment ─────────────────────────
router.post(
  '/verify',
  (req: any, res: any) => {
    const hasAdminToken = Boolean(req.cookies?.rental_admin_token || req.headers.authorization);
    const hasUserToken = Boolean(req.cookies?.rental_user_token);
    if (hasAdminToken) {
      return rentalAdminAuth(req, res, (err?: any) => {
        if (!err && req.rentalAdmin) {
          return rentalPaymentController.verifyPayment(req, res);
        }
        return rentalUserAuth(req, res, () => rentalPaymentController.verifyPayment(req, res));
      });
    }
    if (hasUserToken) {
      return rentalUserAuth(req, res, () => rentalPaymentController.verifyPayment(req, res));
    }
    // Unauthenticated gateway webhook must present a valid HMAC signature verified in service
    return rentalPaymentController.verifyPayment(req, res);
  }
);

// ── Admin: Financial Audit Ledger ───────────────────────────────────────────
router.get(
  '/audit',
  rentalAdminAuth,
  (req: any, res: any) => rentalPaymentController.getAuditLedger(req, res)
);

// ── Admin: In-Person Office Counter Payment Collection ───────────────────────
router.post(
  '/counter',
  rentalAdminAuth,
  requireRentalPermission('record_payments'),
  (req: any, res: any) => rentalPaymentController.recordCounterPayment(req, res)
);

// ── Admin & SubAdmin: Multi-Month Rent Collection ────────────────────────────
router.post(
  '/collect-multi',
  rentalAdminAuth,
  requireRentalPermission('record_payments'),
  (req: any, res: any) => rentalPaymentController.collectMultiMonthPayment(req, res)
);

export default router;
