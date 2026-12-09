/**
 * Email Service - Transactional Templates & Sender
 */
import { config } from '../config/env.js';
import { OrderRecord } from '../repositories/dataStore.js';
import nodemailer from 'nodemailer';

const emailTransporter = nodemailer.createTransport({
  host: config.smtp.host,
  port: config.smtp.port,
  secure: config.smtp.port === 465,
  auth: {
    user: config.smtp.user,
    pass: config.smtp.pass,
  },
});

export class EmailService {
  async sendEmail(to: string, subject: string, htmlContent: string): Promise<boolean> {
    try {
      const result = await emailTransporter.sendMail({
        from: config.smtp.from,
        to,
        subject,
        html: htmlContent,
      });

      console.log(`[Email] Sent ${result.messageId} to ${to}`);
      return true;
    } catch (error) {
      console.error(`[Email] Failed to send "${subject}" to ${to}:`, error);
      return false;
    }
  }

  async sendLoginOtp(to: string, otp: string): Promise<boolean> {
    return this.sendEmail(
      to,
      'Your BiteGo verification code',
      `<p>Your BiteGo verification code is <strong>${otp}</strong>. It expires in 10 minutes.</p>`,
    );
  }

  async sendWhatsAppFallbackOtp(to: string, otp: string): Promise<boolean> {
    return this.sendEmail(
      to,
      'Your BiteGo WhatsApp verification code (development fallback)',
      `<p>WhatsApp delivery was unavailable in the development environment.</p><p>Your WhatsApp verification code is <strong>${otp}</strong>. Enter it in the WhatsApp OTP field. It expires in 10 minutes.</p>`,
    );
  }

  async sendWelcomeEmail(to: string, name: string): Promise<boolean> {
    const subject = 'Welcome to BiteGo! Delicious food at your doorstep';
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #111;">
        <h1 style="color: #ea580c;">Welcome to BiteGo, ${name}!</h1>
        <p>We're thrilled to have you. Explore the best restaurants in your city, track your food live, and enjoy lightning fast delivery.</p>
        <p>Happy eating!<br/>Team BiteGo</p>
      </div>
    `;
    return this.sendEmail(to, subject, html);
  }

  async sendOrderConfirmation(to: string, order: OrderRecord): Promise<boolean> {
    const subject = `Order Confirmed: ${order.orderNumber}`;
    const itemsList = order.items
      .map((item) => `<li>${item.quantity}x ${item.name} - ₹${item.subtotal}</li>`)
      .join('');

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #111;">
        <h2 style="color: #ea580c;">Order Received: ${order.orderNumber}</h2>
        <p>Thank you for ordering from <strong>${order.restaurantName}</strong>.</p>
        <h3>Order Items:</h3>
        <ul>${itemsList}</ul>
        <p><strong>Total Paid:</strong> ₹${order.pricing.total}</p>
        <p><strong>Delivery Address:</strong> ${order.deliveryAddress.street}, ${order.deliveryAddress.city}</p>
        <p>Your delivery verification OTP is: <strong>${order.deliveryOtp}</strong> (share this with the delivery partner upon arrival).</p>
      </div>
    `;
    return this.sendEmail(to, subject, html);
  }

  async sendRefundConfirmation(to: string, orderNumber: string, amount: number): Promise<boolean> {
    const subject = `Refund Processed for Order ${orderNumber}`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #16a34a;">Refund Initiated</h2>
        <p>A refund of <strong>₹${amount}</strong> has been issued for order ${orderNumber}.</p>
        <p>It will reflect in your original payment method in 3-5 business days.</p>
      </div>
    `;
    return this.sendEmail(to, subject, html);
  }
}

export const emailService = new EmailService();
