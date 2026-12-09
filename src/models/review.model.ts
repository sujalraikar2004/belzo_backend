import mongoose, { Schema } from 'mongoose';

const ReviewSchema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    customerName: { type: String, required: true },
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true },
    images: [{ type: String }],
    status: { type: String, enum: ['ACTIVE', 'FLAGGED', 'HIDDEN'], default: 'ACTIVE' },
  },
  { timestamps: true },
);

export const ReviewModel = mongoose.models.Review || mongoose.model('Review', ReviewSchema);
