/**
 * Delivery Partner Dispatch & Intelligent Assignment Engine
 */
import { domainEvents, DomainEventType } from '../events/domainEvents.js';
import {
  db,
  DeliveryAssignmentRecord,
  DeliveryPartnerRecord,
  OrderRecord,
} from '../repositories/dataStore.js';
import {
  AssignmentStatus,
  DeliveryPartnerStatus,
  OrderStatus,
  UserRole,
  VerificationStatus,
} from '../types/index.js';
import { orderService } from './order.service.js';
import { routingService } from './routing.service.js';

export interface DispatchCandidate {
  partner: DeliveryPartnerRecord;
  distanceKm: number;
  score: number;
}

export class DeliveryDispatchService {
  /**
   * Find and rank delivery partners using multi-factor scoring
   */
  async findEligiblePartners(order: OrderRecord, maxRadiusKm = 10): Promise<DispatchCandidate[]> {
    const pickupCoords = order.pickupLocation.coordinates;
    const candidates: DispatchCandidate[] = [];

    for (const partner of db.deliveryPartners.values()) {
      if (
        partner.onlineStatus !== DeliveryPartnerStatus.ONLINE ||
        partner.verificationStatus !== VerificationStatus.VERIFIED ||
        partner.currentOrderId
      ) {
        continue;
      }

      const partnerCoords = partner.currentLocation.coordinates;
      const distanceKm = routingService.calculateHaversineDistanceKm(partnerCoords, pickupCoords);

      if (distanceKm <= maxRadiusKm) {
        // Multi-factor scoring:
        // Lower distance is better (up to 50 pts)
        // Higher rating is better (up to 30 pts)
        // Higher acceptance rate is better (up to 20 pts)
        const distanceScore = Math.max(0, 50 - distanceKm * 5);
        const ratingScore = (partner.rating / 5) * 30;
        const acceptanceScore = (partner.acceptanceRate / 100) * 20;
        const score = distanceScore + ratingScore + acceptanceScore;

        candidates.push({ partner, distanceKm, score });
      }
    }

    // Sort descending by score
    return candidates.sort((a, b) => b.score - a.score);
  }

  /**
   * Trigger dispatch for a ready order
   */
  async dispatchOrder(orderId: string): Promise<DeliveryAssignmentRecord | null> {
    const order = db.orders.get(orderId);
    if (!order) return null;

    const candidates = await this.findEligiblePartners(order);
    if (candidates.length === 0) {
      console.warn(`[Dispatch] No eligible delivery partners found for order ${order.orderNumber}`);
      return null;
    }

    // Broadcast the order to every eligible partner. An order is not owned by
    // any partner until one of these offers is explicitly accepted.
    const availableCandidates = candidates.filter(({ partner }) => {
      return !Array.from(db.deliveryAssignments.values()).some((assignment) =>
        assignment.orderId === order.id && assignment.deliveryPartnerId === partner.id &&
        [AssignmentStatus.OFFERED, AssignmentStatus.ACCEPTED, AssignmentStatus.DECLINED].includes(assignment.status)
      );
    });
    if (availableCandidates.length === 0) return null;

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 60 * 1000).toISOString(); // 60s offer window
    const earningsEstimate = Math.round(35 + order.distanceKm * 12);
    const assignments: DeliveryAssignmentRecord[] = [];

    for (const { partner } of availableCandidates) {
      const assignmentId = db.generateId();
      const assignment: DeliveryAssignmentRecord = {
        _id: assignmentId,
        id: assignmentId,
        orderId: order.id,
        deliveryPartnerId: partner.id,
        status: AssignmentStatus.OFFERED,
        offeredAt: now.toISOString(),
        expiresAt,
        earningsEstimate,
        distanceKm: order.distanceKm,
      };
      db.deliveryAssignments.set(assignmentId, assignment);
      assignments.push(assignment);
    }

    // The first offer transitions the order into the assigned state. An
    // expired/declined offer is re-dispatched while the order is already in
    // that state, so do not attempt the same transition a second time.
    if (order.status !== OrderStatus.DELIVERY_PARTNER_ASSIGNED) {
      await orderService.transitionOrder({
        orderId: order.id,
        toStatus: OrderStatus.DELIVERY_PARTNER_ASSIGNED,
        actorId: 'system_dispatch',
        actorRole: UserRole.ADMIN,
        reason: `Broadcast delivery offer to ${assignments.length} eligible partners`,
      });
    }

    for (const assignment of assignments) {
      const partner = db.deliveryPartners.get(assignment.deliveryPartnerId);
      domainEvents.emit(DomainEventType.DELIVERY_OFFERED, {
        deliveryPartnerId: assignment.deliveryPartnerId,
        offer: {
          assignmentId: assignment.id,
          orderId: order.id,
          orderNumber: order.orderNumber,
          restaurantName: order.restaurantName,
          pickupAddress: order.restaurantName,
          customerAddress: `${order.deliveryAddress.street}, ${order.deliveryAddress.city}`,
          distanceKm: order.distanceKm,
          earningsEstimate,
          expiresAt,
          availableTo: partner?.name,
        },
      });
    }

