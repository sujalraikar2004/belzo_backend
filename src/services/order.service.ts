/**
 * Centralized Order Service & State Transition Engine
 * Serves as the Single Source of Truth for the BiteGo Order Lifecycle.
 */
import { v4 as uuidv4 } from 'uuid';
import { canTransitionOrder } from '../constants/orderStateMachine.js';
import { domainEvents, DomainEventType } from '../events/domainEvents.js';
import { db, OrderRecord } from '../repositories/dataStore.js';
import {
  OrderItemSnapshot,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PricingBreakdown,
  UserRole,
} from '../types/index.js';
import { pricingService } from './pricing.service.js';
import { routingService } from './routing.service.js';
import { withKeyLock } from '../utils/keyedLock.js';
import { deliveryRegionService } from './deliveryRegion.service.js';

export interface CreateOrderInput {
  customerId: string;
  restaurantId: string;
  items: {
    menuItemId: string;
    quantity: number;
    modifiers?: { name: string; option: string }[];
  }[];
  deliveryAddress: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    landmark?: string;
    location: {
      type: 'Point';
      coordinates: [number, number]; // [lng, lat]
    };
  };
  couponCode?: string;
  paymentMethod: PaymentMethod;
  notes?: string;
  idempotencyKey?: string;
}

export class OrderService {
  /**
   * Generates secure 6-digit delivery verification OTP
   */
  private generateDeliveryOtp(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  /**
   * Generates human-friendly order numbers like BZ-26-89412
   */
  private generateOrderNumber(): string {
    const randomHex = Math.floor(10000 + Math.random() * 90000);
    return `BZ-${new Date().getFullYear() % 100}-${randomHex}`;
  }

  /**
   * Create an Order atomically with price verification and idempotency check
   */
  async createOrder(input: CreateOrderInput): Promise<OrderRecord> {
    return withKeyLock(`order-create:${input.customerId}`, () => this.createOrderLocked(input));
  }

  private async createOrderLocked(input: CreateOrderInput): Promise<OrderRecord> {
    // 1. Idempotency Check
    if (input.idempotencyKey) {
      const existing = Array.from(db.orders.values()).find(
        (o) => o.idempotencyKey === input.idempotencyKey && o.customerId === input.customerId
      );
      if (existing) {
        return existing;
      }
    }

    const customer = db.users.get(input.customerId);
    if (!customer) {
      throw new Error('Customer profile not found');
    }

    const restaurant = db.restaurants.get(input.restaurantId);
    if (!restaurant) {
      throw new Error('Restaurant not found');
    }

    if (!deliveryRegionService.isDeliverable(input.deliveryAddress.location.coordinates)) {
      throw Object.assign(new Error('This delivery address is outside the current delivery region'), { status: 400, code: 'OUTSIDE_DELIVERY_REGION' });
    }

    // 2. Routing and distance calculation
    const route = await routingService.calculateRoute(
      restaurant.location.coordinates,
      input.deliveryAddress.location.coordinates
    );

    // 3. Strict Server-Side Pricing Verification
    const { pricing, snapshots, couponId } = await pricingService.calculateOrderPricing({
      customerId: input.customerId,
      restaurantId: input.restaurantId,
      items: input.items,
      couponCode: input.couponCode,
      distanceKm: route.distanceKm,
    });

    const now = new Date().toISOString();
    const id = db.generateId();
    const orderNumber = this.generateOrderNumber();
    const deliveryOtp = this.generateDeliveryOtp();

    const order: OrderRecord = {
      _id: id,
      id,
      orderNumber,
      customerId: customer.id,
      customerName: customer.name,
      customerPhone: customer.phone,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      restaurantPhone: restaurant.phone,
      items: snapshots,
      pricing,
      deliveryAddress: input.deliveryAddress,
      pickupLocation: restaurant.location,
      status:
        input.paymentMethod === PaymentMethod.CASH_ON_DELIVERY
          ? OrderStatus.PAYMENT_CONFIRMED
          : OrderStatus.PAYMENT_PENDING,
      paymentStatus:
        input.paymentMethod === PaymentMethod.CASH_ON_DELIVERY
          ? PaymentStatus.PENDING
          : PaymentStatus.PENDING,
      paymentMethod: input.paymentMethod,
      couponId,
      deliveryOtp,
      deliveryAttempts: 0,
      idempotencyKey: input.idempotencyKey,
      notes: input.notes,
      timeline: [
        {
          status: OrderStatus.CREATED,
          timestamp: now,
          actorRole: UserRole.CUSTOMER,
          actorId: customer.id,
          reason: 'Order placed by customer',
        },
      ],
      distanceKm: route.distanceKm,
      durationMinutes: route.durationMinutes,
      estimatedDeliveryTime: new Date(Date.now() + (route.durationMinutes + 20) * 60000).toISOString(),
      createdAt: now,
      updatedAt: now,
    };

    if (input.paymentMethod === PaymentMethod.CASH_ON_DELIVERY) {
      order.timeline.push({
        status: OrderStatus.PAYMENT_CONFIRMED,
        timestamp: now,
        actorRole: UserRole.ADMIN,
        actorId: 'system',
        reason: 'Cash On Delivery confirmed',
      });
    }

    // Atomic increment of coupon usage
    if (couponId) {
      const coupon = db.coupons.get(couponId);
      if (coupon) {
        coupon.usedCount += 1;
        db.coupons.set(coupon.id, coupon);
      }
    }

    db.orders.set(id, order);

    // Publish event
    domainEvents.emit(DomainEventType.ORDER_CREATED, order);

    return order;
  }

  /**
   * Execute state transition on an order following the strict state machine
   */
  async transitionOrder(params: {
    orderId: string;
    toStatus: OrderStatus;
    actorId: string;
    actorRole: UserRole;
    reason?: string;
  }): Promise<OrderRecord> {
    const order = db.orders.get(params.orderId);
    if (!order) {
      throw new Error(`Order ${params.orderId} not found`);
    }

    const previousStatus = order.status;

    // Validate using central state machine rules
    const check = canTransitionOrder(previousStatus, params.toStatus, params.actorRole);
    if (!check.allowed) {
      throw new Error(check.reason || 'Invalid order transition');
    }

    const now = new Date().toISOString();
    order.status = params.toStatus;
    order.updatedAt = now;
    order.timeline.push({
      status: params.toStatus,
      timestamp: now,
      actorRole: params.actorRole,
      actorId: params.actorId,
      reason: params.reason,
    });

    db.orders.set(order.id, order);

    // Emit domain event for real-time sockets and notifications
    domainEvents.emit('ORDER_STATUS_CHANGED', {
      order,
      previousStatus,
      actorRole: params.actorRole,
      actorId: params.actorId,
    });

    // If order reached READY_FOR_PICKUP, trigger dispatch service
    if (params.toStatus === OrderStatus.READY_FOR_PICKUP) {
      domainEvents.emit(DomainEventType.ORDER_READY, order);
    }

    return order;
  }

  /**
   * Cancel an order according to business rules
   */
  async cancelOrder(params: {
    orderId: string;
    actorId: string;
    actorRole: UserRole;
    reason: string;
  }): Promise<OrderRecord> {
    const order = db.orders.get(params.orderId);
    if (!order) {
      throw new Error(`Order ${params.orderId} not found`);
    }

    // Role-specific cancellation validation
    let targetStatus = OrderStatus.CUSTOMER_CANCELLED;
    if (params.actorRole === UserRole.RESTAURANT_OWNER || params.actorRole === UserRole.RESTAURANT_STAFF) {
      targetStatus = OrderStatus.RESTAURANT_CANCELLED;
    } else if (params.actorRole === UserRole.DELIVERY_PARTNER) {
      targetStatus = OrderStatus.DELIVERY_CANCELLED;
    } else if (params.actorRole === UserRole.ADMIN) {
      targetStatus = OrderStatus.ORDER_FAILED;
    }

    // Customer can only cancel prior to food preparation
    if (params.actorRole === UserRole.CUSTOMER) {
      const nonCancellableStates: OrderStatus[] = [
        OrderStatus.PREPARING,
        OrderStatus.READY_FOR_PICKUP,
        OrderStatus.ORDER_PICKED_UP,
        OrderStatus.OUT_FOR_DELIVERY,
        OrderStatus.DELIVERED,
        OrderStatus.COMPLETED,
      ];
      if (nonCancellableStates.includes(order.status)) {
        throw new Error('Order cannot be cancelled once restaurant has begun preparing food');
      }
    }

    return this.transitionOrder({
      orderId: params.orderId,
      toStatus: targetStatus,
      actorId: params.actorId,
      actorRole: params.actorRole,
      reason: params.reason,
    });
  }

  /**
   * Get customer orders with pagination
   */
  async getCustomerOrders(customerId: string, page = 1, limit = 20) {
    const orders = Array.from(db.orders.values())
      .filter((o) => o.customerId === customerId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total = orders.length;
    const start = (page - 1) * limit;
    const paged = orders.slice(start, start + limit);

    return {
      orders: paged,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Get restaurant orders with status filter
   */
  async getRestaurantOrders(restaurantId: string, status?: OrderStatus, page = 1, limit = 20) {
    let orders = Array.from(db.orders.values()).filter((o) => o.restaurantId === restaurantId);
    if (status) {
      orders = orders.filter((o) => o.status === status);
    }
    orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total = orders.length;
    const start = (page - 1) * limit;
    const paged = orders.slice(start, start + limit);

    return {
      orders: paged,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}

export const orderService = new OrderService();
