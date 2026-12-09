import mongoose, { Schema } from 'mongoose';
import { OrderStatus, PaymentMethod, PaymentStatus } from '../types/index.js';

const OrderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    customerName: { type: String, required: true },
    customerPhone: { type: String, required: true },
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    restaurantName: { type: String, required: true },
    restaurantPhone: { type: String, required: true },
    deliveryPartnerId: { type: Schema.Types.ObjectId, ref: 'DeliveryPartner', index: true },
    deliveryPartnerName: String,
    deliveryPartnerPhone: String,
    items: [{
      menuItemId: { type: String, required: true },
      name: { type: String, required: true },
      price: { type: Number, required: true },
      quantity: { type: Number, required: true, min: 1 },
      modifiers: [{ name: String, option: String, price: Number }],
      subtotal: { type: Number, required: true },
      isVegetarian: Boolean,
    }],
    pricing: {
      itemsSubtotal: { type: Number, required: true },
      modifierTotal: { type: Number, default: 0 },
      discount: { type: Number, default: 0 },
      couponDiscount: { type: Number, default: 0 },
      tax: { type: Number, required: true },
      deliveryFee: { type: Number, required: true },
      platformFee: { type: Number, required: true },
      restaurantCharges: { type: Number, default: 0 },
      total: { type: Number, required: true },
      currency: { type: String, default: 'INR' },
    },
    deliveryAddress: {
      street: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      postalCode: { type: String, required: true },
      landmark: String,
      location: {
        type: { type: String, enum: ['Point'], default: 'Point' },
        coordinates: { type: [Number], required: true },
      },
    },
    pickupLocation: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    status: { type: String, enum: Object.values(OrderStatus), default: OrderStatus.CREATED, index: true },
    paymentStatus: { type: String, enum: Object.values(PaymentStatus), default: PaymentStatus.PENDING, index: true },
    paymentMethod: { type: String, enum: Object.values(PaymentMethod), default: PaymentMethod.RAZORPAY },
    paymentId: String,
    razorpayOrderId: String,
    couponId: { type: Schema.Types.ObjectId, ref: 'Coupon' },
    deliveryOtp: { type: String, required: true },
    deliveryAttempts: { type: Number, default: 0 },
    idempotencyKey: { type: String, index: true },
    notes: String,
    timeline: [{ status: { type: String, enum: Object.values(OrderStatus) }, timestamp: String, actorRole: String, actorId: String, reason: String }],
    estimatedDeliveryTime: String,
    distanceKm: { type: Number, default: 0 },
    durationMinutes: { type: Number, default: 0 },
  },
  { timestamps: true },
);

OrderSchema.index({ customerId: 1, createdAt: -1 });
OrderSchema.index({ restaurantId: 1, status: 1 });
export const OrderModel = mongoose.models.Order || mongoose.model('Order', OrderSchema);
