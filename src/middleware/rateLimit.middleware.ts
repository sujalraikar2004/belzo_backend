/**
 * Redis-Backed Rate Limiting Middleware
 */
import { NextFunction, Request, Response } from 'express';
import { cache } from '../config/redis.js';

export function rateLimiter(options: {
  windowSeconds: number;
  maxRequests: number;
  keyPrefix?: string;
}) {
  const { windowSeconds, maxRequests, keyPrefix = 'rl' } = options;

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';
    const identifier = req.user?.id || ip;
    const key = `${keyPrefix}:${identifier}`;

    try {
      const current = await cache.incr(key);
      if (current === 1) {
        // First hit, set TTL
        await cache.set(key, '1', windowSeconds);
      }

      res.setHeader('X-RateLimit-Limit', maxRequests);
      res.setHeader('X-RateLimit-Remaining', Math.max(0, maxRequests - current));

      if (current > maxRequests) {
        res.status(429).json({
          success: false,
          message: 'Too many requests. Please slow down and try again later.',
          code: 'RATE_LIMIT_EXCEEDED',
        });
        return;
      }

      next();
    } catch {
      // In case of cache failure, do not block API operations
      next();
    }
  };
}
