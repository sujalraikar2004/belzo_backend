/**
 * Coupon Controller
 */
import { Request, Response, NextFunction } from 'express';
import { db, CouponRecord } from '../repositories/dataStore.js';

export class CouponController {
  async getAvailableCoupons(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const now = new Date().toISOString();
      const coupons = Array.from(db.coupons.values()).filter(
        (c) => c.isActive && c.startDate <= now && c.endDate >= now && c.usedCount < c.usageLimit
      );
      res.status(200).json({ success: true, data: coupons });
    } catch (error) {
      next(error);
    }
  }

  async validateCoupon(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { code, amount } = req.body;
      const cleanCode = (code || '').trim().toUpperCase();
      const coupon = Array.from(db.coupons.values()).find((c) => c.code === cleanCode && c.isActive);

      if (!coupon) {
        res.status(404).json({ success: false, message: 'Invalid coupon code' });
        return;
      }

      if (amount && amount < coupon.minimumOrder) {
        res.status(400).json({
          success: false,
          message: `Minimum order amount of ₹${coupon.minimumOrder} required for this coupon`,
        });
        return;
      }

      let discount = 0;
      if (coupon.type === 'PERCENTAGE') {
        discount = Math.round(((amount || 0) * coupon.value) / 100);
        if (coupon.maxDiscount && discount > coupon.maxDiscount) {
          discount = coupon.maxDiscount;
        }
      } else {
        discount = Math.min(coupon.value, amount || 0);
      }

      res.status(200).json({
        success: true,
        message: 'Coupon is valid',
        data: {
          coupon,
          discountAmount: discount,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async createCoupon(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = db.generateId();
      const now = new Date().toISOString();

      const coupon: CouponRecord = {
        _id: id,
        id,
        code: req.body.code.trim().toUpperCase(),
        type: req.body.type,
        value: req.body.value,
        maxDiscount: req.body.maxDiscount,
        minimumOrder: req.body.minimumOrder || 0,
        restaurantIds: req.body.restaurantIds,
        categoryIds: req.body.categoryIds,
        usageLimit: req.body.usageLimit || 1000,
        usedCount: 0,
        perUserLimit: req.body.perUserLimit || 1,
        startDate: req.body.startDate || now,
        endDate: req.body.endDate || new Date(Date.now() + 30 * 86400000).toISOString(),
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };

      db.coupons.set(id, coupon);
      res.status(201).json({ success: true, message: 'Coupon created', data: coupon });
    } catch (error) {
      next(error);
    }
  }
}

export const couponController = new CouponController();
