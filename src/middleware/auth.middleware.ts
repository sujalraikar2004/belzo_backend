/**
 * Authentication Middleware
 * Validates JWT access token from Authorization header or httpOnly cookies.
 */
import { NextFunction, Request, Response } from 'express';
import { authService } from '../services/auth.service.js';
import { db } from '../repositories/dataStore.js';
import { AuthenticatedUser } from '../types/index.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let token: string | undefined;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7);
  } else if (req.cookies && req.cookies.accessToken) {
    token = req.cookies.accessToken;
  }

  if (!token) {
    res.status(401).json({
      success: false,
      message: 'Authentication required. No token provided.',
      code: 'UNAUTHORIZED',
    });
    return;
  }

  try {
    const payload = authService.verifyAccessToken(token);
    const userRecord = db.users.get(payload.id);

    if (!userRecord || !userRecord.isActive) {
      res.status(401).json({
        success: false,
        message: 'User account not found or deactivated',
        code: 'USER_INACTIVE',
      });
      return;
    }

    req.user = authService.toAuthUser(userRecord);
    next();
  } catch (err: any) {
    res.status(401).json({
      success: false,
      message: 'Invalid or expired access token',
      code: 'TOKEN_EXPIRED',
    });
  }
}

/**
 * Optional Authentication Middleware
 * Attaches user if valid token exists, but does not block if not authenticated
 */
export function optionalAuthMiddleware(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let token: string | undefined;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7);
  }

  if (token) {
    try {
      const payload = authService.verifyAccessToken(token);
      const userRecord = db.users.get(payload.id);
      if (userRecord && userRecord.isActive) {
        req.user = authService.toAuthUser(userRecord);
      }
    } catch {
      // Ignore invalid token for optional auth
    }
  }

  next();
}
