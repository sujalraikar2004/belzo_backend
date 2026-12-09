import mongoose, { Schema } from 'mongoose';

const CouponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    type: { type: String, enum: ['PERCENTAGE', 'FLAT'], required: true },
    value: { type: Number, required: true, min: 1 },
    maxDiscount: Number,
    minimumOrder: { type: Number, default: 0 },
    restaurantIds: [{ type: Schema.Types.ObjectId, ref: 'Restaurant' }],
    categoryIds: [{ type: Schema.Types.ObjectId, ref: 'Category' }],
    usageLimit: { type: Number, default: 1000 },
    usedCount: { type: Number, default: 0 },
    perUserLimit: { type: Number, default: 1 },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);

export const CouponModel = mongoose.models.Coupon || mongoose.model('Coupon', CouponSchema);
