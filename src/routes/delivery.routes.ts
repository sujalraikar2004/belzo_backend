/**
 * Delivery Partner Routes
 */
import { Router } from 'express';
import { deliveryController } from '../controllers/delivery.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { requireRole, requireVerifiedPartner } from '../middleware/role.middleware.js';
import { validateRequest } from '../middleware/validation.middleware.js';
import { UserRole } from '../types/index.js';
import { completeDeliverySchema, deliveryCancellationSchema, deliveryLocationSchema } from '../validators/index.js';

const router = Router();

router.use(authMiddleware);
router.use(requireRole(UserRole.DELIVERY_PARTNER, UserRole.ADMIN));
router.use(requireVerifiedPartner);

router.post('/status', (req, res, next) => deliveryController.updateOnlineStatus(req, res, next));
router.get('/offers', (req, res, next) => deliveryController.getOffers(req, res, next));
router.post('/offers/:id/accept', (req, res, next) => deliveryController.acceptOffer(req, res, next));
router.post('/offers/:id/decline', (req, res, next) => deliveryController.declineOffer(req, res, next));

router.get('/active', (req, res, next) => deliveryController.getActiveDelivery(req, res, next));
router.get('/orders/:id/navigation', (req, res, next) =>
  deliveryController.getNavigationGuidance(req, res, next)
);
router.post(
  '/location',
  validateRequest({ body: deliveryLocationSchema }),
  (req, res, next) => deliveryController.updateLocation(req, res, next)
);

router.post('/orders/:id/reached-restaurant', (req, res, next) =>
  deliveryController.reachedRestaurant(req, res, next)
);

router.post('/orders/:id/picked-up', (req, res, next) =>
  deliveryController.pickedUpOrder(req, res, next)
);

router.post(
  '/orders/:id/complete',
  validateRequest({ body: completeDeliverySchema }),
  (req, res, next) => deliveryController.completeDelivery(req, res, next)
);

router.post(
  '/orders/:id/cancel',
  validateRequest({ body: deliveryCancellationSchema }),
  (req, res, next) => deliveryController.cancelDelivery(req, res, next)
);

router.get('/earnings', (req, res, next) => deliveryController.getEarnings(req, res, next));
router.get('/history', (req, res, next) => deliveryController.getHistory(req, res, next));

export default router;
