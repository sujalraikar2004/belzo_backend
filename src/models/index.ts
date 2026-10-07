/**
 * Mongoose Schemas and Models for MongoDB
 */
import mongoose, { Document, Schema } from 'mongoose';
import {
  AdminRole,
  AssignmentStatus,
  DeliveryPartnerStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RefundStatus,
  RestaurantStatus,
  SettlementStatus,
  SupportTicketStatus,
  TicketPriority,
  UserRole,
  VerificationStatus,
} from '../types/index.js';

// 1. User Schema
export interface IUserDocument extends Document {
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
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
    passwordHash: { type: String, required: true },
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
  { timestamps: true }
);

// 2. Restaurant Schema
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
  address: {
    street: string;
    landmark?: string;
    city: string;
    state: string;
    postalCode: string;
  };
  location: {
    type: string;
    coordinates: [number, number];
  };
  operatingHours: {
    open: string;
    close: string;
    daysOpen: number[];
    isClosedToday?: boolean;
  };
  isAvailable: boolean;
  status: RestaurantStatus;
  verificationStatus: VerificationStatus;
  rating: number;
  reviewCount: number;
  commissionPercent: number;
  bankDetails?: {
    accountNumber: string;
    ifscCode: string;
    bankName: string;
    beneficiaryName: string;
  };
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
      landmark: { type: String },
      city: { type: String, required: true, index: true },
      state: { type: String, required: true },
      postalCode: { type: String, required: true },
    },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true }, // [longitude, latitude]
    },
    operatingHours: {
      open: { type: String, default: '09:00' },
      close: { type: String, default: '23:00' },
      daysOpen: { type: [Number], default: [0, 1, 2, 3, 4, 5, 6] },
      isClosedToday: { type: Boolean, default: false },
    },
    isAvailable: { type: Boolean, default: true, index: true },
    status: { type: String, enum: Object.values(RestaurantStatus), default: RestaurantStatus.PENDING_APPROVAL, index: true },
    verificationStatus: { type: String, enum: Object.values(VerificationStatus), default: VerificationStatus.PENDING },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0 },
    commissionPercent: { type: Number, default: 15 },
    bankDetails: {
      accountNumber: String,
      ifscCode: String,
      bankName: String,
      beneficiaryName: String,
    },
  },
  { timestamps: true }
);
RestaurantSchema.index({ location: '2dsphere' });

// 3. Category Schema
const CategorySchema = new Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true, index: true },
    description: { type: String, default: '' },
    image: { type: String, default: '' },
    icon: { type: String },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// 4. Menu Item Schema
const MenuItemSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true },
    description: { type: String, default: '' },
    images: [{ type: String }],
    price: { type: Number, required: true, min: 0 },
    discountPrice: { type: Number, min: 0 },
    taxPercent: { type: Number, default: 5 },
    preparationTimeMinutes: { type: Number, default: 20 },
    isVegetarian: { type: Boolean, default: false },
    spiceLevel: { type: String, enum: ['MILD', 'MEDIUM', 'HOT'], default: 'MEDIUM' },
    isAvailable: { type: Boolean, default: true, index: true },
    isActive: { type: Boolean, default: true, index: true },
    rating: { type: Number, default: 0 },
    orderCount: { type: Number, default: 0 },
    modifiers: [
      {
        name: String,
        options: [{ name: String, price: Number }],
      },
    ],
  },
  { timestamps: true }
);
MenuItemSchema.index({ restaurantId: 1, isAvailable: 1, isActive: 1 });

