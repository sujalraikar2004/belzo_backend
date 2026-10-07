/**
 * Database Connection & Lifecycle Manager
 */
import mongoose from 'mongoose';
import { config } from './env.js';

let isConnected = false;
let isInMemoryFallback = false;

export async function connectDatabase(): Promise<void> {
  if (isConnected) {
    return;
  }

  try {
    mongoose.set('strictQuery', true);
    // Connect with a short serverSelectionTimeoutMS so if mongo is not running locally it falls back gracefully
    await mongoose.connect(config.mongodb.uri, {
      dbName: config.mongodb.dbName,
      serverSelectionTimeoutMS: 2000,
    });
    isConnected = true;
    isInMemoryFallback = false;
    console.log(`[Database] Successfully connected to MongoDB at ${config.mongodb.uri}`);
  } catch (error: any) {
    console.warn(`[Database] MongoDB connection failed (${error.message}). Operating in resilient storage mode with data repository.`);
    isConnected = true;
    isInMemoryFallback = true;
  }

  mongoose.connection.on('error', (err) => {
    console.error('[Database] MongoDB connection error:', err);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[Database] MongoDB disconnected');
    isConnected = false;
  });
}

export async function disconnectDatabase(): Promise<void> {
  if (isConnected && !isInMemoryFallback) {
    await mongoose.disconnect();
  }
  isConnected = false;
  console.log('[Database] Database connection closed.');
}

export function isDbConnected(): boolean {
  return isConnected;
}

export function isUsingFallback(): boolean {
  return isInMemoryFallback;
}
