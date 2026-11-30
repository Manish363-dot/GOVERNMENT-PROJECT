import { Router } from 'express';
import { paymentController } from '../controllers/payment.controller';
import { authMiddleware, requireAdmin } from '../../../shared/middleware/auth';

const router = Router();

// Health check
router.get('/health', (req, res) => paymentController.getHealth(req, res));

// e-Challan generation (Admin authenticated)
router.post('/challan', authMiddleware, requireAdmin, (req, res) => paymentController.createChallan(req, res));

// Payment verification (Admin authenticated)
router.post('/verify', authMiddleware, requireAdmin, (req, res) => paymentController.verifyPayment(req, res));

// Payment Gateway Webhook
router.post('/webhook', (req, res) => paymentController.handleWebhook(req, res));

export default router;
