/**
 * Authentication Routes
 */
import { Router } from 'express';
import { authController } from '../controllers/auth.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { rateLimiter } from '../middleware/rateLimit.middleware.js';
import { validateRequest } from '../middleware/validation.middleware.js';
import { uploadKycFile } from '../middleware/upload.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { UserRole } from '../types/index.js';
import {
  basicRoleRegisterSchema,
  adminRegistrationSchema,
  deliveryOnboardingSchema,
  loginSchema,
  otpVerificationSchema,
  refreshTokenSchema,
  registerSchema,
  restaurantOnboardingSchema,
} from '../validators/index.js';

const router = Router();

// Rate limited auth endpoints
const authLimiter = rateLimiter({ windowSeconds: 60, maxRequests: 30, keyPrefix: 'auth' });

// Unified registration
router.post('/register', authLimiter, validateRequest({ body: registerSchema }), (req, res, next) =>
  authController.register(req, res, next)
);

// Role-specific onboarding registrations
router.post('/register/customer', authLimiter, validateRequest({ body: basicRoleRegisterSchema }), (req, res, next) =>
  authController.registerCustomer(req, res, next)
);

router.post('/register/restaurant', authLimiter, validateRequest({ body: basicRoleRegisterSchema }), (req, res, next) =>
  authController.registerRestaurant(req, res, next)
);

router.post('/register/delivery', authLimiter, validateRequest({ body: basicRoleRegisterSchema }), (req, res, next) =>
  authController.registerDelivery(req, res, next)
);

router.post('/register/admin', authLimiter, validateRequest({ body: adminRegistrationSchema }), (req, res, next) =>
  authController.registerAdmin(req, res, next)
);

// Login (supports optional role check)
router.post('/login', authLimiter, validateRequest({ body: loginSchema }), (req, res, next) =>
  authController.login(req, res, next)
);

router.post('/verify-otp', authLimiter, validateRequest({ body: otpVerificationSchema }), (req, res, next) =>
  authController.verifyOtp(req, res, next)
);

router.post('/onboarding/restaurant/document', authMiddleware, requireRole(UserRole.RESTAURANT_OWNER), uploadKycFile, (req, res, next) =>
  authController.uploadKycDocument(req, res, next)
);

router.post('/onboarding/delivery/document', authMiddleware, requireRole(UserRole.DELIVERY_PARTNER), uploadKycFile, (req, res, next) =>
  authController.uploadKycDocument(req, res, next)
);

router.post(
  '/onboarding/restaurant',
  authMiddleware,
  validateRequest({ body: restaurantOnboardingSchema }),
  (req, res, next) => authController.completeRestaurantOnboarding(req, res, next)
);

router.post(
  '/onboarding/delivery',
  authMiddleware,
  validateRequest({ body: deliveryOnboardingSchema }),
  (req, res, next) => authController.completeDeliveryOnboarding(req, res, next)
);

router.post('/refresh', validateRequest({ body: refreshTokenSchema }), (req, res, next) =>
  authController.refresh(req, res, next)
);

router.post('/logout', authMiddleware, (req, res, next) => authController.logout(req, res, next));

router.get('/me', authMiddleware, (req, res) => authController.me(req, res));

export default router;
