/**
 * Razorpay Integration Client and Signature Verifier
 */
import crypto from 'crypto';
import axios from 'axios';
import { config } from './env.js';

export interface RazorpayOrderOptions {
  amount: number; // in paise (e.g. 50000 = ₹500.00)
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}

export interface RazorpayOrderResponse {
  id: string;
  entity: string;
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt: string;
  status: string;
  created_at: number;
}

export class RazorpayClient {
  private keyId: string;
  private keySecret: string;
  private webhookSecret: string;

  constructor() {
    this.keyId = config.razorpay.keyId;
    this.keySecret = config.razorpay.keySecret;
    this.webhookSecret = config.razorpay.webhookSecret;
  }

  getKeyId(): string {
    return this.keyId;
  }

  async createOrder(options: RazorpayOrderOptions): Promise<RazorpayOrderResponse> {
    if (!this.keyId || !this.keySecret) throw new Error('Razorpay credentials are not configured');
    try {
      const response = await axios.post<RazorpayOrderResponse>('https://api.razorpay.com/v1/orders', {
        amount: options.amount,
        currency: options.currency || 'INR',
        receipt: options.receipt,
        notes: options.notes,
      }, { auth: { username: this.keyId, password: this.keySecret }, timeout: 10000 });
      return response.data;
    } catch (error: any) {
      const message = error?.response?.data?.error?.description || error?.message || 'Razorpay order creation failed';
      throw new Error(message);
    }
  }

  verifyPaymentSignature(orderId: string, paymentId: string, signature: string): boolean {
    if (!orderId || !paymentId || !signature) return false;
    
    if (!this.keySecret || !/^[a-f0-9]{64}$/i.test(signature)) return false;

    const generatedSignature = crypto
      .createHmac('sha256', this.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    return crypto.timingSafeEqual(Buffer.from(generatedSignature, 'hex'), Buffer.from(signature, 'hex'));
  }

  verifyWebhookSignature(payload: string, signature: string): boolean {
    if (!this.webhookSecret || !payload || !signature) return false;
    if (!/^[a-f0-9]{64}$/i.test(signature)) return false;

    const generatedSignature = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(payload)
      .digest('hex');

    return crypto.timingSafeEqual(Buffer.from(generatedSignature, 'hex'), Buffer.from(signature, 'hex'));
  }

  async issueRefund(paymentId: string, amountPaise: number, notes?: Record<string, string>) {
    const { data } = await axios.post(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`, { amount: amountPaise, notes }, { auth: { username: this.keyId, password: this.keySecret }, timeout: 10000 });
    return data;
  }

  async fetchPayment(paymentId: string) {
    const { data } = await axios.get(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, { auth: { username: this.keyId, password: this.keySecret }, timeout: 10000 });
    return data;
  }
}

export const razorpay = new RazorpayClient();
