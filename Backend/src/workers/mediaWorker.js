import dotenv from 'dotenv';
dotenv.config();

import { Worker } from 'bullmq';
import { createRedisConnection } from '../config/redis.js';

const connection = createRedisConnection();

const worker = new Worker(
  'pravahchat-tasks',
  async (job) => {
    console.log(`[BullMQ Worker] Processing job "${job.name}" (id: ${job.id})`, job.data);

    switch (job.name) {
      case 'media:cleanup':
        // Placeholder hook for orphaned media cleanup or thumbnail post-processing
        return { cleaned: true, target: job.data?.url || null };
      case 'notification:dispatch':
        return { dispatched: true, userId: job.data?.userId || null };
      case 'audit:log':
        return { loggedAt: new Date().toISOString(), action: job.data?.action };
      default:
        return { status: 'processed', name: job.name };
    }
  },
  {
    connection,
    concurrency: 5,
  }
);

worker.on('ready', () => {
  console.log('[BullMQ Worker] Connected to Redis and listening on queue "pravahchat-tasks"');
});

worker.on('completed', (job) => {
  console.log(`[BullMQ Worker] Job ${job.id} (${job.name}) completed`);
});

worker.on('failed', (job, err) => {
  console.error(`[BullMQ Worker] Job ${job?.id} (${job?.name}) failed:`, err.message);
});

const shutdown = async () => {
  console.log('[BullMQ Worker] Shutting down gracefully...');
  await worker.close();
  await connection.quit().catch(() => {});
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
