import { Queue } from 'bullmq';
import { createRedisConnection } from '../config/redis.js';

let taskQueue = null;
let queueConnection = null;

export const getTaskQueue = () => {
  if (!process.env.REDIS_URL && !process.env.REDIS_HOST) {
    return null;
  }

  if (!taskQueue) {
    try {
      queueConnection = createRedisConnection();
      taskQueue = new Queue('pravahchat-tasks', { connection: queueConnection });
    } catch {
      return null;
    }
  }
  return taskQueue;
};

export const enqueueBackgroundJob = async (jobName, payload = {}) => {
  try {
    const queue = getTaskQueue();
    if (!queue) return null;
    return await queue.add(jobName, payload, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: true,
      removeOnFail: 50,
    });
  } catch {
    return null;
  }
};
