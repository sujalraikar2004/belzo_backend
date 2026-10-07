/**
 * Root API Router - Central API v1 Dispatcher & Health Checks
 */
import { Router } from 'express';
import { isDbConnected, isUsingFallback } from '../config/database.js';
import { cache } from '../config/redis.js';
import adminRoutes from './admin.routes.js';
import authRoutes from './auth.routes.js';
import chatRoutes from './chat.routes.js';
import couponRoutes from './coupon.routes.js';
import customerRoutes from './customer.routes.js';
import deliveryRoutes from './delivery.routes.js';
import paymentRoutes from './payment.routes.js';
import restaurantRoutes from './restaurant.routes.js';
import supportRoutes from './support.routes.js';

const router = Router();

// Health & Liveness Checks
router.get('/health', (req, res) => {
  res.status(200).json({
    status: 'UP',
    platform: 'Belzo',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    database: {
      connected: isDbConnected(),
      mode: isUsingFallback() ? 'IN_MEMORY_REPO' : 'MONGODB',
    },
    redis: {
      connected: true,
      mode: cache.isRealRedis() ? 'REDIS_SERVER' : 'IN_MEMORY_CACHE',
    },
    maps: {
      routing: 'OpenStreetMap (OSRM)',
      turnByTurnNavigation: 'Google Maps Native Mobile Deep Links (Zero-Cost)',
    },
    chat: {
      status: 'ACTIVE',
      roles: ['CUSTOMER', 'DELIVERY_PARTNER', 'ADMIN'],
    },
  });
});

router.get('/ready', (req, res) => {
  if (isDbConnected()) {
    res.status(200).json({ status: 'READY', platform: 'Belzo' });
  } else {
    res.status(503).json({ status: 'NOT_READY' });
  }
});

// Mount API v1 Routers
router.use('/api/v1/auth', authRoutes);
router.use('/api/v1/customers', customerRoutes);
router.use('/api/v1/restaurant', restaurantRoutes);
router.use('/api/v1/delivery', deliveryRoutes);
router.use('/api/v1/admin', adminRoutes);
router.use('/api/v1/payments', paymentRoutes);
router.use('/api/v1/coupons', couponRoutes);
router.use('/api/v1/support', supportRoutes);
router.use('/api/v1', chatRoutes);

// OpenAPI Spec Endpoint
router.get('/api/v1/docs', (req, res) => {
  res.json({
    openapi: '3.0.0',
    info: {
      title: 'Belzo Food Delivery Platform API',
      version: '1.0.0',
      description:
        'Single Source of Truth Central Backend API for Customer, Restaurant Partner, Delivery Partner, and Admin apps on Belzo.',
    },
    servers: [{ url: '/api/v1' }],
    tags: [
      { name: 'Auth', description: 'Authentication and role-based onboarding (Customer, Restaurant, Delivery, Admin)' },
      { name: 'Customer', description: 'Restaurant discovery, menu, checkout, order tracking, and driver chat' },
      { name: 'Restaurant Partner', description: 'Kitchen orders, menu management, and availability' },
      { name: 'Delivery Partner', description: 'Offers, OpenStreetMap telemetry, Google Maps turn-by-turn deep links, and OTP completion' },
      { name: 'Chat', description: 'Real-time order messaging between Customer and Delivery Partner with Admin moderation' },
      { name: 'Admin', description: 'Live operations, moderation, cancellations, refunds, settlements, and audit logs' },
      { name: 'Payments', description: 'Razorpay orders, verification, and webhooks' },
      { name: 'Coupons', description: 'Promotional discount validation' },
      { name: 'Support', description: 'Customer and partner support ticketing' },
    ],
  });
});

export default router;
