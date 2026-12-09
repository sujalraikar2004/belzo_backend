import mongoose, { Schema } from 'mongoose';
import { PaymentMethod, PaymentStatus } from '../types/index.js';

const PaymentSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: { type: String, enum: Object.values(PaymentStatus), default: PaymentStatus.PENDING, index: true },
    method: { type: String, enum: Object.values(PaymentMethod), default: PaymentMethod.RAZORPAY },
    razorpayOrderId: String,
    razorpayPaymentId: { type: String, unique: true, sparse: true },
    razorpaySignature: String,
    failureReason: String,
    refundedAmount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const PaymentModel = mongoose.models.Payment || mongoose.model('Payment', PaymentSchema);
