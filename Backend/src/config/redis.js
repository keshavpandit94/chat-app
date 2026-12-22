import Redis from 'ioredis';

const redisUrl = process.env.REDIS_URL;
const redisHost = process.env.REDIS_HOST || '127.0.0.1';
const redisPort = parseInt(process.env.REDIS_PORT || '6379', 10);
const redisPassword = process.env.REDIS_PASSWORD || undefined;

// BullMQ requires maxRetriesPerRequest: null
export const createRedisConnection = () => {
  const options = {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    lazyConnect: true,
    retryStrategy: (times) => {
      if (times > 5) return null;
      return Math.min(times * 250, 2000);
    },
  };

  const client = redisUrl
    ? new Redis(redisUrl, options)
    : new Redis({ host: redisHost, port: redisPort, password: redisPassword, ...options });

  client.on('error', () => {});
  return client;
};