// 5. Order Schema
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
    deliveryPartnerName: { type: String },
    deliveryPartnerPhone: { type: String },
    items: [
      {
        menuItemId: { type: String, required: true },
        name: { type: String, required: true },
        price: { type: Number, required: true },
        quantity: { type: Number, required: true, min: 1 },
        modifiers: [
          {
            name: String,
            option: String,
            price: Number,
          },
        ],
        subtotal: { type: Number, required: true },
        isVegetarian: Boolean,
      },
    ],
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
    paymentId: { type: String },
    razorpayOrderId: { type: String },
    couponId: { type: Schema.Types.ObjectId, ref: 'Coupon' },
    deliveryOtp: { type: String, required: true },
    deliveryAttempts: { type: Number, default: 0 },
    idempotencyKey: { type: String, index: true },
    notes: { type: String },
    timeline: [
      {
        status: { type: String, enum: Object.values(OrderStatus) },
        timestamp: { type: String },
        actorRole: { type: String },
        actorId: { type: String },
        reason: { type: String },
      },
    ],
    estimatedDeliveryTime: { type: String },
    distanceKm: { type: Number, default: 0 },
    durationMinutes: { type: Number, default: 0 },
  },
  { timestamps: true }
);
OrderSchema.index({ customerId: 1, createdAt: -1 });
OrderSchema.index({ restaurantId: 1, status: 1 });

// 6. Payment Schema
const PaymentSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: { type: String, enum: Object.values(PaymentStatus), default: PaymentStatus.PENDING, index: true },
    method: { type: String, enum: Object.values(PaymentMethod), default: PaymentMethod.RAZORPAY },
    razorpayOrderId: { type: String },
    razorpayPaymentId: { type: String, unique: true, sparse: true },
    razorpaySignature: { type: String },
    failureReason: { type: String },
    refundedAmount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// 7. DeliveryPartner Schema
const DeliveryPartnerSchema = new Schema(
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
    onlineStatus: { type: String, enum: Object.values(DeliveryPartnerStatus), default: DeliveryPartnerStatus.OFFLINE, index: true },
    currentLocation: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], default: [77.5946, 12.9716] }, // default Bengaluru
      heading: Number,
      speed: Number,
      updatedAt: String,
    },
    currentOrderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    rating: { type: Number, default: 5.0 },
    completedDeliveries: { type: Number, default: 0 },
    acceptanceRate: { type: Number, default: 100 },
    cancellationRate: { type: Number, default: 0 },
    totalEarnings: { type: Number, default: 0 },
    currentBalance: { type: Number, default: 0 },
  },
  { timestamps: true }
);
DeliveryPartnerSchema.index({ currentLocation: '2dsphere' });

// 8. Coupon Schema
const CouponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    type: { type: String, enum: ['PERCENTAGE', 'FLAT'], required: true },
    value: { type: Number, required: true, min: 1 },
    maxDiscount: { type: Number },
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
  { timestamps: true }
);

// 9. Review Schema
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
  { timestamps: true }
);

// 10. AuditLog Schema
const AuditLogSchema = new Schema(
  {
    actorId: { type: String, required: true, index: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true, index: true },
    entity: { type: String, required: true, index: true },
    entityId: { type: String, required: true, index: true },
    before: { type: Schema.Types.Mixed },
    after: { type: Schema.Types.Mixed },
    reason: { type: String },
    requestId: { type: String },
    ip: { type: String },
    userAgent: { type: String },
    timestamp: { type: String, required: true },
  },
  { timestamps: true }
);

// Exports
export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export const RestaurantModel = mongoose.models.Restaurant || mongoose.model('Restaurant', RestaurantSchema);
export const CategoryModel = mongoose.models.Category || mongoose.model('Category', CategorySchema);
export const MenuItemModel = mongoose.models.MenuItem || mongoose.model('MenuItem', MenuItemSchema);
export const OrderModel = mongoose.models.Order || mongoose.model('Order', OrderSchema);
export const PaymentModel = mongoose.models.Payment || mongoose.model('Payment', PaymentSchema);
export const DeliveryPartnerModel = mongoose.models.DeliveryPartner || mongoose.model('DeliveryPartner', DeliveryPartnerSchema);
export const CouponModel = mongoose.models.Coupon || mongoose.model('Coupon', CouponSchema);
export const ReviewModel = mongoose.models.Review || mongoose.model('Review', ReviewSchema);
export const AuditLogModel = mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);
