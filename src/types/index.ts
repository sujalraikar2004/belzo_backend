/**
 * BiteGo Food Delivery Ecosystem - Common Domain Types and Enums
 */

export enum UserRole {
  CUSTOMER = 'CUSTOMER',
  RESTAURANT_OWNER = 'RESTAURANT_OWNER',
  RESTAURANT_STAFF = 'RESTAURANT_STAFF',
  DELIVERY_PARTNER = 'DELIVERY_PARTNER',
  ADMIN = 'ADMIN',
}

export enum AdminRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  OPERATIONS_ADMIN = 'OPERATIONS_ADMIN',
  FINANCE_ADMIN = 'FINANCE_ADMIN',
  SUPPORT_ADMIN = 'SUPPORT_ADMIN',
  RESTAURANT_ADMIN = 'RESTAURANT_ADMIN',
  ANALYST = 'ANALYST',
}

export type Permission =
  | 'dashboard.view'
  | 'orders.view'
  | 'orders.update'
  | 'orders.cancel'
  | 'restaurants.view'
  | 'restaurants.create'
  | 'restaurants.update'
  | 'restaurants.approve'
  | 'restaurants.reject'
  | 'restaurants.suspend'
  | 'delivery.view'
  | 'delivery.assign'
  | 'delivery.update'
  | 'customers.view'
  | 'customers.update'
  | 'customers.suspend'
  | 'catalog.view'
  | 'catalog.create'
  | 'catalog.update'
  | 'catalog.delete'
  | 'payments.view'
  | 'refunds.view'
  | 'refunds.process'
  | 'settlements.view'
  | 'settlements.process'
  | 'analytics.view'
  | 'analytics.export'
  | 'reviews.view'
  | 'reviews.moderate'
  | 'support.view'
  | 'support.manage'
  | 'notifications.view'
  | 'notifications.create'
  | 'admins.view'
  | 'admins.manage'
  | 'roles.view'
  | 'roles.manage'
  | 'settings.view'
  | 'settings.manage'
  | 'delivery-regions.manage'
  | 'audit.view';

export enum OrderStatus {
  CREATED = 'CREATED',
  PAYMENT_PENDING = 'PAYMENT_PENDING',
  PAYMENT_CONFIRMED = 'PAYMENT_CONFIRMED',
  RESTAURANT_PENDING = 'RESTAURANT_PENDING',
  RESTAURANT_ACCEPTED = 'RESTAURANT_ACCEPTED',
  PREPARING = 'PREPARING',
  READY_FOR_PICKUP = 'READY_FOR_PICKUP',
  DELIVERY_PARTNER_ASSIGNED = 'DELIVERY_PARTNER_ASSIGNED',
  PARTNER_ACCEPTED = 'PARTNER_ACCEPTED',
  PARTNER_REACHED_RESTAURANT = 'PARTNER_REACHED_RESTAURANT',
  ORDER_PICKED_UP = 'ORDER_PICKED_UP',
  OUT_FOR_DELIVERY = 'OUT_FOR_DELIVERY',
  DELIVERED = 'DELIVERED',
  COMPLETED = 'COMPLETED',
  // Failure / Terminal states
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  RESTAURANT_REJECTED = 'RESTAURANT_REJECTED',
  CUSTOMER_CANCELLED = 'CUSTOMER_CANCELLED',
  RESTAURANT_CANCELLED = 'RESTAURANT_CANCELLED',
  DELIVERY_CANCELLED = 'DELIVERY_CANCELLED',
  ORDER_FAILED = 'ORDER_FAILED',
  REFUNDED = 'REFUNDED',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  CAPTURED = 'CAPTURED',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
  PARTIALLY_REFUNDED = 'PARTIALLY_REFUNDED',
}

export enum PaymentMethod {
  RAZORPAY = 'RAZORPAY',
  CASH_ON_DELIVERY = 'CASH_ON_DELIVERY',
  WALLET = 'WALLET',
}

export enum RestaurantStatus {
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
  SUSPENDED = 'SUSPENDED',
  REJECTED = 'REJECTED',
}

export enum VerificationStatus {
  PENDING = 'PENDING',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
}

export enum DeliveryPartnerStatus {
  OFFLINE = 'OFFLINE',
  ONLINE = 'ONLINE',
  BUSY = 'BUSY',
  SUSPENDED = 'SUSPENDED',
}

export enum AssignmentStatus {
  OFFERED = 'OFFERED',
  ACCEPTED = 'ACCEPTED',
  DECLINED = 'DECLINED',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
}

export enum RefundStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  REJECTED = 'REJECTED',
}

export enum SupportTicketStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  WAITING = 'WAITING',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
}

export enum TicketPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

export enum SettlementStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  PAID = 'PAID',
  FAILED = 'FAILED',
}

export interface GeoLocation {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
}

export interface Address {
  id?: string;
  street: string;
  landmark?: string;
  city: string;
  state: string;
  postalCode: string;
  location: GeoLocation;
  addressType: 'HOME' | 'WORK' | 'OTHER';
}

export interface OrderItemModifier {
  name: string;
  option: string;
  price: number;
}

export interface OrderItemSnapshot {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  modifiers: OrderItemModifier[];
  subtotal: number;
  isVegetarian?: boolean;
}

export interface PricingBreakdown {
  itemsSubtotal: number;
  modifierTotal: number;
  discount: number;
  couponDiscount: number;
  tax: number;
  deliveryFee: number;
  platformFee: number;
  restaurantCharges: number;
  total: number;
  currency: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  phone?: string;
  role: UserRole;
  adminRole?: AdminRole;
  permissions?: Permission[];
  restaurantId?: string;
  deliveryPartnerId?: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  code?: string;
  errors?: any[];
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
    hasNext?: boolean;
    hasPrevious?: boolean;
  };
}
