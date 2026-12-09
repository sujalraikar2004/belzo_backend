/**
 * Centralized Global Error Handler Middleware
 */
import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const requestId = req.requestId || 'unknown';
  const status = err instanceof ZodError ? 400 : err.status || err.statusCode || 500;
  const message = err instanceof ZodError ? err.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ') : err.message || 'Internal Server Error';
  const code = err.code || (status === 500 ? 'INTERNAL_SERVER_ERROR' : 'BAD_REQUEST');

  console.error(`[Error] [${requestId}] ${req.method} ${req.originalUrl} - ${status} ${message}`);
  if (status === 500 && process.env.NODE_ENV !== 'production') {
    console.error(err.stack);
  }

  res.status(status).json({
    success: false,
    message,
    code,
    requestId,
    errors: err.errors || undefined,
  });
}
