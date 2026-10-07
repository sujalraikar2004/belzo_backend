/**
 * Delivery Partner Controller
 */
import { Request, Response, NextFunction } from 'express';
import { domainEvents, DomainEventType } from '../events/domainEvents.js';
import { db, DeliveryLocationRecord } from '../repositories/dataStore.js';
import { deliveryDispatchService } from '../services/deliveryDispatch.service.js';
import { navigationService } from '../services/navigation.service.js';
import { orderService } from '../services/order.service.js';
import { AssignmentStatus, DeliveryPartnerStatus, OrderStatus, UserRole } from '../types/index.js';

export class DeliveryController {
  private getPartner(req: Request) {
    const partnerId = req.user?.deliveryPartnerId;
    if (partnerId) {
      return db.deliveryPartners.get(partnerId);
    }
    return Array.from(db.deliveryPartners.values()).find((p) => p.userId === req.user?.id);
  }

  async updateOnlineStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const partner = this.getPartner(req);
      if (!partner) {
        res.status(404).json({ success: false, message: 'Delivery partner profile not found' });
        return;
      }

      const { status } = req.body;
      if (!Object.values(DeliveryPartnerStatus).includes(status)) {
        res.status(400).json({ success: false, message: 'Invalid status' });
        return;
      }

      partner.onlineStatus = status;
      partner.updatedAt = new Date().toISOString();
      db.deliveryPartners.set(partner.id, partner);

