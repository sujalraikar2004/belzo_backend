/**
 * BiteGo Backend Server Entry Point
 * Mounts Express API routes, Socket.IO, background jobs, database, and Vite dev middleware.
 */
import http from 'http';
import { connectDatabase, disconnectDatabase } from './src/config/database.js';
import { config } from './src/config/env.js';
import { disconnectRedis, initRedis } from './src/config/redis.js';
import { initSocketServer } from './src/config/socket.js';
import { startBackgroundJobs, stopBackgroundJobs } from './src/jobs/cronScheduler.js';
import { createApp } from './src/app.js';
import { initializeRepository, flushRepository } from './src/repositories/persistence.js';

async function bootstrap() {
  const app = createApp();
  const server = http.createServer(app);

  // Initialize Socket.IO
  initSocketServer(server);

  // Connect Database & Cache
  await connectDatabase();
  await initRedis();

  await initializeRepository();

  // Mount Vite middleware in development so UI and API run on port 3000
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Production static file serving
    const express = await import('express');
    const path = await import('path');
    app.use(express.default.static(path.resolve(process.cwd(), 'dist')));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/health') || req.path.startsWith('/ready')) {
        return next();
      }
      res.sendFile(path.resolve(process.cwd(), 'dist', 'index.html'));
    });
  }

  const PORT = config.port;
  server.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`[Server] Port ${PORT} is already in use. Stop the existing Belzo backend or start this process with another PORT.`);
    } else {
      console.error('[Server] HTTP listener failed:', error.message);
    }
    process.exitCode = 1;
    process.exit(1);
  });
  server.listen(PORT, '0.0.0.0', () => {
    startBackgroundJobs(15000);
    console.log(`=======================================================`);
    console.log(` 🚀 BiteGo Production Central Backend is RUNNING!      `);
    console.log(` 📡 Base URL: http://0.0.0.0:${PORT}                    `);
    console.log(` 🩺 Health:   http://0.0.0.0:${PORT}/health             `);
    console.log(` 📖 Docs:     http://0.0.0.0:${PORT}/api/v1/docs        `);
    console.log(` ⚡ Socket:   ws://0.0.0.0:${PORT}/socket.io           `);
    console.log(`=======================================================`);
  });

  // Graceful Shutdown
  const shutdown = async (signal: string) => {
    console.log(`\n[Server] Received ${signal}. Commencing graceful shutdown...`);
    stopBackgroundJobs();
    server.close(async () => {
      await flushRepository();
      await disconnectDatabase();
      await disconnectRedis();
      console.log('[Server] Graceful shutdown complete.');
      process.exit(0);
    });

    // Force exit after 5 seconds if hanging
    setTimeout(() => {
      console.error('[Server] Forced exit after timeout');
      process.exit(1);
    }, 5000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
