/**
 * Zod Request Validation Schemas
 */
import { z } from 'zod';
import { AdminRole, PaymentMethod, TicketPriority, UserRole } from '../types/index.js';

export const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  phone: z.string().min(10, 'Phone must be at least 10 digits'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.nativeEnum(UserRole).optional(),
  adminRole: z.nativeEnum(AdminRole).optional(),
});

export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(10, 'Refresh token is required'),
});

export const createOrderSchema = z.object({
  restaurantId: z.string().min(1, 'Restaurant ID is required'),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1, 'Menu item ID is required'),
        quantity: z.number().int().min(1, 'Quantity must be at least 1'),
        modifiers: z
          .array(
            z.object({
              name: z.string(),
              option: z.string(),
            })
          )
          .optional(),
      })
    )
    .min(1, 'At least one item is required'),
  deliveryAddress: z.object({
    street: z.string().min(3, 'Street address is required'),
    city: z.string().min(2, 'City is required'),
    state: z.string().min(2, 'State is required'),
    postalCode: z.string().min(4, 'Postal code is required'),
    landmark: z.string().optional(),
    location: z.object({
      type: z.literal('Point'),
      coordinates: z.tuple([z.number(), z.number()]), // [lng, lat]
    }),
  }),
  couponCode: z.string().optional(),
  paymentMethod: z.nativeEnum(PaymentMethod),
  notes: z.string().max(250).optional(),
  idempotencyKey: z.string().optional(),
});

export const verifyPaymentSchema = z.object({
  orderId: z.string().min(1, 'Order ID is required'),
  razorpayOrderId: z.string().min(1, 'Razorpay Order ID is required'),
  razorpayPaymentId: z.string().min(1, 'Razorpay Payment ID is required'),
  razorpaySignature: z.string().min(1, 'Razorpay Signature is required'),
});

export const deliveryLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().optional(),
  heading: z.number().optional(),
  speed: z.number().optional(),
  orderId: z.string().optional(),
});

export const completeDeliverySchema = z.object({
  otp: z.string().length(6, 'Delivery OTP must be exactly 6 digits'),
});

export const createReviewSchema = z.object({
  orderId: z.string().min(1, 'Order ID is required'),
  restaurantId: z.string().min(1, 'Restaurant ID is required'),
  rating: z.number().min(1).max(5),
  comment: z.string().min(3, 'Comment must be at least 3 characters'),
  images: z.array(z.string()).optional(),
});

export const createSupportTicketSchema = z.object({
  subject: z.string().min(5, 'Subject is required'),
  category: z.string().min(2, 'Category is required'),
  priority: z.nativeEnum(TicketPriority).optional(),
  message: z.string().min(10, 'Initial message must be at least 10 characters'),
  orderId: z.string().optional(),
});