    return assignments[0] || null;
  }

  /**
   * Delivery Partner Accepts Offer Atomically
   */
  async acceptOffer(assignmentId: string, deliveryPartnerId: string): Promise<OrderRecord> {
    const assignment = db.deliveryAssignments.get(assignmentId);
    if (!assignment) {
      throw new Error('Delivery offer not found');
    }

    if (assignment.deliveryPartnerId !== deliveryPartnerId) {
      throw new Error('This offer was not assigned to you');
    }

    if (assignment.status !== AssignmentStatus.OFFERED) {
      throw new Error(`Offer has already been ${assignment.status.toLowerCase()}`);
    }

    if (new Date().toISOString() > assignment.expiresAt) {
      assignment.status = AssignmentStatus.EXPIRED;
      db.deliveryAssignments.set(assignment.id, assignment);
      throw new Error('Delivery offer has expired');
    }

    const partner = db.deliveryPartners.get(deliveryPartnerId);
    if (!partner) {
      throw new Error('Delivery partner profile not found');
    }

    const order = db.orders.get(assignment.orderId);
    if (!order) {
      throw new Error('Order not found');
    }

    if (order.status !== OrderStatus.DELIVERY_PARTNER_ASSIGNED || order.deliveryPartnerId) {
      throw new Error('This delivery has already been accepted by another partner');
    }
    if (partner.currentOrderId || partner.onlineStatus !== DeliveryPartnerStatus.ONLINE) {
      throw new Error('You already have an active delivery or are not online');
    }

    // Claim the order before awaiting any transition so a second partner
    // cannot accept another broadcast offer in the same event loop turn.
    assignment.status = AssignmentStatus.ACCEPTED;
    assignment.acceptedAt = new Date().toISOString();
    db.deliveryAssignments.set(assignment.id, assignment);

    partner.onlineStatus = DeliveryPartnerStatus.BUSY;
    partner.currentOrderId = order.id;
    partner.updatedAt = new Date().toISOString();
    db.deliveryPartners.set(partner.id, partner);

    order.deliveryPartnerId = partner.id;
    order.deliveryPartnerName = partner.name;
    order.deliveryPartnerPhone = partner.phone;
    db.orders.set(order.id, order);

    // Invalidate every competing offer as soon as the order is claimed.
    for (const competing of db.deliveryAssignments.values()) {
      if (competing.orderId === order.id && competing.id !== assignment.id && competing.status === AssignmentStatus.OFFERED) {
        competing.status = AssignmentStatus.EXPIRED;
        db.deliveryAssignments.set(competing.id, competing);
      }
    }

    // Transition state
    await orderService.transitionOrder({
      orderId: order.id,
      toStatus: OrderStatus.PARTNER_ACCEPTED,
      actorId: partner.userId,
      actorRole: UserRole.DELIVERY_PARTNER,
      reason: `Accepted by delivery partner ${partner.name}`,
    });

    return order;
  }

  /**
   * Delivery Partner Declines Offer
   */
  async declineOffer(assignmentId: string, deliveryPartnerId: string): Promise<void> {
    const assignment = db.deliveryAssignments.get(assignmentId);
    if (!assignment || assignment.deliveryPartnerId !== deliveryPartnerId) return;

    assignment.status = AssignmentStatus.DECLINED;
    assignment.declinedAt = new Date().toISOString();
    db.deliveryAssignments.set(assignment.id, assignment);

    // Re-dispatch to remaining eligible partners. A partner who declined this
    // order is excluded, while expired offers may be offered again later.
    await this.dispatchOrder(assignment.orderId);
  }

  /**
   * Complete delivery with Customer OTP Verification
   */
  async completeDeliveryWithOtp(
    orderId: string,
    deliveryPartnerId: string,
    enteredOtp: string
  ): Promise<OrderRecord> {
    const order = db.orders.get(orderId);
    if (!order) {
      throw new Error('Order not found');
    }

    if (order.deliveryPartnerId !== deliveryPartnerId) {
      throw new Error('You are not the assigned delivery partner for this order');
    }

    if (order.status !== OrderStatus.OUT_FOR_DELIVERY) {
      throw new Error(`Cannot complete delivery. Current order state is ${order.status}`);
    }

    // Check delivery attempt rate limits (max 3 failed tries)
    if (order.deliveryAttempts >= 3) {
      throw new Error('Maximum OTP verification attempts exceeded. Contact customer support.');
    }

    if (order.deliveryOtp !== enteredOtp.trim()) {
      order.deliveryAttempts += 1;
      db.orders.set(order.id, order);
      throw new Error(`Invalid OTP. ${3 - order.deliveryAttempts} attempt(s) remaining.`);
    }

    const partner = db.deliveryPartners.get(deliveryPartnerId);
    if (partner) {
      // Calculate earnings for delivery: ₹35 base + ₹12/km
      const deliveryEarnings = Math.round(35 + order.distanceKm * 12);
      partner.totalEarnings += deliveryEarnings;
      partner.currentBalance += deliveryEarnings;
      partner.completedDeliveries += 1;
      partner.currentOrderId = undefined;
      partner.onlineStatus = DeliveryPartnerStatus.ONLINE;
      partner.updatedAt = new Date().toISOString();
      db.deliveryPartners.set(partner.id, partner);
    }

    // Transition state to DELIVERED
    await orderService.transitionOrder({
      orderId: order.id,
      toStatus: OrderStatus.DELIVERED,
      actorId: partner?.userId || deliveryPartnerId,
      actorRole: UserRole.DELIVERY_PARTNER,
      reason: 'Delivered to customer with verified OTP',
    });

    // Auto complete
    await orderService.transitionOrder({
      orderId: order.id,
      toStatus: OrderStatus.COMPLETED,
      actorId: 'system',
      actorRole: UserRole.ADMIN,
      reason: 'Order completed automatically after successful delivery',
    });

    return order;
  }
}

export const deliveryDispatchService = new DeliveryDispatchService();

// Domain event listener: when order is marked ready, initiate dispatch
domainEvents.on(DomainEventType.ORDER_READY, (order: OrderRecord) => {
  deliveryDispatchService.dispatchOrder(order.id);
});
