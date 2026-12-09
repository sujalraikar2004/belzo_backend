/**
 * Customer Controller - Browsing, Menu, Cart, Orders, Reviews
 */
import { Request, Response, NextFunction } from 'express';
import { db, ReviewRecord, RestaurantRecord } from '../repositories/dataStore.js';
import { orderService } from '../services/order.service.js';
import { pricingService } from '../services/pricing.service.js';
import { routingService } from '../services/routing.service.js';
import { OrderStatus, RestaurantStatus, UserRole } from '../types/index.js';
import { deliveryRegionService } from '../services/deliveryRegion.service.js';

export class CustomerController {
  private publicRestaurant(restaurant: RestaurantRecord) {
    const { id, name, description, logo, coverImage, cuisine, address, location, operatingHours, isAvailable, rating, reviewCount, verificationStatus } = restaurant;
    return { id, name, description, logo, coverImage, cuisine, address, location, operatingHours, isAvailable, rating, reviewCount, verificationStatus };
  }
  async getRestaurants(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { search, cuisine, city, isVegetarian } = req.query;
      let restaurants = Array.from(db.restaurants.values()).filter(
        (r) => r.status === RestaurantStatus.ACTIVE && r.verificationStatus === 'VERIFIED'
      );

      if (city) {
        restaurants = restaurants.filter(
          (r) => r.address.city.toLowerCase() === (city as string).toLowerCase()
        );
      }

      if (cuisine) {
        const queryCuisine = (cuisine as string).toLowerCase();
        restaurants = restaurants.filter((r) =>
          r.cuisine.some((c) => c.toLowerCase().includes(queryCuisine))
        );
      }

      if (search) {
        const query = (search as string).toLowerCase();
        restaurants = restaurants.filter(
          (r) =>
            r.name.toLowerCase().includes(query) ||
            r.cuisine.some((c) => c.toLowerCase().includes(query)) ||
            r.description.toLowerCase().includes(query)
        );
      }

      res.status(200).json({
        success: true,
        data: restaurants.map(r => this.publicRestaurant(r)),
      });
    } catch (error) {
      next(error);
    }
  }

  async getRestaurantById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const restaurant = db.restaurants.get(req.params.id);
      if (!restaurant || restaurant.status !== RestaurantStatus.ACTIVE || restaurant.verificationStatus !== 'VERIFIED') {
        res.status(404).json({ success: false, message: 'Restaurant not found' });
        return;
      }
      res.status(200).json({ success: true, data: this.publicRestaurant(restaurant) });
    } catch (error) {
      next(error);
    }
  }

  async getRestaurantMenu(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const restaurantId = req.params.id;
      const restaurant = db.restaurants.get(restaurantId);
      if (!restaurant || restaurant.status !== RestaurantStatus.ACTIVE || restaurant.verificationStatus !== 'VERIFIED') {
        res.status(404).json({ success: false, message: 'Restaurant not found' }); return;
      }
      const items = Array.from(db.menuItems.values()).filter(
        (m) => m.restaurantId === restaurantId && m.isActive && m.isAvailable
      );

      // Group by category
      const categoriesMap = new Map<string, { category: any; items: any[] }>();

      for (const item of items) {
        const category = db.categories.get(item.categoryId) || {
          id: item.categoryId,
          name: 'General',
        };
        if ('status' in category && category.status === 'INACTIVE') continue;
        if (!categoriesMap.has(item.categoryId)) {
          categoriesMap.set(item.categoryId, {
            category,
            items: [],
          });
        }
        categoriesMap.get(item.categoryId)!.items.push(item);
      }

      res.status(200).json({
        success: true,
        data: {
          restaurantId,
          sections: Array.from(categoriesMap.values()),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async calculatePricing(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { restaurantId, items, deliveryCoordinates, couponCode } = req.body;
      if (Array.isArray(deliveryCoordinates) && !deliveryRegionService.isDeliverable(deliveryCoordinates as [number, number])) {
        throw Object.assign(new Error('This delivery address is outside the current delivery region'), { status: 400, code: 'OUTSIDE_DELIVERY_REGION' });
      }
      const restaurant = db.restaurants.get(restaurantId);
      if (!restaurant) {
        res.status(404).json({ success: false, message: 'Restaurant not found' });
        return;
      }

      const route = await routingService.calculateRoute(
        restaurant.location.coordinates,
        deliveryCoordinates || restaurant.location.coordinates
      );

      const result = await pricingService.calculateOrderPricing({
        customerId: req.user!.id,
        restaurantId,
        items,
        couponCode,
        distanceKm: route.distanceKm,
      });

      res.status(200).json({
        success: true,
        data: {
          ...result,
          distanceKm: route.distanceKm,
          estimatedMinutes: route.durationMinutes,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async createOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const order = await orderService.createOrder({
        ...req.body,
        customerId: req.user!.id,
      });

      res.status(201).json({
        success: true,
        message: 'Order placed successfully',
        data: (({ deliveryOtp, deliveryAttempts, ...safeOrder }) => safeOrder)(order),
      });
    } catch (error) {
      next(error);
    }
  }

  async getOrders(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = parseInt(req.query.page as string, 10) || 1;
      const limit = parseInt(req.query.limit as string, 10) || 20;
      const result = await orderService.getCustomerOrders(req.user!.id, page, limit);

      res.status(200).json({
        success: true,
        data: result.orders.map(({ deliveryOtp, deliveryAttempts, ...safeOrder }) => safeOrder),
        meta: {
          page: result.page,
          limit: result.limit,
          total: result.total,
          totalPages: result.totalPages,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getOrderById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const order = db.orders.get(req.params.id);
      if (!order) {
        res.status(404).json({ success: false, message: 'Order not found' });
        return;
      }

      if (order.customerId !== req.user!.id && req.user!.role !== UserRole.ADMIN) {
        res.status(403).json({ success: false, message: 'Forbidden' });
        return;
      }

      // If delivery partner is assigned, attach live coordinates
      let partnerLocation = null;
      let trackingRoute = null;
      if (order.deliveryPartnerId) {
        const partner = db.deliveryPartners.get(order.deliveryPartnerId);
        if (partner) {
          const origin = partner.currentLocation?.coordinates;
          const destination = order.deliveryAddress?.location?.coordinates;
          const hasValidOrigin = origin?.length === 2 && Number.isFinite(origin[0]) && Number.isFinite(origin[1]) && Math.abs(origin[0]) <= 180 && Math.abs(origin[1]) <= 90 && (origin[0] !== 0 || origin[1] !== 0);
          if (hasValidOrigin) partnerLocation = partner.currentLocation;
          if (order.status === OrderStatus.OUT_FOR_DELIVERY && hasValidOrigin && destination?.length === 2) {
            trackingRoute = await routingService.calculateDetailedRoute(origin as [number, number], destination as [number, number]);
          }
        }
      }

      const { deliveryOtp, deliveryAttempts, ...safeOrder } = order;
      const customerCanViewDeliveryOtp = [
        OrderStatus.PARTNER_ACCEPTED,
        OrderStatus.PARTNER_REACHED_RESTAURANT,
        OrderStatus.ORDER_PICKED_UP,
        OrderStatus.OUT_FOR_DELIVERY,
      ].includes(order.status);
      res.status(200).json({
        success: true,
        data: {
          ...safeOrder,
          partnerLocation,
          trackingRoute,
          ...(order.customerId === req.user!.id && customerCanViewDeliveryOtp ? { deliveryOtp } : {}),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async cancelOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { reason } = req.body;
      const order = await orderService.cancelOrder({
        orderId: req.params.id,
        actorId: req.user!.id,
        actorRole: req.user!.role,
        reason: reason || 'Cancelled by customer',
      });

      res.status(200).json({
        success: true,
        message: 'Order cancelled',
        data: order,
      });
    } catch (error) {
      next(error);
    }
  }

  async createReview(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { orderId, restaurantId, rating, comment, images } = req.body;
      const order = db.orders.get(orderId);

      if (!order) {
        res.status(404).json({ success: false, message: 'Order not found' });
        return;
      }

      if (order.customerId !== req.user!.id) {
        res.status(403).json({ success: false, message: 'Unauthorized' });
        return;
      }

      if (order.status !== OrderStatus.DELIVERED && order.status !== OrderStatus.COMPLETED) {
        res.status(400).json({ success: false, message: 'Can only review completed deliveries' });
        return;
      }

      // Check for existing review
      const existing = Array.from(db.reviews.values()).find((r) => r.orderId === orderId);
      if (existing) {
        res.status(400).json({ success: false, message: 'You have already reviewed this order' });
        return;
      }

      const id = db.generateId();
      const review: ReviewRecord = {
        _id: id,
        id,
        customerId: req.user!.id,
        customerName: req.user!.email.split('@')[0],
        restaurantId,
        orderId,
        rating,
        comment,
        images: images || [],
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      db.reviews.set(id, review);

      // Update restaurant average rating
      const restaurant = db.restaurants.get(restaurantId);
      if (restaurant) {
        const allRestaurantReviews = Array.from(db.reviews.values()).filter(
          (r) => r.restaurantId === restaurantId
        );
        const avg =
          allRestaurantReviews.reduce((sum, r) => sum + r.rating, 0) /
          allRestaurantReviews.length;
        restaurant.rating = Math.round(avg * 10) / 10;
        restaurant.reviewCount = allRestaurantReviews.length;
        db.restaurants.set(restaurant.id, restaurant);
      }

      res.status(201).json({
        success: true,
        message: 'Review submitted successfully',
        data: review,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const customerController = new CustomerController();
