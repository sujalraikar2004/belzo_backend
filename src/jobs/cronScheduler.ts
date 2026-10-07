/**
 * Background Jobs & Cron Scheduler
 * Periodically reconciles delivery offers, cleans stale telemetry, and detects order delays.
 */
import { domainEvents, DomainEventType } from '../events/domainEvents.js';
import { db } from '../repositories/dataStore.js';
import { deliveryDispatchService } from '../services/deliveryDispatch.service.js';
import { AssignmentStatus, OrderStatus } from '../types/index.js';

let intervalTimer: NodeJS.Timeout | null = null;

export function startBackgroundJobs(intervalMs = 15000): void {
  console.log('[BackgroundJobs] Initializing periodic reconciliation worker...');

  intervalTimer = setInterval(async () => {
    try {
      const now = new Date().toISOString();

      // 1. Expire stale delivery offers and re-dispatch
      for (const assignment of db.deliveryAssignments.values()) {
        if (assignment.status === AssignmentStatus.OFFERED && assignment.expiresAt < now) {
          assignment.status = AssignmentStatus.EXPIRED;
          db.deliveryAssignments.set(assignment.id, assignment);
          console.log(`[BackgroundJobs] Delivery offer ${assignment.id} expired. Re-dispatching order ${assignment.orderId}`);
          await deliveryDispatchService.dispatchOrder(assignment.orderId);
        }
      }

      // 2. Identify potentially delayed orders
      for (const order of db.orders.values()) {
        if (order.status === OrderStatus.OUT_FOR_DELIVERY) {
          const ageMinutes = (Date.now() - new Date(order.updatedAt).getTime()) / 60000;
          if (ageMinutes > 35) {
            // broadcast delay alert to admin live operations
            domainEvents.emit('ORDER_DELAY_ALERT', {
              orderId: order.id,
              orderNumber: order.orderNumber,
              ageMinutes: Math.round(ageMinutes),
            });
          }
        }
      }
    } catch (err: any) {
      console.error('[BackgroundJobs] Error running periodic background job:', err.message);
    }
  }, intervalMs);
}

export function stopBackgroundJobs(): void {
  if (intervalTimer) {
    clearInterval(intervalTimer);
    intervalTimer = null;
    console.log('[BackgroundJobs] Background scheduler stopped.');
  }
}
