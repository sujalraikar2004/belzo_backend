/**
 * Standalone Background Worker Process
 */
import { connectDatabase } from '../config/database.js';
import { initRedis } from '../config/redis.js';
import { startBackgroundJobs } from './cronScheduler.js';

async function runWorker() {
  console.log('[Worker] Starting BiteGo background queue worker...');
  await connectDatabase();
  await initRedis();
  startBackgroundJobs(10000);

  process.on('SIGINT', () => {
    console.log('[Worker] Terminating gracefully...');
    process.exit(0);
  });
}

runWorker();
