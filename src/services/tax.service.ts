/**
 * Tax Service - Centralized GST / Sales Tax Engine
 */
import { config } from '../config/env.js';

export class TaxService {
  /**
   * Calculates GST / tax amount on subtotal
   */
  calculateTax(amount: number, taxRate: number = config.pricing.taxRate): number {
    return Math.round(amount * taxRate * 100) / 100;
  }
}

export const taxService = new TaxService();
