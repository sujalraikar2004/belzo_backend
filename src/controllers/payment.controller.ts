/**
 * Payment Controller
 */
import { Request, Response, NextFunction } from 'express';
import { paymentService } from '../services/payment.service.js';
import { db } from '../repositories/dataStore.js';

export class PaymentController {
  async createOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { orderId } = req.body;
      const result = await paymentService.createRazorpayOrder(orderId, req.user!.id);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async verifyPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const order = db.orders.get(req.body.orderId);
      if (!order || order.customerId !== req.user!.id) {
        res.status(403).json({ success: false, message: 'You cannot verify payment for this order' });
        return;
      }
      const result = await paymentService.verifyPayment(req.body);
      res.status(200).json({ success: true, message: 'Payment verified successfully', data: result });
    } catch (error) {
      next(error);
    }
  }

  async handleWebhook(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const signature = req.headers['x-razorpay-signature'] as string;
      const rawBody = (req as Request & { rawBody?: string }).rawBody || JSON.stringify(req.body);
      const result = await paymentService.handleWebhook(rawBody, signature, req.body);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}

export const paymentController = new PaymentController();
