/**
 * Authentication Controller
 * Supports role-specific onboarding and login for Customer, Restaurant, Delivery Partner, and Admin.
 */
import { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service.js';
import { db } from '../repositories/dataStore.js';
import { storage } from '../config/cloudinary.js';

export class AuthController {
  async uploadKycDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const file = (req as Request & { file?: Express.Multer.File }).file;
      if (!file) {
        res.status(400).json({ success: false, code: 'DOCUMENT_REQUIRED', message: 'A document file is required' });
        return;
      }
      const result = await storage.uploadFile(file.buffer, `kyc/${req.user!.id}`, file.originalname, file.mimetype);
      res.status(201).json({ success: true, data: { url: result.url, publicId: result.publicId, bytes: result.bytes, format: result.format } });
    } catch (error) { next(error); }
  }

  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.requestOtp({
        purpose: 'REGISTER',
        ...req.body,
        role: req.body.role || 'CUSTOMER',
      });
      res.status(201).json({
        success: true,
        message: 'Verification codes sent to your email and phone',
        data: result,
      });
    } catch (error: any) {
      next(error);
    }
  }

  async registerCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.requestOtp({ purpose: 'REGISTER', ...req.body, role: 'CUSTOMER' });
      res.status(201).json({
        success: true,
        message: 'Verification codes sent to your email and phone',
        data: result,
      });
    } catch (error: any) {
      next(error);
    }
  }

  async registerRestaurant(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.requestOtp({ purpose: 'REGISTER', ...req.body, role: 'RESTAURANT_OWNER' });
      res.status(201).json({
        success: true,
        message: 'Verification OTPs sent to your email and WhatsApp',
        data: result,
      });
    } catch (error: any) {
      next(error);
    }
  }

  async registerDelivery(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.requestOtp({ purpose: 'REGISTER', ...req.body, role: 'DELIVERY_PARTNER' });
      res.status(201).json({
        success: true,
        message: 'Verification OTPs sent to your email and WhatsApp',
        data: result,
      });
    } catch (error: any) {
      next(error);
    }
  }

  async registerAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.requestOtp({ purpose: 'REGISTER', ...req.body, role: 'ADMIN' });
      res.status(201).json({
        success: true,
        message: 'Verification OTPs sent to your email and WhatsApp',
        data: result,
      });
    } catch (error: any) {
      next(error);
    }
  }

  async completeRestaurantOnboarding(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const user = db.users.get(req.user!.id);
        if (!user) {
          res.status(404).json({ success: false, message: 'User not found' });
          return;
        }
        const restaurant = await authService.completeRestaurantOnboarding(user, req.body);
        res.status(200).json({
          success: true,
          message: 'Restaurant onboarding submitted and is pending admin verification',
          data: { restaurant, user: authService.sanitizeUser(user) },
        });
      } catch (error) {
        next(error);
      }
    }

  async completeDeliveryOnboarding(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const user = db.users.get(req.user!.id);
        if (!user) {
          res.status(404).json({ success: false, message: 'User not found' });
          return;
        }
        const deliveryPartner = await authService.completeDeliveryOnboarding(user, req.body);
        res.status(200).json({
          success: true,
          message: 'Delivery onboarding submitted and is pending admin verification',
          data: { deliveryPartner, user: authService.sanitizeUser(user) },
        });
      } catch (error) {
        next(error);
    }
  }

  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.requestOtp({
        purpose: 'LOGIN',
        phone: req.body.phone,
        role: req.body.role,
      });
      res.status(200).json({
        success: true,
        message: 'Login OTP sent to your phone',
        data: result,
      });
    } catch (error: any) {
      next(error);
    }
  }

  async verifyOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const result = await authService.verifyOtp(req.body.challengeId, req.body.emailOtp, req.body.phoneOtp);
        res.cookie('accessToken', result.tokens.accessToken, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: 15 * 60 * 1000,
        });
        res.status(200).json({ success: true, message: 'Verification completed', data: result });
      } catch (error) {
        next(error);
    }
  }

  async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { refreshToken } = req.body;
      const result = await authService.refreshToken(refreshToken);

      res.status(200).json({
        success: true,
        message: 'Token refreshed',
        data: result,
      });
    } catch (error: any) {
      next(error);
    }
  }

  async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.user?.id) {
        await authService.logout(req.user.id);
      }
      res.clearCookie('accessToken');
      res.status(200).json({
        success: true,
        message: 'Logged out successfully',
      });
    } catch (error: any) {
      next(error);
    }
  }

  async me(req: Request, res: Response): Promise<void> {
    const user = db.users.get(req.user!.id);
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }
    // In development, OTP login may temporarily switch the portal role for
    // a shared test account. Keep /me consistent with the role in the token.
    const sessionUser = req.user!.role !== user.role
      ? { ...user, role: req.user!.role, adminRole: req.user!.adminRole || user.adminRole }
      : user;
    res.status(200).json({
      success: true,
      data: {
        ...authService.sanitizeUser(sessionUser),
        restaurant: user.restaurantId ? db.restaurants.get(user.restaurantId) : null,
        deliveryPartner: user.deliveryPartnerId ? db.deliveryPartners.get(user.deliveryPartnerId) : Array.from(db.deliveryPartners.values()).find((partner) => partner.userId === user.id) || null,
      },
    });
  }
}

export const authController = new AuthController();
