/**
 * Restaurant Partner Routes
 */
import { Router } from 'express';
import { restaurantController } from '../controllers/restaurant.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { UserRole } from '../types/index.js';

const router = Router();

router.use(authMiddleware);
router.use(requireRole(UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF, UserRole.ADMIN));

router.get('/dashboard', (req, res, next) => restaurantController.getDashboard(req, res, next));
router.get('/orders', (req, res, next) => restaurantController.getOrders(req, res, next));

router.post('/orders/:id/accept', (req, res, next) => restaurantController.acceptOrder(req, res, next));
router.post('/orders/:id/reject', (req, res, next) => restaurantController.rejectOrder(req, res, next));
router.post('/orders/:id/preparing', (req, res, next) => restaurantController.startPreparing(req, res, next));
router.post('/orders/:id/ready', (req, res, next) => restaurantController.markOrderReady(req, res, next));

router.get('/menu', (req, res, next) => restaurantController.getMenu(req, res, next));
router.post('/menu', (req, res, next) => restaurantController.createMenuItem(req, res, next));
router.patch('/menu/:id', (req, res, next) => restaurantController.updateMenuItem(req, res, next));

router.post('/availability', (req, res, next) => restaurantController.toggleAvailability(req, res, next));

export default router;
