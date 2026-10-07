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
        // Allow mobile apps, curl, Postman (no origin) or configured origins
        if (!origin || config.cors.allowedOrigins.includes(origin) || origin.startsWith('http://localhost')) {
          callback(null, true);
        } else {
          callback(null, true); // Dev convenience
        }
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-request-id', 'x-razorpay-signature'],
    })
  );

  // 3. Request parsing & utilities
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(cookieParser());
  app.use(compression());
  app.use(requestIdMiddleware);

  // 4. API Routes
  app.use(apiRouter);

  // 5. Centralized Error Handling
  app.use(errorHandler);

  return app;
}
