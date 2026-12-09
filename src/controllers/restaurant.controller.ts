/**
 * Restaurant Partner Controller
 */
import { Request, Response, NextFunction } from 'express';
import { db, MenuItemRecord } from '../repositories/dataStore.js';
import { orderService } from '../services/order.service.js';
import { OrderStatus, UserRole } from '../types/index.js';
import { z } from 'zod';
import { storage } from '../config/cloudinary.js';

const menuSchema = z.object({
  name: z.string().trim().min(1).max(160),
  categoryId: z.string().min(1),
  description: z.string().max(2000).optional(),
  images: z.array(z.string().url()).max(8).optional(),
  price: z.number().positive().max(100000),
  discountPrice: z.number().nonnegative().optional(),
  preparationTimeMinutes: z.number().int().min(1).max(240).optional(),
  isVegetarian: z.boolean().optional(),
  isAvailable: z.boolean().optional(),
  isActive: z.boolean().optional(),
  spiceLevel: z.enum(['MILD', 'MEDIUM', 'HOT']).optional(),
  modifiers: z.array(z.object({ name: z.string().min(1), options: z.array(z.object({ name: z.string().min(1), price: z.number().nonnegative() })) })).optional(),
}).strict();

export class RestaurantController {
  async uploadMedia(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const restaurant = this.getRestaurantForUser(req);
      const file = (req as Request & { file?: Express.Multer.File }).file;
      if (!restaurant) throw Object.assign(new Error('Restaurant not found'), { status: 404 });
      if (!file) throw Object.assign(new Error('An image file is required'), { status: 400, code: 'IMAGE_REQUIRED' });
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
        throw Object.assign(new Error('Menu images must be JPG, PNG, or WEBP'), { status: 400, code: 'UNSUPPORTED_IMAGE_TYPE' });
      }
      const result = await storage.uploadFile(file.buffer, `restaurants/${restaurant.id}/menu`, file.originalname, file.mimetype);
      res.status(201).json({ success: true, data: result });
    } catch (error) { next(error); }
  }

  async getActivity(req: Request, res: Response, next: NextFunction) {
    try {
      const restaurant = this.getRestaurantForUser(req);
      if (!restaurant) throw Object.assign(new Error('Restaurant not found'), { status: 404 });
      res.json({ success: true, data: {
        offers: [...db.coupons.values()].filter(c => c.restaurantIds?.length === 1 && c.restaurantIds[0] === restaurant.id),
        reviews: [...db.reviews.values()].filter(r => r.restaurantId === restaurant.id && r.status !== 'HIDDEN'),
        settlements: [...db.settlements.values()].filter(s => s.entityType === 'RESTAURANT' && s.entityId === restaurant.id),
        staff: [...db.users.values()].filter(u => u.restaurantId === restaurant.id).map(({ passwordHash, refreshToken, ...user }) => user),
        notifications: [...db.notifications.values()].filter(n => n.recipientId === req.user!.id),
      } });
    } catch (error) { next(error); }
  }

  async replyToReview(req: Request, res: Response, next: NextFunction) {
    try {
      const restaurant = this.getRestaurantForUser(req);
      const review = db.reviews.get(req.params.id);
      if (!restaurant || !review || review.restaurantId !== restaurant.id) throw Object.assign(new Error('Review not found'), { status: 404 });
      const { text } = z.object({ text: z.string().trim().min(1).max(2000) }).parse(req.body);
      review.response = { merchantName: restaurant.name, text, respondedAt: new Date().toISOString() };
      review.updatedAt = review.response.respondedAt;
      db.reviews.set(review.id, review);
      res.json({ success: true, data: review });
    } catch (error) { next(error); }
  }

  async updateProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const restaurant = this.getRestaurantForUser(req);
      if (!restaurant || restaurant.ownerId !== req.user!.id) throw Object.assign(new Error('Only the restaurant owner may edit its profile'), { status: 403 });
      const updates = z.object({ description: z.string().max(2000).optional(), coverImage: z.string().url().optional(), logo: z.string().url().optional(), cuisine: z.array(z.string().min(1)).min(1).optional(), operatingHours: z.object({ open: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), close: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), daysOpen: z.array(z.number().int().min(0).max(6)) }).optional() }).strict().parse(req.body);
      Object.assign(restaurant, updates, { updatedAt: new Date().toISOString() });
      db.restaurants.set(restaurant.id, restaurant);
      res.json({ success: true, data: restaurant });
    } catch (error) { next(error); }
  }

  async createOffer(req: Request, res: Response, next: NextFunction) {
    try {
      const restaurant = this.getRestaurantForUser(req);
      if (!restaurant || restaurant.ownerId !== req.user!.id) throw Object.assign(new Error('Restaurant owner required'), { status: 403 });
      const input = z.object({ code: z.string().trim().min(3).max(40).regex(/^[A-Za-z0-9_-]+$/), type: z.enum(['FLAT','PERCENTAGE']), value: z.number().positive(), maxDiscount: z.number().positive().optional(), minimumOrder: z.number().nonnegative(), startDate: z.string().datetime(), endDate: z.string().datetime(), usageLimit: z.number().int().positive().max(100000), perUserLimit: z.number().int().positive().max(100) }).parse(req.body);
      if (new Date(input.endDate) <= new Date(input.startDate) || (input.type === 'PERCENTAGE' && input.value > 100)) throw Object.assign(new Error('Invalid discount or date range'), { status: 400 });
      const code = input.code.toUpperCase();
      if ([...db.coupons.values()].some(c => c.code === code)) throw Object.assign(new Error('Coupon code already exists'), { status: 409 });
      const id = db.generateId(); const now = new Date().toISOString();
      const coupon = { ...input, code, _id: id, id, restaurantIds: [restaurant.id], usedCount: 0, isActive: true, createdAt: now, updatedAt: now };
      db.coupons.set(id, coupon);
      res.status(201).json({ success: true, data: coupon });
    } catch (error) { next(error); }
  }

  async toggleOffer(req: Request, res: Response, next: NextFunction) {
    try {
      const restaurant = this.getRestaurantForUser(req); const coupon = db.coupons.get(req.params.id);
      if (!restaurant || restaurant.ownerId !== req.user!.id || !coupon || coupon.restaurantIds?.length !== 1 || coupon.restaurantIds[0] !== restaurant.id) throw Object.assign(new Error('Offer not found'), { status: 404 });
      coupon.isActive = z.boolean().parse(req.body.isActive); coupon.updatedAt = new Date().toISOString(); db.coupons.set(coupon.id, coupon);
      res.json({ success: true, data: coupon });
    } catch (error) { next(error); }
  }
  async getCategories(req: Request, res: Response, next: NextFunction) {
    try {
      const restaurant = this.getRestaurantForUser(req);
      if (!restaurant) throw Object.assign(new Error('Restaurant not found'), { status: 404 });
      res.json({ success: true, data: [...db.categories.values()].filter(c => c.restaurantId === restaurant.id) });
    } catch (error) { next(error); }
  }

  async createCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const restaurant = this.getRestaurantForUser(req);
      if (!restaurant) throw Object.assign(new Error('Restaurant not found'), { status: 404 });
      const { name } = z.object({ name: z.string().trim().min(1).max(100) }).parse(req.body);
      const id = db.generateId();
      const now = new Date().toISOString();
      const category = { _id: id, id, restaurantId: restaurant.id, name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), description: '', image: '', status: 'ACTIVE' as const, sortOrder: restaurant.categoryIds.length, createdAt: now, updatedAt: now };
      db.categories.set(id, category);
      restaurant.categoryIds.push(id);
      db.restaurants.set(restaurant.id, restaurant);
      res.status(201).json({ success: true, data: category });
    } catch (error) { next(error); }
  }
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
      const orders = result.orders.map((order) => {
        const { deliveryOtp, deliveryAttempts, ...safeOrder } = order;
        const partner = order.deliveryPartnerId ? db.deliveryPartners.get(order.deliveryPartnerId) : null;
        return {
          ...safeOrder,
          deliveryTracking: partner ? {
            partnerName: partner.name,
            partnerLocation: partner.currentLocation,
            partnerStatus: partner.onlineStatus,
          } : null,
        };
      });

      res.status(200).json({
        success: true,
        data: orders,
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

      // The restaurant UI presents accepted orders as "preparing". If the
      // kitchen marks one ready before explicitly starting preparation, record
      // both valid lifecycle transitions instead of attempting to skip a state.
      if (order.status === OrderStatus.RESTAURANT_ACCEPTED) {
        await orderService.transitionOrder({
          orderId: order.id,
          toStatus: OrderStatus.PREPARING,
          actorId: req.user!.id,
          actorRole: req.user!.role,
          reason: 'Food preparation started before marking order ready',
        });
      }

      // Retrying the action after a successful request should not turn into a
      // server error (for example, from a double click or stale UI state).
      if (order.status === OrderStatus.READY_FOR_PICKUP) {
        res.status(200).json({
          success: true,
          message: 'Order is already ready for pickup.',
          data: order,
        });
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
      req.body = menuSchema.parse(req.body);
      const restaurant = this.getRestaurantForUser(req);
      if (!restaurant) {
        res.status(404).json({ success: false, message: 'Restaurant not found' });
        return;
      }

      const category = db.categories.get(req.body.categoryId);
      if (!category || category.restaurantId !== restaurant.id) throw Object.assign(new Error('Select a category belonging to your restaurant'), { status: 400 });
      if (req.body.discountPrice !== undefined && req.body.discountPrice > req.body.price) throw Object.assign(new Error('Discount price cannot exceed price'), { status: 400 });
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
      const restaurant = this.getRestaurantForUser(req);
      if (!item) {
        res.status(404).json({ success: false, message: 'Menu item not found' });
        return;
      }
      if (!restaurant || item.restaurantId !== restaurant.id) {
        res.status(403).json({ success: false, message: 'Menu item does not belong to your restaurant' });
        return;
      }

      const updates = menuSchema.partial().parse(req.body);
      if (updates.categoryId && db.categories.get(updates.categoryId)?.restaurantId !== restaurant.id) throw Object.assign(new Error('Invalid restaurant category'), { status: 400 });
      if ((updates.discountPrice ?? item.discountPrice ?? 0) > (updates.price ?? item.price)) throw Object.assign(new Error('Discount price cannot exceed price'), { status: 400 });
      Object.assign(item, updates, { updatedAt: new Date().toISOString() });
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
