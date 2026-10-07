/**
 * Settlement Service
 * Computes restaurant payouts (gross sales - platform commission)
 * and delivery partner payouts (delivery fees + incentives).
 */
import { db, SettlementRecord } from '../repositories/dataStore.js';
import { OrderStatus, SettlementStatus } from '../types/index.js';

export class SettlementService {
  /**
   * Generate weekly/periodic settlement for a restaurant
   */
  async generateRestaurantSettlement(
    restaurantId: string,
    periodStart: string,
    periodEnd: string
  ): Promise<SettlementRecord> {
    const restaurant = db.restaurants.get(restaurantId);
    if (!restaurant) {
      throw new Error(`Restaurant ${restaurantId} not found`);
    }

    const eligibleOrders = Array.from(db.orders.values()).filter((order) => {
      return (
        order.restaurantId === restaurantId &&
        order.status === OrderStatus.COMPLETED &&
        order.createdAt >= periodStart &&
        order.createdAt <= periodEnd
      );
    });

    let grossSales = 0;
    const orderIds: string[] = [];

    for (const order of eligibleOrders) {
      grossSales += order.pricing.itemsSubtotal + order.pricing.modifierTotal;
      orderIds.push(order.id);
    }

    const commissionPercent = restaurant.commissionPercent || 15;
    const commissionAmount = Math.round((grossSales * commissionPercent) / 100);
    const netPayout = Math.max(0, grossSales - commissionAmount);

    const id = db.generateId();
    const settlement: SettlementRecord = {
      _id: id,
      id,
      entityType: 'RESTAURANT',
      entityId: restaurant.id,
      entityName: restaurant.name,
      periodStart,
      periodEnd,
      grossSales,
      commissionAmount,
      deliveryFees: 0,
      refundsDeducted: 0,
      adjustments: 0,
      netPayout,
      status: SettlementStatus.PENDING,
      orderIds,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    db.settlements.set(id, settlement);
    return settlement;
  }

  /**
   * Generate settlement for a delivery partner
   */
  async generateDeliverySettlement(
    deliveryPartnerId: string,
    periodStart: string,
    periodEnd: string
  ): Promise<SettlementRecord> {
    const partner = db.deliveryPartners.get(deliveryPartnerId);
    if (!partner) {
      throw new Error(`Delivery partner ${deliveryPartnerId} not found`);
    }

    const completedOrders = Array.from(db.orders.values()).filter((order) => {
      return (
        order.deliveryPartnerId === deliveryPartnerId &&
        order.status === OrderStatus.COMPLETED &&
        order.createdAt >= periodStart &&
        order.createdAt <= periodEnd
      );
    });

    let totalEarnings = 0;
    const orderIds: string[] = [];

    for (const order of completedOrders) {
      const orderFee = Math.round(35 + order.distanceKm * 12);
      totalEarnings += orderFee;
      orderIds.push(order.id);
    }

    const id = db.generateId();
    const settlement: SettlementRecord = {
      _id: id,
      id,
      entityType: 'DELIVERY_PARTNER',
      entityId: partner.id,
      entityName: partner.name,
      periodStart,
      periodEnd,
      grossSales: 0,
      commissionAmount: 0,
      deliveryFees: totalEarnings,
      refundsDeducted: 0,
      adjustments: 0,
      netPayout: totalEarnings,
      status: SettlementStatus.PENDING,
      orderIds,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    db.settlements.set(id, settlement);
    return settlement;
  }

  /**
   * Process and mark settlement as paid
   */
  async markSettlementPaid(settlementId: string, transactionRef: string): Promise<SettlementRecord> {
    const settlement = db.settlements.get(settlementId);
    if (!settlement) {
      throw new Error(`Settlement ${settlementId} not found`);
    }

    settlement.status = SettlementStatus.PAID;
    settlement.paidAt = new Date().toISOString();
    settlement.transactionRef = transactionRef;
    settlement.updatedAt = new Date().toISOString();
    db.settlements.set(settlement.id, settlement);

    return settlement;
  }
}

export const settlementService = new SettlementService();
