/**
 * Centralized Pricing Engine & Coupon Validator
 * Ensures that all monetary figures are computed strictly server-side.
 */
import { config } from '../config/env.js';
import { db } from '../repositories/dataStore.js';
import { OrderItemSnapshot, PricingBreakdown } from '../types/index.js';
import { deliveryFeeService } from './deliveryFee.service.js';
import { taxService } from './tax.service.js';

export interface PriceCalculationInput {
  customerId: string;
  restaurantId: string;
  items: {
    menuItemId: string;
    quantity: number;
    modifiers?: { name: string; option: string }[];
  }[];
  couponCode?: string;
  distanceKm: number;
}

export class PricingService {
  async calculateOrderPricing(input: PriceCalculationInput): Promise<{
    pricing: PricingBreakdown;
    snapshots: OrderItemSnapshot[];
    couponId?: string;
  }> {
    const restaurant = db.restaurants.get(input.restaurantId);
    if (!restaurant) {
      throw new Error(`Restaurant ${input.restaurantId} not found`);
    }

    if (!restaurant.isAvailable || restaurant.status !== 'ACTIVE' || restaurant.verificationStatus !== 'VERIFIED') {
      throw new Error('Restaurant is currently not accepting orders');
    }

    let itemsSubtotal = 0;
    let modifierTotal = 0;
    const snapshots: OrderItemSnapshot[] = [];

    // Recalculate price strictly from backend database records
    for (const itemInput of input.items) {
      if (!Number.isInteger(itemInput.quantity) || itemInput.quantity < 1 || itemInput.quantity > 100) throw Object.assign(new Error('Item quantity must be between 1 and 100'), { status: 400 });
      const menuItem = db.menuItems.get(itemInput.menuItemId);
      if (!menuItem) {
        throw new Error(`Menu item ${itemInput.menuItemId} does not exist`);
      }

      if (!menuItem.isAvailable || !menuItem.isActive) {
        throw new Error(`Item "${menuItem.name}" is currently sold out or unavailable`);
      }

      if (menuItem.restaurantId !== input.restaurantId) {
        throw new Error(`Item "${menuItem.name}" does not belong to this restaurant`);
      }

      const itemPrice = menuItem.discountPrice !== undefined && menuItem.discountPrice > 0
        ? menuItem.discountPrice
        : menuItem.price;

      let itemModifiersTotal = 0;
      const appliedModifiers: { name: string; option: string; price: number }[] = [];

      if (itemInput.modifiers && itemInput.modifiers.length > 0 && menuItem.modifiers) {
        for (const modInput of itemInput.modifiers) {
          const modGroup = menuItem.modifiers.find((m) => m.name === modInput.name);
          if (modGroup) {
            const modOption = modGroup.options.find((o) => o.name === modInput.option);
            if (modOption) {
              itemModifiersTotal += modOption.price;
              appliedModifiers.push({
                name: modGroup.name,
                option: modOption.name,
                price: modOption.price,
              });
            }
          }
        }
      }

      const lineSubtotal = (itemPrice + itemModifiersTotal) * itemInput.quantity;
      itemsSubtotal += itemPrice * itemInput.quantity;
      modifierTotal += itemModifiersTotal * itemInput.quantity;

      snapshots.push({
        menuItemId: menuItem.id,
        name: menuItem.name,
        price: itemPrice,
        quantity: itemInput.quantity,
        modifiers: appliedModifiers,
        subtotal: lineSubtotal,
        isVegetarian: menuItem.isVegetarian,
      });
    }

    const subtotal = itemsSubtotal + modifierTotal;

    // Coupon Calculation
    let couponDiscount = 0;
    let couponId: string | undefined;

    if (input.couponCode) {
      const cleanCode = input.couponCode.trim().toUpperCase();
      const coupon = Array.from(db.coupons.values()).find(
        (c) => c.code === cleanCode && c.isActive
      );

      if (!coupon) {
        throw new Error(`Invalid or inactive coupon code "${input.couponCode}"`);
      }

      const now = new Date().toISOString();
      if (now < coupon.startDate || now > coupon.endDate) {
        throw new Error('This coupon code has expired');
      }

      if (coupon.usedCount >= coupon.usageLimit) {
        throw new Error('Coupon usage limit reached');
      }

      if (subtotal < coupon.minimumOrder) {
        throw new Error(`Minimum order of ₹${coupon.minimumOrder} required for this coupon`);
      }

      if (coupon.restaurantIds && coupon.restaurantIds.length > 0) {
        if (!coupon.restaurantIds.includes(input.restaurantId)) {
          throw new Error('This coupon is not applicable for this restaurant');
        }
      }

      // Check per-user usage in orders
      const userUsageCount = Array.from(db.orders.values()).filter(
        (o) => o.customerId === input.customerId && o.couponId === coupon.id
      ).length;

      if (userUsageCount >= coupon.perUserLimit) {
        throw new Error('You have already reached the redemption limit for this coupon');
      }

      if (coupon.type === 'PERCENTAGE') {
        let discount = Math.round((subtotal * coupon.value) / 100);
        if (coupon.maxDiscount && discount > coupon.maxDiscount) {
          discount = coupon.maxDiscount;
        }
        couponDiscount = discount;
      } else {
        couponDiscount = Math.min(coupon.value, subtotal);
      }

      couponId = coupon.id;
    }

    const discountedSubtotal = Math.max(0, subtotal - couponDiscount);
    const tax = taxService.calculateTax(discountedSubtotal);
    const deliveryFee = deliveryFeeService.calculateDeliveryFee({
      distanceKm: input.distanceKm,
    });
    const platformFee = config.pricing.platformFee;
    const restaurantCharges = 5; // standard restaurant packaging fee

    const total = Math.round(discountedSubtotal + tax + deliveryFee + platformFee + restaurantCharges);

    const pricing: PricingBreakdown = {
      itemsSubtotal,
      modifierTotal,
      discount: 0,
      couponDiscount,
      tax,
      deliveryFee,
      platformFee,
      restaurantCharges,
      total,
      currency: 'INR',
    };

    return { pricing, snapshots, couponId };
  }
}

export const pricingService = new PricingService();
