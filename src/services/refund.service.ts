/**
 * Refund Service - Processing & Razorpay Reversal Engine
 */
import { razorpay } from '../config/razorpay.js';
import { domainEvents, DomainEventType } from '../events/domainEvents.js';
import { db, RefundRecord } from '../repositories/dataStore.js';
import { OrderStatus, PaymentStatus, RefundStatus, UserRole } from '../types/index.js';
import { orderService } from './order.service.js';

export interface ProcessRefundInput {
  orderId: string;
  adminId: string;
  reason: string;
  amount?: number; // optional partial refund; defaults to total
}

export class RefundService {
  async processRefund(input: ProcessRefundInput): Promise<RefundRecord> {
    const order = db.orders.get(input.orderId);
    if (!order) {
      throw new Error(`Order ${input.orderId} not found`);
    }

    if (order.paymentStatus !== PaymentStatus.CAPTURED) {
      throw new Error(`Cannot refund order. Payment status is ${order.paymentStatus}`);
    }

    const refundAmount = input.amount || order.pricing.total;
    const payment = Array.from(db.payments.values()).find((p) => p.orderId === order.id);

    let razorpayRefundId: string | undefined;

    if (payment?.razorpayPaymentId) {
      const rzpRes = await razorpay.issueRefund(
        payment.razorpayPaymentId,
        Math.round(refundAmount * 100),
        { orderId: order.id, reason: input.reason }
      );
      razorpayRefundId = rzpRes.id;
    }

    const refundId = db.generateId();
    const now = new Date().toISOString();

    const refund: RefundRecord = {
      _id: refundId,
      id: refundId,
      orderId: order.id,
      paymentId: payment?.id || 'unknown',
      customerId: order.customerId,
      amount: refundAmount,
      reason: input.reason,
      status: RefundStatus.COMPLETED,
      processedByAdminId: input.adminId,
      razorpayRefundId,
      createdAt: now,
      updatedAt: now,
    };

    db.refunds.set(refundId, refund);

    if (payment) {
      payment.refundedAmount = (payment.refundedAmount || 0) + refundAmount;
      payment.status =
        payment.refundedAmount >= payment.amount
          ? PaymentStatus.REFUNDED
          : PaymentStatus.PARTIALLY_REFUNDED;
      payment.updatedAt = now;
      db.payments.set(payment.id, payment);
    }

    order.paymentStatus = PaymentStatus.REFUNDED;
    db.orders.set(order.id, order);

    // Transition order state to REFUNDED
    await orderService.transitionOrder({
      orderId: order.id,
      toStatus: OrderStatus.REFUNDED,
      actorId: input.adminId,
      actorRole: UserRole.ADMIN,
      reason: `Refund of ₹${refundAmount} processed: ${input.reason}`,
    });

    domainEvents.emit(DomainEventType.REFUND_PROCESSED, { refund, order });

    return refund;
  }
}

export const refundService = new RefundService();
