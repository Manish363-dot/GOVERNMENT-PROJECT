import { Router } from 'express';
import { rentalPropertyController } from '../controllers/rentalProperty.controller';
import { rentalAdminAuth, requireRentalPermission } from '../middleware/rentalAuth.middleware';
import { uploadRentalShopPhotos } from '../../../shared/middleware/upload';

const router = Router();

const shopPhotosUpload = uploadRentalShopPhotos.fields([
  { name: 'shop_photos', maxCount: 3 },
]);

// ── Public: List Available (VACANT) Shops for Citizen Landing Page ───────────
router.get(
  '/public/available',
  (req: any, res: any) => rentalPropertyController.listPublicAvailableProperties(req, res)
);

// ── Admin: Create Commercial Property Asset (with optional 1–3 photos) ───────
router.post(
  '/',
  rentalAdminAuth,
  requireRentalPermission('manage_tenants'),
  ...shopPhotosUpload,
  (req: any, res: any) => rentalPropertyController.createProperty(req, res)
);

// ── Admin: Update / Manage Photos (1–3 photos) on Existing Property ──────────
router.put(
  '/:id/photos',
  rentalAdminAuth,
  requireRentalPermission('manage_tenants'),
  ...shopPhotosUpload,
  (req: any, res: any) => rentalPropertyController.updatePropertyPhotos(req, res)
);

// ── Admin: Update / Edit Existing Commercial Property Details ────────────────
router.put(
  '/:id',
  rentalAdminAuth,
  requireRentalPermission('manage_tenants'),
  (req: any, res: any) => rentalPropertyController.updateProperty(req, res)
);

router.patch(
  '/:id',
  rentalAdminAuth,
  requireRentalPermission('manage_tenants'),
  (req: any, res: any) => rentalPropertyController.updateProperty(req, res)
);

// ── Admin: List All Properties with Filters (Authenticated Only — protects tenant PII) ─
router.get(
  '/',
  rentalAdminAuth,
  (req: any, res: any) => rentalPropertyController.listProperties(req, res)
);

// ── Admin: Single Property Details (Authenticated Only — protects tenant PII) ─
router.get(
  '/:id',
  rentalAdminAuth,
  (req: any, res: any) => rentalPropertyController.getPropertyDetails(req, res)
);

// ── Admin: Allot Property to Tenant ─────────────────────────────────────────
router.post(
  '/:id/assign',
  rentalAdminAuth,
  requireRentalPermission('manage_tenants'),
  (req: any, res: any) => rentalPropertyController.assignProperty(req, res)
);

// ── Admin: Vacate Property ──────────────────────────────────────────────────
router.post(
  '/:id/unassign',
  rentalAdminAuth,
  requireRentalPermission('manage_tenants'),
  (req: any, res: any) => rentalPropertyController.unassignProperty(req, res)
);

// ── Admin: Revise Rent with Audit Trail ──────────────────────────────────────
router.post(
  '/:id/rent-change',
  rentalAdminAuth,
  requireRentalPermission('manage_tenants'),
  (req: any, res: any) => rentalPropertyController.changeRent(req, res)
);

// ── Admin: Rent Change History for Property ─────────────────────────────────
router.get(
  '/:id/rent-history',
  rentalAdminAuth,
  (req: any, res: any) => rentalPropertyController.getRentHistory(req, res)
);

// ── Admin: Complete Past & Current Shop Allotment History + Ledger ───────────
router.get(
  '/:id/allotment-history',
  rentalAdminAuth,
  (req: any, res: any) => rentalPropertyController.getAllotmentHistory(req, res)
);

// ── Admin: Delete Property Asset ────────────────────────────────────────────
router.delete(
  '/:id',
  rentalAdminAuth,
  requireRentalPermission('manage_tenants'),
  (req: any, res: any) => rentalPropertyController.deleteProperty(req, res)
);

export default router;
