/**
 * Redis Client with In-Memory Resilient Fallback
 */
import Redis from 'ioredis';
import { config } from './env.js';

class InMemoryCache {
  private store = new Map<string, { value: string; expiresAt?: number }>();

  async get(key: string): Promise<string | null> {
    const item = this.store.get(key);
    if (!item) return null;
    if (item.expiresAt && Date.now() > item.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return item.value;
  }

  async set(key: string, value: string, mode?: string, duration?: number): Promise<'OK'> {
    let expiresAt: number | undefined;
    if (mode === 'EX' && duration) {
      expiresAt = Date.now() + duration * 1000;
    } else if (mode === 'PX' && duration) {
      expiresAt = Date.now() + duration;
    }
    this.store.set(key, { value, expiresAt });
    return 'OK';
  }

  async del(key: string): Promise<number> {
    return this.store.delete(key) ? 1 : 0;
  }

  async incr(key: string): Promise<number> {
    const current = await this.get(key);
    const nextVal = current ? parseInt(current, 10) + 1 : 1;
    const expiresAt = this.store.get(key)?.expiresAt;
    this.store.set(key, { value: nextVal.toString(), expiresAt });
    return nextVal;
  }

  async expire(key: string, seconds: number): Promise<number> {
    const item = this.store.get(key);
    if (!item) return 0;
    item.expiresAt = Date.now() + seconds * 1000;
    return 1;
  }

  async flushall(): Promise<'OK'> {
    this.store.clear();
    return 'OK';
  }
}

let redisClient: Redis | null = null;
const memoryFallback = new InMemoryCache();
let usingRedisServer = false;

export async function initRedis(): Promise<void> {
  if (config.redis.url) {
    try {
      redisClient = new Redis(config.redis.url, {
        lazyConnect: true,
        connectTimeout: 2000,
        maxRetriesPerRequest: 1,
      });

      await redisClient.connect();
      usingRedisServer = true;
      console.log('[Redis] Connected to external Redis instance.');
    } catch (err: any) {
      console.warn(`[Redis] External Redis connection failed (${err.message}). Using in-memory cache fallback.`);
      redisClient = null;
      usingRedisServer = false;
    }
  } else {
    console.log('[Redis] No REDIS_URL provided. Using in-memory cache.');
    usingRedisServer = false;
  }
}

export const cache = {
  async get(key: string): Promise<string | null> {
    if (usingRedisServer && redisClient) {
      try {
        return await redisClient.get(key);
      } catch {
        return await memoryFallback.get(key);
      }
    }
    return await memoryFallback.get(key);
  },

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (usingRedisServer && redisClient) {
      try {
        if (ttlSeconds) {
          await redisClient.set(key, value, 'EX', ttlSeconds);
        } else {
          await redisClient.set(key, value);
        }
        return;
      } catch {
        // fallback
      }
    }
    await memoryFallback.set(key, value, ttlSeconds ? 'EX' : undefined, ttlSeconds);
  },

  async del(key: string): Promise<void> {
    if (usingRedisServer && redisClient) {
      try {
        await redisClient.del(key);
        return;
      } catch {
        // fallback
      }
    }
    await memoryFallback.del(key);
  },

  async incr(key: string): Promise<number> {
    if (usingRedisServer && redisClient) {
      try {
        return await redisClient.incr(key);
      } catch {
        // fallback
      }
    }
    return await memoryFallback.incr(key);
  },

  isRealRedis(): boolean {
    return usingRedisServer;
  },
};

export async function disconnectRedis(): Promise<void> {
  if (redisClient) {
    await redisClient.quit();
  }
}
