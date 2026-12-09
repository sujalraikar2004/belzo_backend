/**
 * Payment Service - Razorpay Gateway & Webhook Manager
 */
import { razorpay } from '../config/razorpay.js';
import { domainEvents, DomainEventType } from '../events/domainEvents.js';
import { db, PaymentRecord } from '../repositories/dataStore.js';
import { OrderStatus, PaymentMethod, PaymentStatus, UserRole } from '../types/index.js';
import { orderService } from './order.service.js';
import { createHash } from 'crypto';
import { refundService } from './refund.service.js';
import { withKeyLock } from '../utils/keyedLock.js';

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
    return withKeyLock(`gateway-create:${orderId}`, () => this.createRazorpayOrderLocked(orderId, customerId));
  }
  private async createRazorpayOrderLocked(orderId: string, customerId: string) {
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
    if (order.paymentMethod !== PaymentMethod.RAZORPAY || order.status !== OrderStatus.PAYMENT_PENDING) {
      throw Object.assign(new Error('This order is not awaiting an online payment'), { status: 409 });
    }
    if (order.razorpayOrderId) return { razorpayOrderId: order.razorpayOrderId, amount: order.pricing.total, amountPaise, currency: 'INR', keyId: razorpay.getKeyId(), orderNumber: order.orderNumber };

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
      order.razorpayOrderId || '',
      input.razorpayPaymentId,
      input.razorpaySignature
    );

    if (!isValid || input.razorpayOrderId !== order.razorpayOrderId) {
      throw Object.assign(new Error('Payment signature verification failed'), { status: 400 });
    }
    const gatewayPayment = await razorpay.fetchPayment(input.razorpayPaymentId);
    if (gatewayPayment.order_id !== order.razorpayOrderId || gatewayPayment.amount !== Math.round(order.pricing.total * 100) || gatewayPayment.currency !== 'INR' || gatewayPayment.status !== 'captured') {
      throw Object.assign(new Error('Payment has not been captured for this order. Please check again shortly.'), { status: 409 });
    }
    if (order.paymentStatus === PaymentStatus.CAPTURED) return { success: true, orderId: order.id, paymentStatus: order.paymentStatus, orderStatus: order.status };
    if (order.status !== OrderStatus.PAYMENT_PENDING) throw Object.assign(new Error('Order no longer accepts payment; contact support for reconciliation'), { status: 409 });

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
      throw Object.assign(new Error('Invalid Razorpay webhook signature'), { status: 400 });
    }

    const eventId = `razorpay:${createHash('sha256').update(rawBody).digest('hex')}`;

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
          if (paymentEntity.amount !== Math.round(order.pricing.total * 100) || paymentEntity.currency !== 'INR' || paymentEntity.status !== 'captured') throw new Error('Webhook payment amount or status does not match');
          if (order.status !== OrderStatus.PAYMENT_PENDING) throw new Error('Payment requires manual reconciliation for a closed order');
          const payment = Array.from(db.payments.values()).find(p => p.orderId === order.id);
          if (payment) { payment.status = PaymentStatus.CAPTURED; payment.razorpayPaymentId = paymentEntity.id; payment.updatedAt = new Date().toISOString(); db.payments.set(payment.id, payment); }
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
        if (order && order.paymentStatus !== PaymentStatus.CAPTURED && order.status === OrderStatus.PAYMENT_PENDING) {
          order.paymentStatus = PaymentStatus.FAILED;
          db.orders.set(order.id, order);

          // A failed attempt does not close the Razorpay order: Checkout permits
          // retrying, and a later captured attempt must still be accepted.
          const payment = [...db.payments.values()].find(p => p.orderId === order.id);
          if (payment) { payment.status = PaymentStatus.FAILED; payment.updatedAt = new Date().toISOString(); db.payments.set(payment.id, payment); }
        }
      }
    }

    if (event === 'refund.processed' || event === 'refund.failed') {
      await refundService.reconcile(payload.payload?.refund?.entity || {});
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
