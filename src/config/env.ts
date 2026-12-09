/**
 * Centralized Application Configuration & Environment Variable Validator
 */
import dotenv from 'dotenv';
dotenv.config();

export interface AppConfig {
  env: string;
  isProduction: boolean;
  port: number;
  appUrl: string;
  mongodb: {
    uri: string;
    dbName: string;
  };
  redis: {
    url?: string;
  };
  jwt: {
    accessSecret: string;
    refreshSecret: string;
    accessExpiresIn: string;
    refreshExpiresIn: string;
  };
  razorpay: {
    keyId: string;
    keySecret: string;
    webhookSecret: string;
  };
  cloudinary: {
    cloudName: string;
    apiKey: string;
    apiSecret: string;
  };
  smtp: {
    host: string;
    port: number;
    user: string;
    pass: string;
    from: string;
  };
  fast2sms: {
    apiKey: string;
    messageId: string;
    phoneNumberId: string;
    endpoint: string;
  };
  cors: {
    allowedOrigins: string[];
  };
  routing: {
    osrmBaseUrl: string;
    googleMapsApiKey?: string;
  };
  pricing: {
    platformFee: number;
    taxRate: number; // e.g. 0.05 for 5% GST
    baseDeliveryFee: number;
    baseDeliveryDistanceKm: number;
    perKmDeliveryRate: number;
    defaultCommissionPercent: number;
    minDeliveryFee: number;
    maxDeliveryFee: number;
  };
}

export const config: AppConfig = {
  env: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: parseInt(process.env.PORT || '3000', 10),
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  mongodb: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/bitego',
    dbName: process.env.MONGODB_DB_NAME || 'bitego',
  },
  redis: {
    url: process.env.REDIS_URL,
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'bitego_dev_access_secret_token_123456',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'bitego_dev_refresh_secret_token_abcdef',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  },
  cloudinary: {
    cloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    apiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
    apiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
  },
  smtp: {
    host: 'smtp.gmail.com',
    port: 587,
    user: process.env.EMAIL_USER || '',
    pass: process.env.EMAIL_PASSWORD || '',
    from: process.env.EMAIL_USER || '',
  },
  fast2sms: {
    apiKey: process.env.FAST2SMS_API_KEY || '',
    messageId: process.env.FAST2SMS_MESSAGE_ID || '',
    phoneNumberId: process.env.FAST2SMS_PHONE_NUMBER_ID || '',
    endpoint: process.env.FAST2SMS_ENDPOINT || 'https://www.fast2sms.com/dev/whatsapp',
  },
  cors: {
    allowedOrigins: [
      // The hosted checkout page is served by the API itself. Keep APP_URL in
      // the allowlist so its browser-side verification request is accepted.
      process.env.APP_URL || 'http://localhost:3000',
      process.env.FRONTEND_CUSTOMER_URL || 'http://localhost:3001',
      process.env.FRONTEND_RESTAURANT_URL || 'http://localhost:3002',
      process.env.FRONTEND_DELIVERY_URL || 'http://localhost:3003',
      process.env.FRONTEND_ADMIN_URL || 'http://localhost:3004',
      process.env.MOBILE_CUSTOMER_URL || 'http://192.168.1.12:8081',
      'http://192.168.1.12',
      'http://192.168.1.12:19000',
      'http://192.168.1.12:19006',
      'http://localhost:3000',
      // Default LAN address used by the Expo customer app during development.
      'http://192.168.1.10:3000',
      ...(process.env.CORS_ALLOWED_ORIGINS || '')
        .split(',')
        .map((origin) => origin.trim().replace(/\/$/, ''))
        .filter(Boolean),
    ],
  },
  routing: {
    osrmBaseUrl: process.env.OSRM_BASE_URL || 'https://router.project-osrm.org',
    googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY,
  },
  pricing: {
    platformFee: 10, // ₹10 INR platform fee
    taxRate: 0.05, // 5% GST
    baseDeliveryFee: 30, // ₹30 base fee for first 3 km
    baseDeliveryDistanceKm: 3,
    perKmDeliveryRate: 12, // ₹12 per km thereafter
    defaultCommissionPercent: 15, // 15% restaurant commission
    minDeliveryFee: 25,
    maxDeliveryFee: 150,
  },
};
