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

      // Make every currently available order discoverable when a verified
      // partner comes online, including orders that became ready earlier.
      const dispatchableStatuses = [OrderStatus.READY_FOR_PICKUP, OrderStatus.DELIVERY_PARTNER_ASSIGNED];
      const undispatchedOrders = Array.from(db.orders.values()).filter((order) =>
        dispatchableStatuses.includes(order.status) && !order.deliveryPartnerId
      );
      await Promise.all(undispatchedOrders.map((order) => deliveryDispatchService.dispatchOrder(order.id)));

      const now = new Date().toISOString();
      const offers = Array.from(db.deliveryAssignments.values())
        .filter((a) => a.deliveryPartnerId === partner.id && a.status === AssignmentStatus.OFFERED && a.expiresAt > now)
        .map((a) => {
          const order = db.orders.get(a.orderId);
          return {
            ...a,
            order: order ? this.partnerOrder(order) : null,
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
        data: this.partnerOrder(order),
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
          order: this.partnerOrder(order),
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

      if (!order || !partner || order.deliveryPartnerId !== partner.id) {
        res.status(404).json({ success: false, message: 'Assigned delivery order not found' });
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
        data: { ...navigation, order: this.partnerOrder(order) },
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

      const { latitude, longitude, heading, speed } = req.body;
      // Never let a partner publish telemetry into an arbitrary order room.
      const orderId = partner.currentOrderId || undefined;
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
        updatedAt: now,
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

      // The delivery app can confirm pickup directly after accepting an offer.
      // Record the intermediate arrival state so the central state machine is
      // preserved even when the client skips the separate arrival tap.
      if (order.status === OrderStatus.PARTNER_ACCEPTED) {
        await orderService.transitionOrder({
          orderId: order.id,
          toStatus: OrderStatus.PARTNER_REACHED_RESTAURANT,
          actorId: req.user!.id,
          actorRole: req.user!.role,
          reason: 'Delivery partner reached the restaurant before pickup confirmation',
        });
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
        data: this.partnerOrder(order),
      });
    } catch (error) {
      next(error);
    }
  }

  async cancelDelivery(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const partner = this.getPartner(req);
      if (!partner) {
        res.status(404).json({ success: false, message: 'Delivery partner not found' });
        return;
      }

      const order = db.orders.get(req.params.id);
      if (!order || order.deliveryPartnerId !== partner.id || partner.currentOrderId !== order.id) {
        res.status(403).json({ success: false, message: 'This order is not assigned to you' });
        return;
      }
      if (order.status !== OrderStatus.OUT_FOR_DELIVERY) {
        res.status(400).json({ success: false, message: 'Customer-unavailable cancellation is only available while out for delivery' });
        return;
      }

      const cancelled = await orderService.cancelOrder({
        orderId: order.id,
        actorId: req.user!.id,
        actorRole: UserRole.DELIVERY_PARTNER,
        reason: req.body.reason,
      });

      partner.currentOrderId = undefined;
      partner.onlineStatus = DeliveryPartnerStatus.ONLINE;
      partner.cancellationRate = (partner.cancellationRate || 0) + 1;
      partner.updatedAt = new Date().toISOString();
      db.deliveryPartners.set(partner.id, partner);

      res.status(200).json({
        success: true,
        message: 'Delivery cancelled because the customer was unavailable',
        data: this.partnerOrder(cancelled),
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

      const completed = Array.from(db.orders.values()).filter((order) => order.deliveryPartnerId === partner.id && ['DELIVERED', 'COMPLETED'].includes(order.status));
      const today = new Date();
      const todayKey = today.toISOString().slice(0, 10);
      const weekStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - ((today.getUTCDay() + 6) % 7)));
      const dailyRun = Array.from({ length: 7 }, (_, index) => {
        const date = new Date(weekStart);
        date.setUTCDate(weekStart.getUTCDate() + index);
        const key = date.toISOString().slice(0, 10);
        const amount = completed.filter((order) => order.updatedAt.slice(0, 10) === key).reduce((sum, order) => sum + Math.round(35 + order.distanceKm * 12), 0);
        return { day: date.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' }), amount, date: key };
      });
      const maxDaily = Math.max(1, ...dailyRun.map((day) => day.amount));
      const todayEarnings = dailyRun.find((day) => day.date === todayKey)?.amount || 0;
      const todayTripsCompleted = completed.filter((order) => order.updatedAt.slice(0, 10) === todayKey).length;
      const weeklyEarnings = dailyRun.reduce((sum, day) => sum + day.amount, 0);

      res.status(200).json({
        success: true,
        data: {
          totalEarnings: partner.totalEarnings,
          currentBalance: partner.currentBalance,
          completedDeliveries: partner.completedDeliveries,
          todayEarnings,
          todayTripsCompleted,
          weeklyEarnings,
          dailyRun: dailyRun.map((day) => ({ ...day, heightPx: Math.round((day.amount / maxDaily) * 100), isPeak: day.amount === maxDaily && day.amount > 0 })),
          settlements: Array.from(db.settlements.values()).filter((settlement) => settlement.entityType === 'DELIVERY_PARTNER' && settlement.entityId === partner.id),
          acceptanceRate: partner.acceptanceRate,
          cancellationRate: partner.cancellationRate,
          rating: partner.rating,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getHistory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const partner = this.getPartner(req);
      if (!partner) {
        res.status(404).json({ success: false, message: 'Partner not found' });
        return;
      }
      const orders = Array.from(db.orders.values())
        .filter((order) => order.deliveryPartnerId === partner.id && ['DELIVERED', 'COMPLETED', 'CANCELLED', 'REFUNDED'].includes(order.status))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((order) => this.partnerOrder(order));
      res.status(200).json({ success: true, data: orders });
    } catch (error) {
      next(error);
    }
  }

  private partnerOrder(order: any) {
    const { deliveryOtp, deliveryAttempts, customerPhone, ...safeOrder } = order;
    const restaurant = db.restaurants.get(order.restaurantId);
    const partner = order.deliveryPartnerId ? db.deliveryPartners.get(order.deliveryPartnerId) : undefined;
    return {
      ...safeOrder,
      customerPhone: customerPhone ? `${customerPhone.slice(0, 3)}••••${customerPhone.slice(-2)}` : '',
      restaurantAddress: restaurant ? `${restaurant.address.street}, ${restaurant.address.city}` : '',
      deliveryPartner: partner ? { id: partner.id, name: partner.name, vehicle: partner.vehicle, rating: partner.rating } : null,
    };
  }
}

export const deliveryController = new DeliveryController();
