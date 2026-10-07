/**
 * Payment Service - Razorpay Gateway & Webhook Manager
 */
import { razorpay } from '../config/razorpay.js';
import { domainEvents, DomainEventType } from '../events/domainEvents.js';
import { db, PaymentRecord } from '../repositories/dataStore.js';
import { OrderStatus, PaymentMethod, PaymentStatus, UserRole } from '../types/index.js';
import { orderService } from './order.service.js';

export interface VerifyPaymentInput {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

export class PaymentService {
  /**
   * Initialize a Razorpay payment order for a BiteGo Order
   */
  async createRazorpayOrder(orderId: string, customerId: string) {
    const order = db.orders.get(orderId);
    if (!order) {
      throw new Error(`Order ${orderId} not found`);
    }

    if (order.customerId !== customerId) {
      throw new Error('Unauthorized access to this order');
    }

    if (order.paymentStatus === PaymentStatus.CAPTURED) {
      throw new Error('Order has already been paid');
    }

    // Razorpay amount in paise (₹1 = 100 paise)
    const amountPaise = Math.round(order.pricing.total * 100);

    const rzpOrder = await razorpay.createOrder({
      amount: amountPaise,
      currency: 'INR',
      receipt: order.orderNumber,
      notes: {
        orderId: order.id,
        customerId: order.customerId,
      },
    });

    order.razorpayOrderId = rzpOrder.id;
    order.updatedAt = new Date().toISOString();
    db.orders.set(order.id, order);

    // Create or update payment record
    const existingPayment = Array.from(db.payments.values()).find((p) => p.orderId === order.id);
    if (existingPayment) {
      existingPayment.razorpayOrderId = rzpOrder.id;
      existingPayment.amount = order.pricing.total;
      db.payments.set(existingPayment.id, existingPayment);
    } else {
      const paymentId = db.generateId();
      const payment: PaymentRecord = {
        _id: paymentId,
        id: paymentId,
        orderId: order.id,
        customerId: order.customerId,
        amount: order.pricing.total,
        currency: 'INR',
        status: PaymentStatus.PENDING,
        method: PaymentMethod.RAZORPAY,
        razorpayOrderId: rzpOrder.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.payments.set(paymentId, payment);
    }

    return {
      razorpayOrderId: rzpOrder.id,
      amount: order.pricing.total,
      amountPaise,
      currency: 'INR',
      keyId: razorpay.getKeyId(),
      orderNumber: order.orderNumber,
    };
  }

  /**
   * Verify Razorpay payment signature from client submission
   */
  async verifyPayment(input: VerifyPaymentInput) {
    const order = db.orders.get(input.orderId);
    if (!order) {
      throw new Error(`Order ${input.orderId} not found`);
    }

    const isValid = razorpay.verifyPaymentSignature(
      input.razorpayOrderId,
      input.razorpayPaymentId,
      input.razorpaySignature
    );

    if (!isValid) {
      throw new Error('Payment signature verification failed. Possible tampering detected.');
    }

    // Update payment record
    const payment = Array.from(db.payments.values()).find((p) => p.orderId === order.id);
    if (payment) {
      payment.status = PaymentStatus.CAPTURED;
      payment.razorpayPaymentId = input.razorpayPaymentId;
      payment.razorpaySignature = input.razorpaySignature;
      payment.updatedAt = new Date().toISOString();
      db.payments.set(payment.id, payment);
    }

    order.paymentStatus = PaymentStatus.CAPTURED;
    order.paymentId = input.razorpayPaymentId;
    order.updatedAt = new Date().toISOString();
    db.orders.set(order.id, order);

    // Transition order state machine to PAYMENT_CONFIRMED
    await orderService.transitionOrder({
      orderId: order.id,
      toStatus: OrderStatus.PAYMENT_CONFIRMED,
      actorId: order.customerId,
      actorRole: UserRole.CUSTOMER,
      reason: 'Online payment captured successfully via Razorpay',
    });

    domainEvents.emit(DomainEventType.PAYMENT_CONFIRMED, { order, payment });

    return {
      success: true,
      orderId: order.id,
      paymentStatus: PaymentStatus.CAPTURED,
      orderStatus: order.status,
    };
  }

  /**
   * Idempotent Webhook Handler
   */
  async handleWebhook(rawBody: string, signature: string, payload: any) {
    // 1. Verify webhook HMAC signature
    const isValid = razorpay.verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      throw new Error('Invalid Razorpay webhook signature');
    }

    const eventId = payload.event_id || payload.id || `wh_${Date.now()}`;

    // 2. Prevent duplicate processing
    if (db.idempotencyRecords.has(eventId)) {
      console.log(`[Webhook] Duplicate webhook event ${eventId} ignored`);
      return { received: true, duplicate: true };
    }

    const event = payload.event;
    console.log(`[Webhook] Processing verified event: ${event}`);

    if (event === 'payment.captured' || event === 'order.paid') {
      const paymentEntity = payload.payload?.payment?.entity;
      const rzpOrderId = paymentEntity?.order_id;
      if (rzpOrderId) {
        const order = Array.from(db.orders.values()).find((o) => o.razorpayOrderId === rzpOrderId);
        if (order && order.paymentStatus !== PaymentStatus.CAPTURED) {
          order.paymentStatus = PaymentStatus.CAPTURED;
          order.paymentId = paymentEntity.id;
          db.orders.set(order.id, order);

          await orderService.transitionOrder({
            orderId: order.id,
            toStatus: OrderStatus.PAYMENT_CONFIRMED,
            actorId: 'razorpay_webhook',
            actorRole: UserRole.ADMIN,
            reason: `Payment captured via webhook (${paymentEntity.id})`,
          });
        }
      }
    } else if (event === 'payment.failed') {
      const paymentEntity = payload.payload?.payment?.entity;
      const rzpOrderId = paymentEntity?.order_id;
      if (rzpOrderId) {
        const order = Array.from(db.orders.values()).find((o) => o.razorpayOrderId === rzpOrderId);
        if (order) {
          order.paymentStatus = PaymentStatus.FAILED;
          db.orders.set(order.id, order);

          await orderService.transitionOrder({
            orderId: order.id,
            toStatus: OrderStatus.PAYMENT_FAILED,
            actorId: 'razorpay_webhook',
            actorRole: UserRole.ADMIN,
            reason: paymentEntity.error_description || 'Payment failed',
          });
        }
      }
    }

    // Save processed webhook record
    db.idempotencyRecords.set(eventId, {
      _id: eventId,
      key: eventId,
      statusCode: 200,
      responseBody: { event, processed: true },
      createdAt: new Date().toISOString(),
    });

    return { received: true };
  }
}

export const paymentService = new PaymentService();
