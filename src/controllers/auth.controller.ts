/**
 * Authentication Controller
 * Supports role-specific onboarding and login for Customer, Restaurant, Delivery Partner, and Admin.
 */
import { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service.js';
import { db } from '../repositories/dataStore.js';

export class AuthController {
  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.registerUser(req.body);
      
      res.cookie('accessToken', result.tokens.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 15 * 60 * 1000,
      });

      res.status(201).json({
        success: true,
        message: 'Account registered successfully',
        data: result,
      });
    } catch (error: any) {
      next(error);
    }
  }

  async registerCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.registerCustomer(req.body);
      res.status(201).json({
        success: true,
        message: 'Customer account registered successfully',
        data: result,
      });
    } catch (error: any) {
      next(error);
    }
  }

  async registerRestaurant(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.registerRestaurantOwner(req.body);
      res.status(201).json({
        success: true,
        message: 'Restaurant partner registered successfully! Pending approval from admin.',
        data: result,
      });
    } catch (error: any) {
      next(error);
    }
  }

  async registerDelivery(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.registerDeliveryPartner(req.body);
      res.status(201).json({
        success: true,
        message: 'Delivery partner registered successfully! Pending document verification.',
        data: result,
      });
    } catch (error: any) {
      next(error);
    }
  }

  async registerAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.registerAdmin(req.body);
      res.status(201).json({
        success: true,
        message: 'Admin account created successfully',
        data: result,
      });
    } catch (error: any) {
      next(error);
    }
  }

  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email, password, role } = req.body;
      const result = await authService.login(email, password, role);

      res.cookie('accessToken', result.tokens.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 15 * 60 * 1000,
      });

      res.status(200).json({
        success: true,
        message: 'Logged in successfully',
        data: result,
      });
    } catch (error: any) {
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
    res.status(200).json({
      success: true,
      data: authService.sanitizeUser(user),
    });
  }
}

export const authController = new AuthController();
