/**
 * Customer Application Routes
 */
import { Router } from 'express';
import { customerController } from '../controllers/customer.controller.js';
import { authMiddleware, optionalAuthMiddleware } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { validateRequest } from '../middleware/validation.middleware.js';
import { UserRole } from '../types/index.js';
import { createOrderSchema, createReviewSchema } from '../validators/index.js';

const router = Router();

// Public / Browsing
router.get('/restaurants', optionalAuthMiddleware, (req, res, next) =>
  customerController.getRestaurants(req, res, next)
);

router.get('/restaurants/:id', optionalAuthMiddleware, (req, res, next) =>
  customerController.getRestaurantById(req, res, next)
);

router.get('/restaurants/:id/menu', optionalAuthMiddleware, (req, res, next) =>
  customerController.getRestaurantMenu(req, res, next)
);

// Protected Customer Actions
router.use(authMiddleware);
router.use(requireRole(UserRole.CUSTOMER, UserRole.ADMIN));

router.post('/calculate-pricing', (req, res, next) =>
  customerController.calculatePricing(req, res, next)
);

router.post('/orders', validateRequest({ body: createOrderSchema }), (req, res, next) =>
  customerController.createOrder(req, res, next)
);

router.get('/orders', (req, res, next) => customerController.getOrders(req, res, next));

router.get('/orders/:id', (req, res, next) => customerController.getOrderById(req, res, next));

router.post('/orders/:id/cancel', (req, res, next) => customerController.cancelOrder(req, res, next));

router.post('/orders/:id/review', validateRequest({ body: createReviewSchema }), (req, res, next) =>
  customerController.createReview(req, res, next)
);

export default router;
