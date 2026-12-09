/**
 * Admin Controller - Central Operations, Moderation & Financial Settlements
 */
import { Request, Response, NextFunction } from 'express';
import { db } from '../repositories/dataStore.js';
import { analyticsService } from '../services/analytics.service.js';
import { auditService } from '../services/audit.service.js';
import { orderService } from '../services/order.service.js';
import { refundService } from '../services/refund.service.js';
import { settlementService } from '../services/settlement.service.js';
import { DeliveryPartnerStatus, OrderStatus, RestaurantStatus, UserRole, VerificationStatus } from '../types/index.js';

export class AdminController {
  async getDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await analyticsService.getPlatformOverview();
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getLiveOperations(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await analyticsService.getLiveOperations();
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getRestaurants(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { status } = req.query;
      let restaurants = Array.from(db.restaurants.values());
      if (status) {
        restaurants = restaurants.filter((r) => r.status === status);
      }
      res.status(200).json({ success: true, data: restaurants });
    } catch (error) {
      next(error);
    }
  }

  async approveRestaurant(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const restaurant = db.restaurants.get(req.params.id);
      if (!restaurant) {
        res.status(404).json({ success: false, message: 'Restaurant not found' });
        return;
      }

      if (
        !restaurant.onboardingCompleted ||
        !restaurant.documents?.businessLicenseUrl ||
        !restaurant.documents.foodLicenseUrl ||
        !restaurant.documents.ownerIdentityUrl ||
        !restaurant.documents.bankProofUrl
      ) {
        res.status(400).json({ success: false, message: 'Restaurant onboarding documents are incomplete' });
        return;
      }

      if (restaurant.status !== RestaurantStatus.PENDING_APPROVAL) {
        res.status(409).json({ success: false, message: 'Only pending KYC applications can be approved' });
        return;
      }
      const owner = db.users.get(restaurant.ownerId);
      if (!owner?.isEmailVerified || !owner.isPhoneVerified) {
        res.status(400).json({ success: false, message: 'Owner email and phone must be verified' });
        return;
      }
      const before = { ...restaurant };
      restaurant.status = RestaurantStatus.ACTIVE;
      restaurant.verificationStatus = VerificationStatus.VERIFIED;
      restaurant.updatedAt = new Date().toISOString();
      db.restaurants.set(restaurant.id, restaurant);

      await auditService.log({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'RESTAURANT_APPROVED',
        entity: 'Restaurant',
        entityId: restaurant.id,
        before,
        after: restaurant,
        reason: req.body.reason || 'Verified onboarding documents and approved',
        requestId: req.requestId,
      });

      res.status(200).json({ success: true, message: 'Restaurant approved and activated', data: restaurant });
    } catch (error) {
      next(error);
    }
  }

  async approveDeliveryPartner(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const partner = db.deliveryPartners.get(req.params.id);
        if (!partner) {
          res.status(404).json({ success: false, message: 'Delivery partner not found' });
          return;
        }
        if (
          !partner.onboardingCompleted ||
          !partner.documents?.identityProofUrl ||
          !partner.documents.drivingLicenseUrl ||
          !partner.documents.vehicleRegistrationUrl ||
          !partner.documents.bankProofUrl
        ) {
          res.status(400).json({ success: false, message: 'Delivery onboarding documents are incomplete' });
          return;
        }

        const before = { ...partner };
        partner.verificationStatus = VerificationStatus.VERIFIED;
        partner.updatedAt = new Date().toISOString();
        db.deliveryPartners.set(partner.id, partner);
        await auditService.log({
          actorId: req.user!.id,
          actorRole: req.user!.role,
          action: 'DELIVERY_PARTNER_APPROVED',
          entity: 'DeliveryPartner',
          entityId: partner.id,
          before,
          after: partner,
          reason: req.body.reason || 'Verified onboarding documents and approved',
          requestId: req.requestId,
        });
        res.status(200).json({ success: true, message: 'Delivery partner approved', data: partner });
      } catch (error) {
        next(error);
      }
    }

  async rejectDeliveryPartner(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const partner = db.deliveryPartners.get(req.params.id);
        if (!partner) {
          res.status(404).json({ success: false, message: 'Delivery partner not found' });
          return;
        }
        const before = { ...partner };
        partner.verificationStatus = VerificationStatus.REJECTED;
        partner.onlineStatus = DeliveryPartnerStatus.SUSPENDED;
        partner.updatedAt = new Date().toISOString();
        db.deliveryPartners.set(partner.id, partner);
        await auditService.log({
          actorId: req.user!.id,
          actorRole: req.user!.role,
          action: 'DELIVERY_PARTNER_REJECTED',
          entity: 'DeliveryPartner',
          entityId: partner.id,
          before,
          after: partner,
          reason: req.body.reason || 'Documents could not be verified',
          requestId: req.requestId,
        });
        res.status(200).json({ success: true, message: 'Delivery partner application rejected', data: partner });
      } catch (error) {
        next(error);
    }
  }

  async rejectRestaurant(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const restaurant = db.restaurants.get(req.params.id);
      if (!restaurant) {
        res.status(404).json({ success: false, message: 'Restaurant not found' });
        return;
      }

      const before = { ...restaurant };
      restaurant.status = RestaurantStatus.REJECTED;
      restaurant.verificationStatus = VerificationStatus.REJECTED;
      restaurant.updatedAt = new Date().toISOString();
      db.restaurants.set(restaurant.id, restaurant);

      await auditService.log({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'RESTAURANT_REJECTED',
        entity: 'Restaurant',
        entityId: restaurant.id,
        before,
        after: restaurant,
        reason: req.body.reason || 'Documents could not be verified',
        requestId: req.requestId,
      });

      res.status(200).json({ success: true, message: 'Restaurant application rejected', data: restaurant });
    } catch (error) {
      next(error);
    }
  }

  async suspendRestaurant(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const restaurant = db.restaurants.get(req.params.id);
      if (!restaurant) {
        res.status(404).json({ success: false, message: 'Restaurant not found' });
        return;
      }

      const before = { ...restaurant };
      restaurant.status = RestaurantStatus.SUSPENDED;
      restaurant.isAvailable = false;
      restaurant.updatedAt = new Date().toISOString();
      db.restaurants.set(restaurant.id, restaurant);

      await auditService.log({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'RESTAURANT_SUSPENDED',
        entity: 'Restaurant',
        entityId: restaurant.id,
        before,
        after: restaurant,
        reason: req.body.reason || 'Operational compliance suspension',
        requestId: req.requestId,
      });

      res.status(200).json({ success: true, message: 'Restaurant suspended', data: restaurant });
    } catch (error) {
      next(error);
    }
  }

  async getOrders(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { status, restaurantId, customerId } = req.query;
      let orders = Array.from(db.orders.values());

      if (status) orders = orders.filter((o) => o.status === status);
      if (restaurantId) orders = orders.filter((o) => o.restaurantId === restaurantId);
      if (customerId) orders = orders.filter((o) => o.customerId === customerId);

      orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      res.status(200).json({ success: true, data: orders });
    } catch (error) {
      next(error);
    }
  }

  async cancelOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { reason } = req.body;
      const order = await orderService.cancelOrder({
        orderId: req.params.id,
        actorId: req.user!.id,
        actorRole: UserRole.ADMIN,
        reason: reason || 'Administrative operational cancellation',
      });

      await auditService.log({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'ORDER_CANCELLED_BY_ADMIN',
        entity: 'Order',
        entityId: order.id,
        reason,
        requestId: req.requestId,
      });

      res.status(200).json({ success: true, message: 'Order cancelled by admin', data: order });
    } catch (error) {
      next(error);
    }
  }

  async processRefund(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { amount, reason } = req.body;
      const refund = await refundService.processRefund({
        orderId: req.params.id,
        adminId: req.user!.id,
        amount,
        reason: reason || 'Refund issued by administrator',
      });

      await auditService.log({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'REFUND_PROCESSED',
        entity: 'Refund',
        entityId: refund.id,
        after: refund,
        reason,
        requestId: req.requestId,
      });

      res.status(200).json({ success: true, message: 'Refund processed successfully', data: refund });
    } catch (error) {
      next(error);
    }
  }

  async getDeliveryPartners(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const partners = Array.from(db.deliveryPartners.values());
      res.status(200).json({ success: true, data: partners });
    } catch (error) {
      next(error);
    }
  }

  async getCustomers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const customers = Array.from(db.users.values())
        .filter((u) => u.role === UserRole.CUSTOMER)
        .map((u) => {
          const { passwordHash, refreshToken, ...safe } = u;
          return safe;
        });
      res.status(200).json({ success: true, data: customers });
    } catch (error) {
      next(error);
    }
  }

  async suspendUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = db.users.get(req.params.id);
      if (!user) {
        res.status(404).json({ success: false, message: 'User not found' });
        return;
      }

      user.isActive = false;
      user.updatedAt = new Date().toISOString();
      db.users.set(user.id, user);

      await auditService.log({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'USER_SUSPENDED',
        entity: 'User',
        entityId: user.id,
        reason: req.body.reason || 'Administrative suspension',
        requestId: req.requestId,
      });

      res.status(200).json({ success: true, message: 'User account suspended' });
    } catch (error) {
      next(error);
    }
  }

  async activateUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = db.users.get(req.params.id);
      if (!user) {
        res.status(404).json({ success: false, message: 'User not found' });
        return;
      }

      user.isActive = true;
      user.updatedAt = new Date().toISOString();
      db.users.set(user.id, user);

      await auditService.log({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'USER_REACTIVATED',
        entity: 'User',
        entityId: user.id,
        reason: req.body.reason || 'Administrative reactivation',
        requestId: req.requestId,
      });

      res.status(200).json({ success: true, message: 'User account reactivated' });
    } catch (error) {
      next(error);
    }
  }

  async getSettlements(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const settlements = Array.from(db.settlements.values());
      res.status(200).json({ success: true, data: settlements });
    } catch (error) {
      next(error);
    }
  }

  async markSettlementPaid(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { transactionRef } = req.body;
      if (typeof transactionRef !== 'string' || transactionRef.trim().length < 6) {
        res.status(400).json({ success: false, message: 'Enter the actual bank transfer reference (at least 6 characters)' });
        return;
      }
      const settlement = await settlementService.markSettlementPaid(
        req.params.id,
        transactionRef.trim()
      );
      res.status(200).json({ success: true, message: 'External bank transfer recorded; this action does not transfer funds', data: settlement });
    } catch (error) {
      next(error);
    }
  }

  async getAuditLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = parseInt(req.query.page as string, 10) || 1;
      const limit = parseInt(req.query.limit as string, 10) || 50;
      const entity = req.query.entity as string | undefined;

      const result = await auditService.getLogs(page, limit, entity);
      res.status(200).json({ success: true, data: result.logs, meta: result });
    } catch (error) {
      next(error);
    }
  }
}

export const adminController = new AdminController();
