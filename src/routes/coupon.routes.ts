/**
 * Coupon Routes
 */
import { Router } from 'express';
import { couponController } from '../controllers/coupon.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/', (req, res, next) => couponController.getAvailableCoupons(req, res, next));
router.post('/validate', authMiddleware, (req, res, next) =>
  couponController.validateCoupon(req, res, next)
);

export default router;
