import mongoose, { Schema } from 'mongoose';
import { DeliveryPartnerStatus, VerificationStatus } from '../types/index.js';

export interface IDeliveryPartnerDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId;
  name: string;
  phone: string;
  email: string;
  vehicle: { type: 'BIKE' | 'SCOOTER' | 'BICYCLE' | 'CAR'; model: string; registrationNumber: string };
  verificationStatus: VerificationStatus;
  documents?: {
    identityProofUrl?: string;
    drivingLicenseUrl?: string;
    vehicleRegistrationUrl?: string;
    bankProofUrl?: string;
  };
  onboardingCompleted: boolean;
  onlineStatus: DeliveryPartnerStatus;
  currentLocation: {
    type: string;
    coordinates: [number, number];
    heading?: number;
    speed?: number;
    updatedAt?: string;
  };
  currentOrderId?: mongoose.Types.ObjectId;
  rating: number;
  completedDeliveries: number;
  acceptanceRate: number;
  cancellationRate: number;
  totalEarnings: number;
  currentBalance: number;
}

const DeliveryPartnerSchema = new Schema<IDeliveryPartnerDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    name: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, required: true },
    vehicle: {
      type: { type: String, enum: ['BIKE', 'SCOOTER', 'BICYCLE', 'CAR'], default: 'BIKE' },
      model: { type: String, default: 'Standard' },
      registrationNumber: { type: String, default: 'DL-01-AB-1234' },
    },
    verificationStatus: { type: String, enum: Object.values(VerificationStatus), default: VerificationStatus.PENDING },
    documents: {
      identityProofUrl: String,
      drivingLicenseUrl: String,
      vehicleRegistrationUrl: String,
      bankProofUrl: String,
    },
    onboardingCompleted: { type: Boolean, default: false },
    onlineStatus: { type: String, enum: Object.values(DeliveryPartnerStatus), default: DeliveryPartnerStatus.OFFLINE, index: true },
    currentLocation: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], default: [77.5946, 12.9716] },
      heading: Number,
      speed: Number,
      updatedAt: String,
    },
    currentOrderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    rating: { type: Number, default: 5 },
    completedDeliveries: { type: Number, default: 0 },
    acceptanceRate: { type: Number, default: 100 },
    cancellationRate: { type: Number, default: 0 },
    totalEarnings: { type: Number, default: 0 },
    currentBalance: { type: Number, default: 0 },
  },
  { timestamps: true },
);

DeliveryPartnerSchema.index({ currentLocation: '2dsphere' });
export const DeliveryPartnerModel =
  mongoose.models.DeliveryPartner || mongoose.model<IDeliveryPartnerDocument>('DeliveryPartner', DeliveryPartnerSchema);
