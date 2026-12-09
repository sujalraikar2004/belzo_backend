/**
 * Express Application Configuration
 */
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Express } from 'express';
import helmet from 'helmet';
import { config } from './config/env.js';
import { errorHandler } from './middleware/error.middleware.js';
import { requestIdMiddleware } from './middleware/requestId.middleware.js';
import apiRouter from './routes/index.js';
import { flushRepository } from './repositories/persistence.js';
import path from 'node:path';

function isPrivateDevelopmentOrigin(origin: string): boolean {
  if (config.isProduction) return false;

  try {
    const url = new URL(origin);
    if (!['http:', 'https:'].includes(url.protocol)) return false;
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return true;

    const octets = url.hostname.split('.').map(Number);
    if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
      return false;
    }

    return (
      octets[0] === 10 ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
      (octets[0] === 192 && octets[1] === 168)
    );
  } catch {
    return false;
  }
}

export function createApp(): Express {
  const app = express();

  // 1. Security Headers
  app.use(
    helmet({
      contentSecurityPolicy: false, // Allows Vite preview and inline development scripts
      crossOriginEmbedderPolicy: false,
    })
  );

  // 2. CORS configuration
  app.use(
    cors({
      origin: (origin, callback) => {
        // Native mobile apps, curl, and Postman do not send a browser Origin header.
        if (!origin || config.cors.allowedOrigins.includes(origin) || isPrivateDevelopmentOrigin(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`CORS origin not allowed: ${origin}`));
        }
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-request-id', 'x-razorpay-signature'],
    })
  );

  // 3. Request parsing & utilities
  app.use(express.json({
    limit: '15mb',
    verify: (req, _res, buffer) => {
      (req as unknown as Request & { rawBody?: string }).rawBody = buffer.toString('utf8');
    },
  }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(cookieParser());
  app.use(compression());
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads'), { maxAge: '1h', index: false }));
  app.use(requestIdMiddleware);

  // 4. API Routes
  app.use((req, res, next) => {
    const json = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 400) return json(body);
      void flushRepository().then(() => { json(body); }).catch(next);
      return res;
    };
    next();
  });
  app.use(apiRouter);

  // 5. Centralized Error Handling
  app.use(errorHandler);

  return app;
}
