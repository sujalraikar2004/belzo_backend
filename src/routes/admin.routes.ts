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
import { db } from '../repositories/dataStore.js';
import { ADMIN_ROLE_PERMISSIONS } from '../constants/permissions.js';
import { config } from '../config/env.js';
import { deliveryRegionService } from '../services/deliveryRegion.service.js';
import { deliveryRegionSchema } from '../validators/index.js';
import { validateRequest } from '../middleware/validation.middleware.js';

const router = Router();

router.use(authMiddleware);
router.use(requireRole(UserRole.ADMIN));

router.get('/payments', requirePermission('payments.view'), (_req, res) => {
  res.json({ success: true, data: [...db.payments.values()].map(({ razorpaySignature, ...payment }) => payment) });
});
router.get('/refunds', requirePermission('refunds.view'), (_req, res) => { res.json({ success: true, data: [...db.refunds.values()] }); });
router.get('/catalog', requirePermission('catalog.view'), (_req, res) => { res.json({ success: true, data: [...db.menuItems.values()] }); });
router.get('/coupons', requirePermission('catalog.view'), (_req, res) => { res.json({ success: true, data: [...db.coupons.values()] }); });
router.get('/reviews', requirePermission('reviews.view'), (_req, res) => { res.json({ success: true, data: [...db.reviews.values()] }); });
router.get('/admins', requirePermission('admins.view'), (_req, res) => {
  res.json({ success: true, data: [...db.users.values()].filter(u => u.role === UserRole.ADMIN).map(({ passwordHash, refreshToken, ...user }) => user) });
});
router.get('/roles', requirePermission('roles.view'), (_req, res) => { res.json({ success: true, data: Object.entries(ADMIN_ROLE_PERMISSIONS).map(([role, permissions]) => ({ id: role, role, permissions })) }); });
router.get('/settings', requirePermission('settings.view'), (_req, res) => { res.json({ success: true, data: Object.entries(config.pricing).map(([name, value]) => ({ id: name, name, value })) }); });
router.get('/delivery-region', requirePermission('delivery-regions.manage'), (_req, res) => {
  res.json({ success: true, data: deliveryRegionService.get() || null });
});
router.put('/delivery-region', requirePermission('delivery-regions.manage'), validateRequest({ body: deliveryRegionSchema }), (req, res, next) => {
  try {
    const region = deliveryRegionService.save(req.body.geometry.coordinates, req.user!.id);
    res.json({ success: true, message: 'Delivery region saved', data: region });
  } catch (error) {
    next(error);
  }
});
router.get('/analytics', requirePermission('analytics.view'), (req, res, next) => adminController.getDashboard(req, res, next));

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

router.post('/delivery-partners/:id/approve', requirePermission('delivery.update'), (req, res, next) =>
  adminController.approveDeliveryPartner(req, res, next)
);

router.post('/delivery-partners/:id/reject', requirePermission('delivery.update'), (req, res, next) =>
  adminController.rejectDeliveryPartner(req, res, next)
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
