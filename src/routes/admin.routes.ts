/**
 * Admin Web Application Routes
 */
import { Router } from 'express';
import { adminController } from '../controllers/admin.controller.js';
import { couponController } from '../controllers/coupon.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/permission.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { UserRole } from '../types/index.js';

const router = Router();

router.use(authMiddleware);
router.use(requireRole(UserRole.ADMIN));

// 1. Dashboard & Live Operations
router.get('/dashboard', requirePermission('dashboard.view'), (req, res, next) =>
  adminController.getDashboard(req, res, next)
);

router.get('/live-operations', requirePermission('dashboard.view'), (req, res, next) =>
  adminController.getLiveOperations(req, res, next)
);

// 2. Restaurants Management
router.get('/restaurants', requirePermission('restaurants.view'), (req, res, next) =>
  adminController.getRestaurants(req, res, next)
);

router.post('/restaurants/:id/approve', requirePermission('restaurants.approve'), (req, res, next) =>
  adminController.approveRestaurant(req, res, next)
);

router.post('/restaurants/:id/reject', requirePermission('restaurants.reject'), (req, res, next) =>
  adminController.rejectRestaurant(req, res, next)
);

router.post('/restaurants/:id/suspend', requirePermission('restaurants.suspend'), (req, res, next) =>
  adminController.suspendRestaurant(req, res, next)
);

// 3. Orders & Operations
router.get('/orders', requirePermission('orders.view'), (req, res, next) =>
  adminController.getOrders(req, res, next)
);

router.post('/orders/:id/cancel', requirePermission('orders.cancel'), (req, res, next) =>
  adminController.cancelOrder(req, res, next)
);

router.post('/orders/:id/refund', requirePermission('refunds.process'), (req, res, next) =>
  adminController.processRefund(req, res, next)
);

// 4. Delivery Partners
router.get('/delivery-partners', requirePermission('delivery.view'), (req, res, next) =>
  adminController.getDeliveryPartners(req, res, next)
);

// 5. Customers
router.get('/customers', requirePermission('customers.view'), (req, res, next) =>
  adminController.getCustomers(req, res, next)
);

router.post('/users/:id/suspend', requirePermission('customers.suspend'), (req, res, next) =>
  adminController.suspendUser(req, res, next)
);

router.post('/users/:id/activate', requirePermission('customers.update'), (req, res, next) =>
  adminController.activateUser(req, res, next)
);

// 6. Settlements & Finance
router.get('/settlements', requirePermission('settlements.view'), (req, res, next) =>
  adminController.getSettlements(req, res, next)
);

router.post('/settlements/:id/pay', requirePermission('settlements.process'), (req, res, next) =>
  adminController.markSettlementPaid(req, res, next)
);

// 7. Coupons
router.post('/coupons', requirePermission('catalog.create'), (req, res, next) =>
  couponController.createCoupon(req, res, next)
);

// 8. Audit Logs
router.get('/audit-logs', requirePermission('audit.view'), (req, res, next) =>
  adminController.getAuditLogs(req, res, next)
);

export default router;
