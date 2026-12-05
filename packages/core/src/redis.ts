import Redis from "ioredis";

const g = globalThis as unknown as { __redis?: Redis };

/** Single shared Redis connection (stateless backend: all shared state lives here or in Postgres). */
export function getRedis(): Redis {
  if (!g.__redis) {
    g.__redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", {
      maxRetriesPerRequest: 2,
      lazyConnect: false,
    });
  }
  return g.__redis;
}
