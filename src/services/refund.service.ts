import { razorpay } from '../config/razorpay.js';
import { db, RefundRecord } from '../repositories/dataStore.js';
import { flushRepository } from '../repositories/persistence.js';
import { OrderStatus, PaymentStatus, RefundStatus, UserRole, PaymentMethod } from '../types/index.js';
import { orderService } from './order.service.js';
import { canTransitionOrder } from '../constants/orderStateMachine.js';

export interface ProcessRefundInput { orderId: string; adminId: string; reason: string; amount?: number }
const error = (message: string) => Object.assign(new Error(message), { status: 409 });

export class RefundService {
  private processing = new Set<string>();
  async processRefund(input: ProcessRefundInput): Promise<RefundRecord> {
    if (this.processing.has(input.orderId)) throw error('A refund request is already in progress');
    this.processing.add(input.orderId);
    try {
      const order = db.orders.get(input.orderId);
      const payment = [...db.payments.values()].find(p => p.orderId === input.orderId);
      if (!order || !payment) throw error('Order payment record not found');
      if (order.paymentMethod !== PaymentMethod.RAZORPAY || !payment.razorpayPaymentId) throw error('Only captured Razorpay payments support automatic refunds');
      if (![PaymentStatus.CAPTURED, PaymentStatus.PARTIALLY_REFUNDED].includes(order.paymentStatus)) throw error('This payment is not refundable');
      if (!canTransitionOrder(order.status, OrderStatus.REFUNDED, UserRole.ADMIN).allowed) throw error('Cancel the order before refunding an active delivery');
      if ([...db.refunds.values()].some(r => r.orderId === order.id && [RefundStatus.PENDING, RefundStatus.PROCESSING].includes(r.status))) throw error('An unresolved refund exists. Reconcile it with Razorpay before retrying');
      const remaining = Math.round((payment.amount - (payment.refundedAmount || 0)) * 100);
      const amount = input.amount ?? remaining / 100;
      if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) > remaining || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.00001) throw error('Refund amount must be positive and within the unrefunded payment balance');
      if (!input.reason?.trim()) throw error('Refund reason is required');
      const id = db.generateId(); const now = new Date().toISOString();
      const refund: RefundRecord = { _id: id, id, orderId: order.id, paymentId: payment.id, customerId: order.customerId, amount, reason: input.reason, status: RefundStatus.PROCESSING, processedByAdminId: input.adminId, createdAt: now, updatedAt: now };
      db.refunds.set(id, refund);
      // Save the intent before contacting the gateway. Unknown outcomes must never
      // be retried blindly, as that could refund the customer twice.
      await flushRepository();
      try {
        const result = await razorpay.issueRefund(payment.razorpayPaymentId, Math.round(amount * 100), { orderId: order.id, refundId: id, reason: input.reason });
        refund.razorpayRefundId = result.id;
        db.refunds.set(id, refund);
        await this.reconcile(result);
      } catch (cause: any) {
        if (cause?.response?.status >= 400 && cause.response.status < 500) { refund.status = RefundStatus.FAILED; db.refunds.set(id, refund); }
        throw Object.assign(new Error('Refund could not be confirmed. Check its recorded status and the Razorpay dashboard before retrying.'), { status: 502 });
      }
      return refund;
    } finally { this.processing.delete(input.orderId); }
  }

  async reconcile(entity: any) {
    const refund = [...db.refunds.values()].find(r => r.razorpayRefundId === entity.id || r.id === entity.notes?.refundId);
    if (!refund || refund.status === RefundStatus.COMPLETED) return;
    const payment = db.payments.get(refund.paymentId);
    const order = db.orders.get(refund.orderId);
    if (!payment || !order || entity.payment_id !== payment.razorpayPaymentId || entity.amount !== Math.round(refund.amount * 100)) throw error('Gateway refund does not match recorded request');
    refund.razorpayRefundId = entity.id;
    refund.updatedAt = new Date().toISOString();
    if (entity.status === 'failed') refund.status = RefundStatus.FAILED;
    else if (entity.status === 'processed') {
      refund.status = RefundStatus.COMPLETED;
      payment.refundedAmount = Math.round(((payment.refundedAmount || 0) + refund.amount) * 100) / 100;
      payment.status = payment.refundedAmount >= payment.amount ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED;
      payment.updatedAt = refund.updatedAt;
      order.paymentStatus = payment.status;
      db.payments.set(payment.id, payment);
      db.orders.set(order.id, order);
      if (payment.status === PaymentStatus.REFUNDED && order.status !== OrderStatus.REFUNDED) await orderService.transitionOrder({ orderId: order.id, toStatus: OrderStatus.REFUNDED, actorId: refund.processedByAdminId || 'razorpay_webhook', actorRole: UserRole.ADMIN, reason: refund.reason });
    }
    db.refunds.set(refund.id, refund);
  }
}
export const refundService = new RefundService();
