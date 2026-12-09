/**
 * Resilient In-Memory & Distributed Data Repository
 * Acts as high-performance store and persistent repository for all BiteGo entities.
 */
import { v4 as uuidv4 } from 'uuid';
import {
  AdminRole,
  AssignmentStatus,
  DeliveryPartnerStatus,
  OrderItemSnapshot,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PricingBreakdown,
  RefundStatus,
  RestaurantStatus,
  SettlementStatus,
  SupportTicketStatus,
  TicketPriority,
  UserRole,
  VerificationStatus,
} from '../types/index.js';

export interface UserRecord {
  _id: string;
  id: string;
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
  createdAt: string;
  updatedAt: string;
}

export interface RestaurantRecord {
  _id: string;
  id: string;
  name: string;
  slug: string;
  description: string;
  ownerId: string;
  phone: string;
  email: string;
  logo: string;
  coverImage: string;
  cuisine: string[];
  categoryIds: string[];
  address: {
    street: string;
    landmark?: string;
    city: string;
    state: string;
    postalCode: string;
  };
  location: {
    type: 'Point';
    coordinates: [number, number]; // [lng, lat]
  };
  operatingHours: {
    open: string; // e.g. "09:00"
    close: string; // e.g. "23:00"
    daysOpen: number[]; // 0-6 (Sun-Sat)
    isClosedToday?: boolean;
  };
  isAvailable: boolean; // Restaurant pause toggle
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
  bankDetails?: {
    accountNumber: string;
    ifscCode: string;
    bankName: string;
    beneficiaryName: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface MenuItemRecord {
  _id: string;
  id: string;
  restaurantId: string;
  categoryId: string;
  name: string;
  slug: string;
  description: string;
  images: string[];
  price: number;
  discountPrice?: number;
  taxPercent: number;
  preparationTimeMinutes: number;
  isVegetarian: boolean;
  spiceLevel?: 'MILD' | 'MEDIUM' | 'HOT';
  isAvailable: boolean;
  isActive: boolean;
  rating: number;
  orderCount: number;
  modifiers?: {
    name: string;
    options: { name: string; price: number }[];
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface CategoryRecord {
  restaurantId?: string;
  _id: string;
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string;
  icon?: string;
  status: 'ACTIVE' | 'INACTIVE';
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CartRecord {
  _id: string;
  id: string;
  customerId: string;
  restaurantId: string;
  items: {
    menuItemId: string;
    name: string;
    price: number;
    quantity: number;
    modifiers: { name: string; option: string; price: number }[];
  }[];
  couponCode?: string;
  notes?: string;
  updatedAt: string;
}

export interface OrderRecord {
  _id: string;
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  restaurantId: string;
  restaurantName: string;
  restaurantPhone: string;
  deliveryPartnerId?: string;
  deliveryPartnerName?: string;
  deliveryPartnerPhone?: string;
  items: OrderItemSnapshot[];
  pricing: PricingBreakdown;
  deliveryAddress: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    landmark?: string;
    location: {
      type: 'Point';
      coordinates: [number, number];
    };
  };
  pickupLocation: {
    type: 'Point';
    coordinates: [number, number];
  };
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  paymentId?: string;
  razorpayOrderId?: string;
  couponId?: string;
  deliveryOtp: string;
  deliveryAttempts: number;
  idempotencyKey?: string;
  notes?: string;
  timeline: {
    status: OrderStatus;
    timestamp: string;
    actorRole: UserRole;
    actorId: string;
    reason?: string;
  }[];
  estimatedDeliveryTime?: string;
  distanceKm: number;
  durationMinutes: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  _id: string;
  id: string;
  orderId: string;
  customerId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  method: PaymentMethod;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  failureReason?: string;
  refundedAmount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface RefundRecord {
  _id: string;
  id: string;
  orderId: string;
  paymentId: string;
  customerId: string;
  amount: number;
  reason: string;
  status: RefundStatus;
  processedByAdminId?: string;
  razorpayRefundId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryPartnerRecord {
  _id: string;
  id: string;
  userId: string;
  name: string;
  phone: string;
  email: string;
  vehicle: {
    type: 'BIKE' | 'SCOOTER' | 'BICYCLE' | 'CAR';
    model: string;
    registrationNumber: string;
  };
  verificationStatus: VerificationStatus;
  documents?: {
    identityProofUrl?: string;
    drivingLicenseUrl?: string;
    vehicleRegistrationUrl?: string;
    bankProofUrl?: string;
    selfieUrl?: string;
  };
  onboardingCompleted: boolean;
  onlineStatus: DeliveryPartnerStatus;
  currentLocation: {
    type: 'Point';
    coordinates: [number, number];
    heading?: number;
    speed?: number;
    updatedAt: string;
  };
  currentOrderId?: string;
  rating: number;
  completedDeliveries: number;
  acceptanceRate: number;
  cancellationRate: number;
  totalEarnings: number;
  currentBalance: number;
  bankDetails?: {
    accountNumber: string;
    ifscCode: string;
    bankName: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryAssignmentRecord {
  _id: string;
  id: string;
  orderId: string;
  deliveryPartnerId: string;
  status: AssignmentStatus;
  offeredAt: string;
  expiresAt: string;
  acceptedAt?: string;
  declinedAt?: string;
  cancelledAt?: string;
  earningsEstimate: number;
  distanceKm: number;
}

export interface DeliveryLocationRecord {
  _id: string;
  id: string;
  deliveryPartnerId: string;
  orderId?: string;
  location: {
    type: 'Point';
    coordinates: [number, number];
  };
  accuracy?: number;
  heading?: number;
  speed?: number;
  timestamp: string;
}

export interface CouponRecord {
  _id: string;
  id: string;
  code: string;
  type: 'PERCENTAGE' | 'FLAT';
  value: number; // e.g. 20 for 20% or 100 for ₹100
  maxDiscount?: number;
  minimumOrder: number;
  restaurantIds?: string[];
  categoryIds?: string[];
  usageLimit: number;
  usedCount: number;
  perUserLimit: number;
  startDate: string;
  endDate: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewRecord {
  response?: { merchantName: string; text: string; respondedAt: string };
  _id: string;
  id: string;
  customerId: string;
  customerName: string;
  restaurantId: string;
  orderId: string;
  rating: number;
  comment: string;
  images?: string[];
  status: 'ACTIVE' | 'FLAGGED' | 'HIDDEN';
  createdAt: string;
  updatedAt: string;
}

export interface NotificationRecord {
  _id: string;
  id: string;
  recipientId: string;
  role?: UserRole;
  type: string;
  title: string;
  message: string;
  data?: any;
  isRead: boolean;
  createdAt: string;
}

export interface SupportTicketRecord {
  _id: string;
  id: string;
  ticketNumber: string;
  createdBy: string;
  creatorName: string;
  userType: UserRole;
  orderId?: string;
  category: string;
  priority: TicketPriority;
  subject: string;
  status: SupportTicketStatus;
  assignedAdminId?: string;
  messages: {
    id: string;
    senderId: string;
    senderRole: UserRole;
    senderName: string;
    text: string;
    attachments?: string[];
    createdAt: string;
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface SettlementRecord {
  _id: string;
  id: string;
  entityType: 'RESTAURANT' | 'DELIVERY_PARTNER';
  entityId: string;
  entityName: string;
  periodStart: string;
  periodEnd: string;
  grossSales: number;
  commissionAmount: number;
  deliveryFees: number;
  refundsDeducted: number;
  adjustments: number;
  netPayout: number;
  status: SettlementStatus;
  orderIds: string[];
  paidAt?: string;
  transactionRef?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  _id: string;
  id: string;
  actorId: string;
  actorRole: UserRole | string;
  action: string;
  entity: string;
  entityId: string;
  before?: any;
  after?: any;
  reason?: string;
  requestId?: string;
  ip?: string;
  userAgent?: string;
  timestamp: string;
}

export interface IdempotencyRecord {
  _id: string;
  key: string;
  statusCode: number;
  responseBody: any;
  createdAt: string;
}

export interface ChatMessageRecord {
  _id: string;
  id: string;
  orderId: string;
  senderId: string;
  senderRole: UserRole;
  senderName: string;
  messageText: string;
  isFlagged: boolean;
  isDeleted: boolean;
  readBy: string[];
  createdAt: string;
}

export class DataStore {
  users: Map<string, UserRecord> = new Map();
  restaurants: Map<string, RestaurantRecord> = new Map();
  menuItems: Map<string, MenuItemRecord> = new Map();
  categories: Map<string, CategoryRecord> = new Map();
  carts: Map<string, CartRecord> = new Map();
  orders: Map<string, OrderRecord> = new Map();
  payments: Map<string, PaymentRecord> = new Map();
  refunds: Map<string, RefundRecord> = new Map();
  deliveryPartners: Map<string, DeliveryPartnerRecord> = new Map();
  deliveryAssignments: Map<string, DeliveryAssignmentRecord> = new Map();
  deliveryLocations: Map<string, DeliveryLocationRecord> = new Map();
  coupons: Map<string, CouponRecord> = new Map();
  reviews: Map<string, ReviewRecord> = new Map();
  notifications: Map<string, NotificationRecord> = new Map();
  supportTickets: Map<string, SupportTicketRecord> = new Map();
  settlements: Map<string, SettlementRecord> = new Map();
  auditLogs: Map<string, AuditLogRecord> = new Map();
  idempotencyRecords: Map<string, IdempotencyRecord> = new Map();
  chatMessages: Map<string, ChatMessageRecord> = new Map();
  deliveryRegions: Map<string, {
    id: 'active';
    type: 'Feature';
    geometry: { type: 'Polygon'; coordinates: [number, number][][] };
    updatedAt: string;
    updatedBy: string;
  }> = new Map();

  generateId(): string {
    return uuidv4();
  }

  clearAll(): void {
    this.users.clear();
    this.restaurants.clear();
    this.menuItems.clear();
    this.categories.clear();
    this.carts.clear();
    this.orders.clear();
    this.payments.clear();
    this.refunds.clear();
    this.deliveryPartners.clear();
    this.deliveryAssignments.clear();
    this.deliveryLocations.clear();
    this.coupons.clear();
    this.reviews.clear();
    this.notifications.clear();
    this.supportTickets.clear();
    this.settlements.clear();
    this.auditLogs.clear();
    this.idempotencyRecords.clear();
    this.chatMessages.clear();
  }
}

export const db = new DataStore();
