/**
 * Role-Based Access Control (RBAC) Role Guard Middleware
 */
import { NextFunction, Request, Response } from 'express';
import { RestaurantStatus, UserRole, VerificationStatus } from '../types/index.js';
import { db } from '../repositories/dataStore.js';

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: `Forbidden. Role ${req.user.role} does not have access to this resource.`,
        code: 'FORBIDDEN_ROLE',
      });
      return;
    }

    next();
  };
}

export function requireVerifiedPartner(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Authentication required', code: 'UNAUTHORIZED' });
    return;
  }

  if (req.user.role === UserRole.RESTAURANT_OWNER || req.user.role === UserRole.RESTAURANT_STAFF) {
    const restaurant = req.user.restaurantId ? db.restaurants.get(req.user.restaurantId) : undefined;
    if (!restaurant || restaurant.status !== RestaurantStatus.ACTIVE || restaurant.verificationStatus !== VerificationStatus.VERIFIED) {
      res.status(403).json({
        success: false,
        message: 'Complete onboarding and wait for admin approval before using restaurant operations',
        code: 'PARTNER_NOT_VERIFIED',
      });
      return;
    }
  }

  if (req.user.role === UserRole.DELIVERY_PARTNER) {
    const partner = req.user.deliveryPartnerId ? db.deliveryPartners.get(req.user.deliveryPartnerId) : undefined;
    if (!partner || !partner.onboardingCompleted || partner.verificationStatus !== VerificationStatus.VERIFIED) {
      res.status(403).json({
        success: false,
        message: 'Complete onboarding and wait for admin approval before accepting delivery operations',
        code: 'PARTNER_NOT_VERIFIED',
      });
      return;
    }
  }

  next();
}
