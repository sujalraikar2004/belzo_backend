/**
 * Permission Guard Middleware
 * Enforces fine-grained permissions for Admin, Restaurant, and Delivery endpoints.
 */
import { NextFunction, Request, Response } from 'express';
import { Permission, UserRole } from '../types/index.js';

export function requirePermission(...requiredPermissions: Permission[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    const userPermissions = req.user.permissions || [];
    const hasPermission = requiredPermissions.every((perm) =>
      userPermissions.includes(perm)
    );

    if (!hasPermission) {
      res.status(403).json({
        success: false,
        message: `Forbidden. Missing required permissions: ${requiredPermissions.join(', ')}`,
        code: 'FORBIDDEN_PERMISSION',
      });
      return;
    }

    next();
  };
}
