/**
 * Analytics Service
 * Provides business intelligence aggregations, GMV, AOV, and performance metrics.
 */
import { db } from '../repositories/dataStore.js';
import { OrderStatus, PaymentStatus, RestaurantStatus, UserRole } from '../types/index.js';

export class AnalyticsService {
  async getPlatformOverview() {
    const orders = Array.from(db.orders.values());
    const restaurants = Array.from(db.restaurants.values());
    const users = Array.from(db.users.values());
    const partners = Array.from(db.deliveryPartners.values());

    const completedOrders = orders.filter((o) => o.status === OrderStatus.COMPLETED);
    const cancelledOrders = orders.filter((o) =>
      [
        OrderStatus.CUSTOMER_CANCELLED,
        OrderStatus.RESTAURANT_CANCELLED,
        OrderStatus.DELIVERY_CANCELLED,
        OrderStatus.ORDER_FAILED,
      ].includes(o.status)
    );

    const gmv = completedOrders.reduce((acc, o) => acc + o.pricing.total, 0);
    const platformRevenue = completedOrders.reduce((acc, o) => {
      const commission = (o.pricing.itemsSubtotal * 15) / 100;
      return acc + commission + o.pricing.platformFee;
    }, 0);

    const aov = completedOrders.length > 0 ? Math.round(gmv / completedOrders.length) : 0;
    const cancellationRate =
      orders.length > 0 ? Math.round((cancelledOrders.length / orders.length) * 100) : 0;

    const totalCustomers = users.filter((u) => u.role === UserRole.CUSTOMER).length;
    const activeRestaurants = restaurants.filter((r) => r.status === RestaurantStatus.ACTIVE).length;
    const onlinePartners = partners.filter((p) => p.onlineStatus === 'ONLINE' || p.onlineStatus === 'BUSY').length;

    // Status breakdown
    const statusCounts: Record<string, number> = {};
    for (const o of orders) {
      statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
    }

    // Top restaurants
    const restaurantSales = new Map<string, { name: string; orders: number; revenue: number }>();
    for (const o of completedOrders) {
      const current = restaurantSales.get(o.restaurantId) || {
        name: o.restaurantName,
        orders: 0,
        revenue: 0,
      };
      current.orders += 1;
      current.revenue += o.pricing.total;
      restaurantSales.set(o.restaurantId, current);
    }

    const topRestaurants = Array.from(restaurantSales.entries())
      .map(([restaurantId, data]) => ({ restaurantId, ...data }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    return {
      overview: {
        totalOrders: orders.length,
        completedOrders: completedOrders.length,
        cancelledOrders: cancelledOrders.length,
        gmv: Math.round(gmv),
        platformRevenue: Math.round(platformRevenue),
        averageOrderValue: aov,
        cancellationRatePercent: cancellationRate,
        totalCustomers,
        activeRestaurants,
        onlineDeliveryPartners: onlinePartners,
      },
      statusDistribution: statusCounts,
      topRestaurants,
    };
  }

  async getLiveOperations() {
    const activeOrders = Array.from(db.orders.values())
      .filter((o) =>
        [
          OrderStatus.PAYMENT_CONFIRMED,
          OrderStatus.RESTAURANT_ACCEPTED,
          OrderStatus.PREPARING,
          OrderStatus.READY_FOR_PICKUP,
          OrderStatus.DELIVERY_PARTNER_ASSIGNED,
          OrderStatus.PARTNER_ACCEPTED,
          OrderStatus.PARTNER_REACHED_RESTAURANT,
          OrderStatus.ORDER_PICKED_UP,
          OrderStatus.OUT_FOR_DELIVERY,
        ].includes(o.status)
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(({ deliveryOtp, deliveryAttempts, ...order }) => order);

    const activePartners = Array.from(db.deliveryPartners.values()).map((p) => ({
      id: p.id,
      name: p.name,
      phone: p.phone,
      onlineStatus: p.onlineStatus,
      location: p.currentLocation,
      currentOrderId: p.currentOrderId,
      rating: p.rating,
    }));

    const delayedOrders = activeOrders.filter((o) => {
      // If order was created more than 40 mins ago and not delivered
      const ageMinutes = (Date.now() - new Date(o.createdAt).getTime()) / 60000;
      return ageMinutes > 40;
    });

    return {
      activeOrderCount: activeOrders.length,
      activeOrders,
      activePartners,
      delayedOrders,
      timestamp: new Date().toISOString(),
    };
  }
}

export const analyticsService = new AnalyticsService();
