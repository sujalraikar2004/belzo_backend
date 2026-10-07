/**
 * Delivery Fee Service - Distance & Surge Engine
 */
import { config } from '../config/env.js';

export interface DeliveryFeeOptions {
  distanceKm: number;
  surgeMultiplier?: number;
}

export class DeliveryFeeService {
  calculateDeliveryFee(options: DeliveryFeeOptions): number {
    const { distanceKm, surgeMultiplier = 1.0 } = options;
    const { baseDeliveryFee, baseDeliveryDistanceKm, perKmDeliveryRate, minDeliveryFee, maxDeliveryFee } = config.pricing;

    let fee = baseDeliveryFee;
    if (distanceKm > baseDeliveryDistanceKm) {
      const extraDistance = distanceKm - baseDeliveryDistanceKm;
      fee += extraDistance * perKmDeliveryRate;
    }

    fee = fee * surgeMultiplier;
    fee = Math.max(minDeliveryFee, Math.min(fee, maxDeliveryFee));

    return Math.round(fee);
  }
}

export const deliveryFeeService = new DeliveryFeeService();
