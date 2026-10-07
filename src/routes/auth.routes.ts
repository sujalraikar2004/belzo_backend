/**
 * Authentication Routes
 */
import { Router } from 'express';
import { authController } from '../controllers/auth.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { rateLimiter } from '../middleware/rateLimit.middleware.js';
import { validateRequest } from '../middleware/validation.middleware.js';
import { loginSchema, refreshTokenSchema, registerSchema } from '../validators/index.js';

const router = Router();

// Rate limited auth endpoints
const authLimiter = rateLimiter({ windowSeconds: 60, maxRequests: 30, keyPrefix: 'auth' });

// Unified registration
router.post('/register', authLimiter, validateRequest({ body: registerSchema }), (req, res, next) =>
  authController.register(req, res, next)
);

// Role-specific onboarding registrations
router.post('/register/customer', authLimiter, (req, res, next) =>
  authController.registerCustomer(req, res, next)
);

router.post('/register/restaurant', authLimiter, (req, res, next) =>
  authController.registerRestaurant(req, res, next)
);

router.post('/register/delivery', authLimiter, (req, res, next) =>
  authController.registerDelivery(req, res, next)
);

router.post('/register/admin', authLimiter, (req, res, next) =>
  authController.registerAdmin(req, res, next)
);

// Login (supports optional role check)
router.post('/login', authLimiter, validateRequest({ body: loginSchema }), (req, res, next) =>
  authController.login(req, res, next)
);

router.post('/refresh', validateRequest({ body: refreshTokenSchema }), (req, res, next) =>
  authController.refresh(req, res, next)
);

router.post('/logout', authMiddleware, (req, res, next) => authController.logout(req, res, next));

router.get('/me', authMiddleware, (req, res) => authController.me(req, res));

export default router;
