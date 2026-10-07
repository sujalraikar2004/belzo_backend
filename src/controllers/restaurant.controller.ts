/**
 * Restaurant Partner Controller
 */
import { Request, Response, NextFunction } from 'express';
import { db, MenuItemRecord } from '../repositories/dataStore.js';
import { orderService } from '../services/order.service.js';
import { OrderStatus, UserRole } from '../types/index.js';

export class RestaurantController {
  private getRestaurantForUser(req: Request) {
    const restaurantId = req.user?.restaurantId;
    if (restaurantId) {
      return db.restaurants.get(restaurantId);
    }
    // Alternatively look up by ownerId
    return Array.from(db.restaurants.values()).find((r) => r.ownerId === req.user?.id);
  }

  async getDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const restaurant = this.getRestaurantForUser(req);
      if (!restaurant) {
        res.status(404).json({ success: false, message: 'Restaurant profile not found for this account' });
        return;
      }

      const orders = Array.from(db.orders.values()).filter((o) => o.restaurantId === restaurant.id);
      const pendingOrders = orders.filter((o) =>
        [OrderStatus.PAYMENT_CONFIRMED, OrderStatus.RESTAURANT_PENDING].includes(o.status)
      );
      const preparingOrders = orders.filter((o) =>
        [OrderStatus.RESTAURANT_ACCEPTED, OrderStatus.PREPARING].includes(o.status)
      );
      const completedOrders = orders.filter((o) => o.status === OrderStatus.COMPLETED);

      const totalRevenue = completedOrders.reduce((sum, o) => sum + o.pricing.itemsSubtotal, 0);

