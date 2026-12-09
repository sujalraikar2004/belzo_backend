/**
 * Strict Order State Machine Transitions and Authorization Rules
 */
import { OrderStatus, UserRole } from '../types/index.js';

export interface TransitionRule {
  allowedRoles: UserRole[];
  requiresReason?: boolean;
}

export const ORDER_STATE_TRANSITIONS: Record<OrderStatus, Partial<Record<OrderStatus, TransitionRule>>> = {
  [OrderStatus.CREATED]: {
    [OrderStatus.PAYMENT_PENDING]: { allowedRoles: [UserRole.CUSTOMER, UserRole.ADMIN] },
    [OrderStatus.PAYMENT_CONFIRMED]: { allowedRoles: [UserRole.ADMIN] }, // system / webhook
    [OrderStatus.CUSTOMER_CANCELLED]: { allowedRoles: [UserRole.CUSTOMER, UserRole.ADMIN] },
    [OrderStatus.ORDER_FAILED]: { allowedRoles: [UserRole.ADMIN] },
  },
  [OrderStatus.PAYMENT_PENDING]: {
    [OrderStatus.PAYMENT_CONFIRMED]: { allowedRoles: [UserRole.ADMIN, UserRole.CUSTOMER] },
    [OrderStatus.PAYMENT_FAILED]: { allowedRoles: [UserRole.ADMIN, UserRole.CUSTOMER] },
    [OrderStatus.CUSTOMER_CANCELLED]: { allowedRoles: [UserRole.CUSTOMER, UserRole.ADMIN] },
    [OrderStatus.ORDER_FAILED]: { allowedRoles: [UserRole.ADMIN] },
  },
  [OrderStatus.PAYMENT_CONFIRMED]: {
    [OrderStatus.RESTAURANT_PENDING]: { allowedRoles: [UserRole.ADMIN] },
    [OrderStatus.RESTAURANT_ACCEPTED]: { allowedRoles: [UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF, UserRole.ADMIN] },
    [OrderStatus.RESTAURANT_REJECTED]: { allowedRoles: [UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF, UserRole.ADMIN], requiresReason: true },
    [OrderStatus.CUSTOMER_CANCELLED]: { allowedRoles: [UserRole.CUSTOMER, UserRole.ADMIN], requiresReason: true },
  },
  [OrderStatus.RESTAURANT_PENDING]: {
    [OrderStatus.RESTAURANT_ACCEPTED]: { allowedRoles: [UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF, UserRole.ADMIN] },
    [OrderStatus.RESTAURANT_REJECTED]: { allowedRoles: [UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF, UserRole.ADMIN], requiresReason: true },
    [OrderStatus.CUSTOMER_CANCELLED]: { allowedRoles: [UserRole.CUSTOMER, UserRole.ADMIN], requiresReason: true },
  },
  [OrderStatus.RESTAURANT_ACCEPTED]: {
    [OrderStatus.PREPARING]: { allowedRoles: [UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF, UserRole.ADMIN] },
    [OrderStatus.RESTAURANT_CANCELLED]: { allowedRoles: [UserRole.RESTAURANT_OWNER, UserRole.ADMIN], requiresReason: true },
  },
  [OrderStatus.PREPARING]: {
    [OrderStatus.READY_FOR_PICKUP]: { allowedRoles: [UserRole.RESTAURANT_OWNER, UserRole.RESTAURANT_STAFF, UserRole.ADMIN] },
    [OrderStatus.RESTAURANT_CANCELLED]: { allowedRoles: [UserRole.RESTAURANT_OWNER, UserRole.ADMIN], requiresReason: true },
  },
  [OrderStatus.READY_FOR_PICKUP]: {
    [OrderStatus.DELIVERY_PARTNER_ASSIGNED]: { allowedRoles: [UserRole.ADMIN] },
    [OrderStatus.PARTNER_ACCEPTED]: { allowedRoles: [UserRole.DELIVERY_PARTNER, UserRole.ADMIN] },
    [OrderStatus.ORDER_PICKED_UP]: { allowedRoles: [UserRole.DELIVERY_PARTNER, UserRole.ADMIN] },
  },
  [OrderStatus.DELIVERY_PARTNER_ASSIGNED]: {
    [OrderStatus.PARTNER_ACCEPTED]: { allowedRoles: [UserRole.DELIVERY_PARTNER, UserRole.ADMIN] },
    [OrderStatus.DELIVERY_CANCELLED]: { allowedRoles: [UserRole.ADMIN], requiresReason: true },
    [OrderStatus.READY_FOR_PICKUP]: { allowedRoles: [UserRole.ADMIN] }, // unassign / re-dispatch
  },
  [OrderStatus.PARTNER_ACCEPTED]: {
    [OrderStatus.PARTNER_REACHED_RESTAURANT]: { allowedRoles: [UserRole.DELIVERY_PARTNER, UserRole.ADMIN] },
    [OrderStatus.DELIVERY_CANCELLED]: { allowedRoles: [UserRole.ADMIN, UserRole.DELIVERY_PARTNER], requiresReason: true },
  },
  [OrderStatus.PARTNER_REACHED_RESTAURANT]: {
    [OrderStatus.ORDER_PICKED_UP]: { allowedRoles: [UserRole.DELIVERY_PARTNER, UserRole.ADMIN] },
    [OrderStatus.DELIVERY_CANCELLED]: { allowedRoles: [UserRole.ADMIN], requiresReason: true },
  },
  [OrderStatus.ORDER_PICKED_UP]: {
    [OrderStatus.OUT_FOR_DELIVERY]: { allowedRoles: [UserRole.DELIVERY_PARTNER, UserRole.ADMIN] },
  },
  [OrderStatus.OUT_FOR_DELIVERY]: {
    [OrderStatus.DELIVERED]: { allowedRoles: [UserRole.DELIVERY_PARTNER, UserRole.ADMIN] },
    [OrderStatus.DELIVERY_CANCELLED]: { allowedRoles: [UserRole.DELIVERY_PARTNER, UserRole.ADMIN], requiresReason: true },
    [OrderStatus.ORDER_FAILED]: { allowedRoles: [UserRole.ADMIN], requiresReason: true },
  },
  [OrderStatus.DELIVERED]: {
    [OrderStatus.COMPLETED]: { allowedRoles: [UserRole.ADMIN] }, // automatically or via admin settlement
    [OrderStatus.REFUNDED]: { allowedRoles: [UserRole.ADMIN], requiresReason: true },
  },
  [OrderStatus.COMPLETED]: {
    [OrderStatus.REFUNDED]: { allowedRoles: [UserRole.ADMIN], requiresReason: true },
  },
  // Failure / Terminal states can transition to REFUNDED if paid
  [OrderStatus.PAYMENT_FAILED]: {},
  [OrderStatus.RESTAURANT_REJECTED]: {
    [OrderStatus.REFUNDED]: { allowedRoles: [UserRole.ADMIN] },
  },
  [OrderStatus.CUSTOMER_CANCELLED]: {
    [OrderStatus.REFUNDED]: { allowedRoles: [UserRole.ADMIN] },
  },
  [OrderStatus.RESTAURANT_CANCELLED]: {
    [OrderStatus.REFUNDED]: { allowedRoles: [UserRole.ADMIN] },
  },
  [OrderStatus.DELIVERY_CANCELLED]: {
    [OrderStatus.READY_FOR_PICKUP]: { allowedRoles: [UserRole.ADMIN] }, // reassign
    [OrderStatus.REFUNDED]: { allowedRoles: [UserRole.ADMIN] },
  },
  [OrderStatus.ORDER_FAILED]: {
    [OrderStatus.REFUNDED]: { allowedRoles: [UserRole.ADMIN] },
  },
  [OrderStatus.REFUNDED]: {},
};

export function canTransitionOrder(
  fromState: OrderStatus,
  toState: OrderStatus,
  role: UserRole
): { allowed: boolean; reason?: string } {
  const allowedTransitions = ORDER_STATE_TRANSITIONS[fromState];
  if (!allowedTransitions || !allowedTransitions[toState]) {
    return {
      allowed: false,
      reason: `Illegal state transition from ${fromState} to ${toState}`,
    };
  }

  const rule = allowedTransitions[toState];
  if (!rule.allowedRoles.includes(role)) {
    return {
      allowed: false,
      reason: `Role ${role} is not authorized to transition order from ${fromState} to ${toState}`,
    };
  }

  return { allowed: true };
}
