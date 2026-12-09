/**
 * Centralized Domain Event System for BiteGo Ecosystem
 */
import { EventEmitter } from 'events';
import { socketEmitter } from '../config/socket.js';
import { OrderStatus, UserRole } from '../types/index.js';

export const DomainEventType = {
  ORDER_CREATED: 'ORDER_CREATED',
  PAYMENT_CONFIRMED: 'PAYMENT_CONFIRMED',
  PAYMENT_FAILED: 'PAYMENT_FAILED',
  RESTAURANT_ACCEPTED: 'RESTAURANT_ACCEPTED',
  RESTAURANT_REJECTED: 'RESTAURANT_REJECTED',
  ORDER_PREPARING: 'ORDER_PREPARING',
  ORDER_READY: 'ORDER_READY',
  DELIVERY_OFFERED: 'DELIVERY_OFFERED',
  DELIVERY_ACCEPTED: 'DELIVERY_ACCEPTED',
  PARTNER_ARRIVED_RESTAURANT: 'PARTNER_ARRIVED_RESTAURANT',
  ORDER_PICKED_UP: 'ORDER_PICKED_UP',
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  ORDER_DELIVERED: 'ORDER_DELIVERED',
  ORDER_COMPLETED: 'ORDER_COMPLETED',
  ORDER_CANCELLED: 'ORDER_CANCELLED',
  REFUND_PROCESSED: 'REFUND_PROCESSED',
  DELIVERY_LOCATION_UPDATED: 'DELIVERY_LOCATION_UPDATED',
  SETTLEMENT_GENERATED: 'SETTLEMENT_GENERATED',
} as const;

export class DomainEventEmitter extends EventEmitter {
  constructor() {
    super();
    this.setupListeners();
  }

  private setupListeners() {
    // 1. Order Created
    this.on(DomainEventType.ORDER_CREATED, (order) => {
      console.log(`[DomainEvent] Order Created: ${order.orderNumber}`);
      const { deliveryOtp, deliveryAttempts, ...safeOrder } = order;
      socketEmitter.toRestaurant(order.restaurantId, 'restaurant:orderReceived', safeOrder);
      socketEmitter.toUser(order.customerId, 'customer:orderUpdated', {
        orderId: order.id,
        status: order.status,
      });
      socketEmitter.toAdmin('admin:orderCreated', safeOrder);
    });

    // 2. Order Status Changed
    this.on('ORDER_STATUS_CHANGED', ({ order, previousStatus, actorRole, actorId }) => {
      console.log(`[DomainEvent] Order ${order.orderNumber} transitioned: ${previousStatus} -> ${order.status}`);
      const { deliveryOtp, deliveryAttempts, ...safeOrder } = order;
      socketEmitter.toOrder(order.id, 'order:statusChanged', {
        orderId: order.id,
        status: order.status,
        updatedAt: order.updatedAt,
      });
      socketEmitter.toUser(order.customerId, 'customer:orderUpdated', {
        orderId: order.id,
        status: order.status,
        order: safeOrder,
      });
      socketEmitter.toRestaurant(order.restaurantId, 'restaurant:orderUpdated', {
        orderId: order.id,
        status: order.status,
        order: safeOrder,
      });
      if (order.deliveryPartnerId) {
        socketEmitter.toDeliveryPartner(order.deliveryPartnerId, 'delivery:updated', {
          orderId: order.id,
          status: order.status,
          order: safeOrder,
        });
      }
      socketEmitter.toAdmin('admin:orderUpdated', safeOrder);
    });

    // 3. Delivery Offered
    this.on(DomainEventType.DELIVERY_OFFERED, ({ deliveryPartnerId, offer }) => {
      socketEmitter.toDeliveryPartner(deliveryPartnerId, 'delivery:offer', offer);
    });

    // 4. Delivery Location
    this.on(DomainEventType.DELIVERY_LOCATION_UPDATED, ({ deliveryPartnerId, orderId, location, heading, speed, updatedAt }) => {
      if (orderId) {
        socketEmitter.toOrder(orderId, 'delivery:location', {
          deliveryPartnerId,
          orderId,
          location,
          heading,
          speed,
          updatedAt: updatedAt || new Date().toISOString(),
        });
      }
      socketEmitter.toAdmin('admin:deliveryLocation', {
        deliveryPartnerId,
        location,
      });
    });
  }
}

export const domainEvents = new DomainEventEmitter();