      res.status(200).json({
        success: true,
        message: `Status updated to ${status}`,
        data: partner,
      });
    } catch (error) {
      next(error);
    }
  }

  async getOffers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const partner = this.getPartner(req);
      if (!partner) {
        res.status(404).json({ success: false, message: 'Delivery partner not found' });
        return;
      }

      const now = new Date().toISOString();
      const offers = Array.from(db.deliveryAssignments.values())
        .filter((a) => a.deliveryPartnerId === partner.id && a.status === AssignmentStatus.OFFERED && a.expiresAt > now)
        .map((a) => {
          const order = db.orders.get(a.orderId);
          return {
            ...a,
            order,
          };
        });

      res.status(200).json({ success: true, data: offers });
    } catch (error) {
      next(error);
    }
  }

  async acceptOffer(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const partner = this.getPartner(req);
      if (!partner) {
        res.status(404).json({ success: false, message: 'Delivery partner not found' });
        return;
      }

      const order = await deliveryDispatchService.acceptOffer(req.params.id, partner.id);
      res.status(200).json({
        success: true,
        message: 'Delivery offer accepted. Navigate to the restaurant for pickup.',
        data: order,
      });
    } catch (error) {
      next(error);
    }
  }

  async declineOffer(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const partner = this.getPartner(req);
      if (!partner) {
        res.status(404).json({ success: false, message: 'Delivery partner not found' });
        return;
      }

      await deliveryDispatchService.declineOffer(req.params.id, partner.id);
      res.status(200).json({ success: true, message: 'Delivery offer declined' });
    } catch (error) {
      next(error);
    }
  }

  async getActiveDelivery(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const partner = this.getPartner(req);
      if (!partner || !partner.currentOrderId) {
        res.status(200).json({ success: true, data: null, message: 'No active delivery' });
        return;
      }

      const order = db.orders.get(partner.currentOrderId);
      if (!order) {
        res.status(200).json({ success: true, data: null, message: 'No active delivery' });
        return;
      }

      const navigation = await navigationService.buildDeliveryNavigationGuidance(
        partner.currentLocation.coordinates,
        order,
        order.status
      );

      res.status(200).json({
        success: true,
        data: {
          order,
          navigation,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getNavigationGuidance(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const partner = this.getPartner(req);
      const order = db.orders.get(req.params.id);

      if (!order) {
        res.status(404).json({ success: false, message: 'Order not found' });
        return;
      }

      const driverCoords = partner?.currentLocation.coordinates || order.pickupLocation.coordinates;
      const navigation = await navigationService.buildDeliveryNavigationGuidance(
        driverCoords,
        order,
        order.status
      );

      res.status(200).json({
        success: true,
        data: navigation,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateLocation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const partner = this.getPartner(req);
      if (!partner) {
        res.status(404).json({ success: false, message: 'Partner not found' });
        return;
      }

      const { latitude, longitude, heading, speed, orderId } = req.body;
      const now = new Date().toISOString();

      partner.currentLocation = {
        type: 'Point',
        coordinates: [longitude, latitude],
        heading,
        speed,
        updatedAt: now,
      };
      db.deliveryPartners.set(partner.id, partner);

      // Record location telemetry
      const locId = db.generateId();
      const locRecord: DeliveryLocationRecord = {
        _id: locId,
        id: locId,
        deliveryPartnerId: partner.id,
        orderId: orderId || partner.currentOrderId,
        location: {
          type: 'Point',
          coordinates: [longitude, latitude],
        },
        heading,
        speed,
        timestamp: now,
      };
      db.deliveryLocations.set(locId, locRecord);

      // Publish live GPS event
      domainEvents.emit(DomainEventType.DELIVERY_LOCATION_UPDATED, {
        deliveryPartnerId: partner.id,
        orderId: orderId || partner.currentOrderId,
        location: [longitude, latitude],
        heading,
        speed,
      });

      res.status(200).json({ success: true, message: 'Location updated' });
    } catch (error) {
      next(error);
    }
  }

  async reachedRestaurant(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const partner = this.getPartner(req);
      const order = db.orders.get(req.params.id);

      if (!order || order.deliveryPartnerId !== partner?.id) {
        res.status(403).json({ success: false, message: 'Unauthorized' });
        return;
      }

      const updated = await orderService.transitionOrder({
        orderId: order.id,
        toStatus: OrderStatus.PARTNER_REACHED_RESTAURANT,
        actorId: req.user!.id,
        actorRole: req.user!.role,
        reason: 'Delivery partner has reached the restaurant',
      });

      res.status(200).json({ success: true, message: 'Reached restaurant confirmed', data: updated });
    } catch (error) {
      next(error);
    }
  }

  async pickedUpOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const partner = this.getPartner(req);
      const order = db.orders.get(req.params.id);

      if (!order || order.deliveryPartnerId !== partner?.id) {
        res.status(403).json({ success: false, message: 'Unauthorized' });
        return;
      }

      await orderService.transitionOrder({
        orderId: order.id,
        toStatus: OrderStatus.ORDER_PICKED_UP,
        actorId: req.user!.id,
        actorRole: req.user!.role,
        reason: 'Order picked up from kitchen',
      });

      const outForDelivery = await orderService.transitionOrder({
        orderId: order.id,
        toStatus: OrderStatus.OUT_FOR_DELIVERY,
        actorId: req.user!.id,
        actorRole: req.user!.role,
        reason: 'Out for delivery to customer address',
      });

      res.status(200).json({ success: true, message: 'Picked up! Now out for delivery.', data: outForDelivery });
    } catch (error) {
      next(error);
    }
  }

  async completeDelivery(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const partner = this.getPartner(req);
      if (!partner) {
        res.status(404).json({ success: false, message: 'Delivery partner not found' });
        return;
      }

      const { otp } = req.body;
      const order = await deliveryDispatchService.completeDeliveryWithOtp(
        req.params.id,
        partner.id,
        otp
      );

      res.status(200).json({
        success: true,
        message: 'Delivery completed successfully! Payout credited to your balance.',
        data: order,
      });
    } catch (error) {
      next(error);
    }
  }

  async getEarnings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const partner = this.getPartner(req);
      if (!partner) {
        res.status(404).json({ success: false, message: 'Partner not found' });
        return;
      }

      res.status(200).json({
        success: true,
        data: {
          totalEarnings: partner.totalEarnings,
          currentBalance: partner.currentBalance,
          completedDeliveries: partner.completedDeliveries,
          acceptanceRate: partner.acceptanceRate,
          cancellationRate: partner.cancellationRate,
          rating: partner.rating,
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

export const deliveryController = new DeliveryController();
