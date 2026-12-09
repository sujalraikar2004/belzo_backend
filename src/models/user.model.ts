import mongoose, { Document, Schema } from 'mongoose';
import { AdminRole, UserRole } from '../types/index.js';

export interface IUserDocument extends Document {
  name: string;
  email: string;
  phone: string;
  passwordHash?: string;
  role: UserRole;
  adminRole?: AdminRole;
  avatar?: string;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  isActive: boolean;
  restaurantId?: string;
  deliveryPartnerId?: string;
  refreshToken?: string;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUserDocument>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    phone: { type: String, required: true, unique: true, trim: true, index: true },
    passwordHash: { type: String },
    role: { type: String, enum: Object.values(UserRole), default: UserRole.CUSTOMER, index: true },
    adminRole: { type: String, enum: Object.values(AdminRole) },
    avatar: { type: String },
    isEmailVerified: { type: Boolean, default: false },
    isPhoneVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant' },
    deliveryPartnerId: { type: Schema.Types.ObjectId, ref: 'DeliveryPartner' },
    refreshToken: { type: String },
  },
  { timestamps: true },
);

export const UserModel = mongoose.models.User || mongoose.model<IUserDocument>('User', UserSchema);
