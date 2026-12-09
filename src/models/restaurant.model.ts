import mongoose, { Document, Schema } from 'mongoose';
import { RestaurantStatus, VerificationStatus } from '../types/index.js';

export interface IRestaurantDocument extends Document {
  name: string;
  slug: string;
  description: string;
  ownerId: mongoose.Types.ObjectId;
  phone: string;
  email: string;
  logo: string;
  coverImage: string;
  cuisine: string[];
  categoryIds: mongoose.Types.ObjectId[];
  address: { street: string; landmark?: string; city: string; state: string; postalCode: string };
  location: { type: string; coordinates: [number, number] };
  operatingHours: { open: string; close: string; daysOpen: number[]; isClosedToday?: boolean };
  isAvailable: boolean;
  status: RestaurantStatus;
  verificationStatus: VerificationStatus;
  rating: number;
  reviewCount: number;
  commissionPercent: number;
  documents?: {
    businessLicenseUrl?: string;
    foodLicenseUrl?: string;
    ownerIdentityUrl?: string;
    bankProofUrl?: string;
  };
  onboardingCompleted: boolean;
  bankDetails?: { accountNumber: string; ifscCode: string; bankName: string; beneficiaryName: string };
}

const RestaurantSchema = new Schema<IRestaurantDocument>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, index: true },
    description: { type: String, default: '' },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    phone: { type: String, required: true },
    email: { type: String, required: true },
    logo: { type: String, default: '' },
    coverImage: { type: String, default: '' },
    cuisine: [{ type: String }],
    categoryIds: [{ type: Schema.Types.ObjectId, ref: 'Category' }],
    address: {
      street: { type: String, required: true },
      landmark: String,
      city: { type: String, required: true, index: true },
      state: { type: String, required: true },
      postalCode: { type: String, required: true },
    },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    operatingHours: {
      open: { type: String, default: '09:00' },
      close: { type: String, default: '23:00' },
      daysOpen: { type: [Number], default: [0, 1, 2, 3, 4, 5, 6] },
      isClosedToday: Boolean,
    },
    isAvailable: { type: Boolean, default: true, index: true },
    status: { type: String, enum: Object.values(RestaurantStatus), default: RestaurantStatus.PENDING_APPROVAL, index: true },
    verificationStatus: { type: String, enum: Object.values(VerificationStatus), default: VerificationStatus.PENDING },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0 },
    commissionPercent: { type: Number, default: 15 },
    documents: {
      businessLicenseUrl: String,
      foodLicenseUrl: String,
      ownerIdentityUrl: String,
      bankProofUrl: String,
    },
    onboardingCompleted: { type: Boolean, default: false },
    bankDetails: {
      accountNumber: String,
      ifscCode: String,
      bankName: String,
      beneficiaryName: String,
    },
  },
  { timestamps: true },
);

RestaurantSchema.index({ location: '2dsphere' });
export const RestaurantModel =
  mongoose.models.Restaurant || mongoose.model<IRestaurantDocument>('Restaurant', RestaurantSchema);
