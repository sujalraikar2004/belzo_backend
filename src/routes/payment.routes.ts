/**
 * Payment Gateway Routes
 */
import { Router } from 'express';
import { paymentController } from '../controllers/payment.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validation.middleware.js';
import { verifyPaymentSchema } from '../validators/index.js';
import { checkoutController } from '../controllers/checkout.controller.js';

const router = Router();
router.post('/checkout-session', authMiddleware, checkoutController.create);
router.get('/checkout', checkoutController.page);
router.post('/checkout/verify', checkoutController.verify);

// Create Razorpay Order
router.post('/create-order', authMiddleware, (req, res, next) =>
  paymentController.createOrder(req, res, next)
);

// Verify Signature
router.post(
  '/verify',
  authMiddleware,
  validateRequest({ body: verifyPaymentSchema }),
  (req, res, next) => paymentController.verifyPayment(req, res, next)
);

// Razorpay Webhook (unauthenticated with HMAC signature header)
router.post('/webhook', (req, res, next) => paymentController.handleWebhook(req, res, next));

export default router;
