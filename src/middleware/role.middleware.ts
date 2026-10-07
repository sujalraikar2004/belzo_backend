/**
 * Role-Based Access Control (RBAC) Role Guard Middleware
 */
import { NextFunction, Request, Response } from 'express';
import { UserRole } from '../types/index.js';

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
