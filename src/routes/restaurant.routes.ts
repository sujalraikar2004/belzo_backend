/**
 * Restaurant Partner Routes
 */
import { Router } from 'express';
import { restaurantController } from '../controllers/restaurant.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { requireRole, requireVerifiedPartner } from '../middleware/role.middleware.js';
import { UserRole } from '../types/index.js';
import { uploadKycFile } from '../middleware/upload.middleware.js';

const router = Router();

router.use(authMiddleware);
router.use(requireRole(UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF, UserRole.ADMIN));
router.use(requireVerifiedPartner);

router.get('/dashboard', (req, res, next) => restaurantController.getDashboard(req, res, next));
router.get('/activity', (req, res, next) => restaurantController.getActivity(req, res, next));
router.patch('/profile', (req, res, next) => restaurantController.updateProfile(req, res, next));
router.post('/reviews/:id/reply', (req, res, next) => restaurantController.replyToReview(req, res, next));
router.post('/offers', (req, res, next) => restaurantController.createOffer(req, res, next));
router.patch('/offers/:id', (req, res, next) => restaurantController.toggleOffer(req, res, next));
router.get('/orders', (req, res, next) => restaurantController.getOrders(req, res, next));

router.post('/orders/:id/accept', (req, res, next) => restaurantController.acceptOrder(req, res, next));
router.post('/orders/:id/reject', (req, res, next) => restaurantController.rejectOrder(req, res, next));
router.post('/orders/:id/preparing', (req, res, next) => restaurantController.startPreparing(req, res, next));
router.post('/orders/:id/ready', (req, res, next) => restaurantController.markOrderReady(req, res, next));

router.get('/menu', (req, res, next) => restaurantController.getMenu(req, res, next));
router.post('/media', uploadKycFile, (req, res, next) => restaurantController.uploadMedia(req, res, next));
router.get('/categories', (req, res, next) => restaurantController.getCategories(req, res, next));
router.post('/categories', (req, res, next) => restaurantController.createCategory(req, res, next));
router.post('/menu', (req, res, next) => restaurantController.createMenuItem(req, res, next));
router.patch('/menu/:id', (req, res, next) => restaurantController.updateMenuItem(req, res, next));

router.post('/availability', (req, res, next) => restaurantController.toggleAvailability(req, res, next));

export default router;