      res.status(200).json({
        success: true,
        data: {
          restaurant,
          metrics: {
            totalOrders: orders.length,
            pendingCount: pendingOrders.length,
            preparingCount: preparingOrders.length,
            completedCount: completedOrders.length,
            grossSales: totalRevenue,
            rating: restaurant.rating,
            reviewCount: restaurant.reviewCount,
          },
          recentOrders: orders.slice(0, 10),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getOrders(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const restaurant = this.getRestaurantForUser(req);
      if (!restaurant) {
        res.status(404).json({ success: false, message: 'Restaurant not found' });
        return;
      }

      const status = req.query.status as OrderStatus | undefined;
      const page = parseInt(req.query.page as string, 10) || 1;
      const limit = parseInt(req.query.limit as string, 10) || 20;

      const result = await orderService.getRestaurantOrders(restaurant.id, status, page, limit);

      res.status(200).json({
        success: true,
        data: result.orders,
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

  async acceptOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const restaurant = this.getRestaurantForUser(req);
      const order = db.orders.get(req.params.id);

      if (!order || order.restaurantId !== restaurant?.id) {
        res.status(403).json({ success: false, message: 'Order does not belong to your restaurant' });
        return;
      }

      const updated = await orderService.transitionOrder({
        orderId: order.id,
        toStatus: OrderStatus.RESTAURANT_ACCEPTED,
        actorId: req.user!.id,
        actorRole: req.user!.role,
        reason: 'Order accepted by restaurant',
      });

      res.status(200).json({ success: true, message: 'Order accepted', data: updated });
    } catch (error) {
      next(error);
    }
  }

  async rejectOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const restaurant = this.getRestaurantForUser(req);
      const order = db.orders.get(req.params.id);

      if (!order || order.restaurantId !== restaurant?.id) {
        res.status(403).json({ success: false, message: 'Order does not belong to your restaurant' });
        return;
      }

      const { reason } = req.body;
      const updated = await orderService.transitionOrder({
        orderId: order.id,
        toStatus: OrderStatus.RESTAURANT_REJECTED,
        actorId: req.user!.id,
        actorRole: req.user!.role,
        reason: reason || 'Items out of stock or kitchen capacity reached',
      });

      res.status(200).json({ success: true, message: 'Order rejected', data: updated });
    } catch (error) {
      next(error);
    }
  }

  async startPreparing(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const restaurant = this.getRestaurantForUser(req);
      const order = db.orders.get(req.params.id);

      if (!order || order.restaurantId !== restaurant?.id) {
        res.status(403).json({ success: false, message: 'Forbidden' });
        return;
      }

      const updated = await orderService.transitionOrder({
        orderId: order.id,
        toStatus: OrderStatus.PREPARING,
        actorId: req.user!.id,
        actorRole: req.user!.role,
        reason: 'Food preparation started',
      });

      res.status(200).json({ success: true, message: 'Preparation started', data: updated });
    } catch (error) {
      next(error);
    }
  }

  async markOrderReady(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const restaurant = this.getRestaurantForUser(req);
      const order = db.orders.get(req.params.id);

      if (!order || order.restaurantId !== restaurant?.id) {
        res.status(403).json({ success: false, message: 'Forbidden' });
        return;
      }

      const updated = await orderService.transitionOrder({
        orderId: order.id,
        toStatus: OrderStatus.READY_FOR_PICKUP,
        actorId: req.user!.id,
        actorRole: req.user!.role,
        reason: 'Order packed and ready for delivery partner pickup',
      });

      res.status(200).json({
        success: true,
        message: 'Order marked ready. Delivery partner dispatch initialized.',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }

  async getMenu(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const restaurant = this.getRestaurantForUser(req);
      if (!restaurant) {
        res.status(404).json({ success: false, message: 'Restaurant not found' });
        return;
      }

      const items = Array.from(db.menuItems.values()).filter(
        (m) => m.restaurantId === restaurant.id
      );

      res.status(200).json({ success: true, data: items });
    } catch (error) {
      next(error);
    }
  }

  async createMenuItem(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const restaurant = this.getRestaurantForUser(req);
      if (!restaurant) {
        res.status(404).json({ success: false, message: 'Restaurant not found' });
        return;
      }

      const id = db.generateId();
      const now = new Date().toISOString();
      const item: MenuItemRecord = {
        _id: id,
        id,
        restaurantId: restaurant.id,
        categoryId: req.body.categoryId || 'cat_default',
        name: req.body.name,
        slug: req.body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: req.body.description || '',
        images: req.body.images || [],
        price: req.body.price,
        discountPrice: req.body.discountPrice,
        taxPercent: 5,
        preparationTimeMinutes: req.body.preparationTimeMinutes || 20,
        isVegetarian: req.body.isVegetarian ?? false,
        spiceLevel: req.body.spiceLevel || 'MEDIUM',
        isAvailable: req.body.isAvailable ?? true,
        isActive: true,
        rating: 0,
        orderCount: 0,
        modifiers: req.body.modifiers,
        createdAt: now,
        updatedAt: now,
      };

      db.menuItems.set(id, item);

      res.status(201).json({ success: true, message: 'Menu item created', data: item });
    } catch (error) {
      next(error);
    }
  }

  async updateMenuItem(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const item = db.menuItems.get(req.params.id);
      if (!item) {
        res.status(404).json({ success: false, message: 'Menu item not found' });
        return;
      }

      Object.assign(item, req.body, { updatedAt: new Date().toISOString() });
      db.menuItems.set(item.id, item);

      res.status(200).json({ success: true, message: 'Menu item updated', data: item });
    } catch (error) {
      next(error);
    }
  }

  async toggleAvailability(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const restaurant = this.getRestaurantForUser(req);
      if (!restaurant) {
        res.status(404).json({ success: false, message: 'Restaurant not found' });
        return;
      }

      restaurant.isAvailable = req.body.isAvailable !== undefined ? req.body.isAvailable : !restaurant.isAvailable;
      restaurant.updatedAt = new Date().toISOString();
      db.restaurants.set(restaurant.id, restaurant);

      res.status(200).json({
        success: true,
        message: `Restaurant is now ${restaurant.isAvailable ? 'OPEN (Accepting Orders)' : 'PAUSED (Not Accepting Orders)'}`,
        data: restaurant,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const restaurantController = new RestaurantController();
