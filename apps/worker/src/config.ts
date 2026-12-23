import { z } from "zod";

const workerEnvSchema = z.object({
  WORKER_ID: z.string().trim().min(1).default("devintel-worker"),
  WORKER_POLL_INTERVAL_MS: z.coerce.number().int().positive().max(60_000).default(5_000),
  WORKER_MAX_ATTEMPTS: z.coerce.number().int().positive().max(20).default(5),
  REDIS_URL: z.string().trim().optional(),
});

export type WorkerConfig = {
  workerId: string;
  pollIntervalMs: number;
  maxAttempts: number;
  redisUrl: string | null;
};

export function readRedisUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const value = env.REDIS_URL?.trim();
  return value && value.length > 0 ? value : null;
}

export function readWorkerConfig(env: NodeJS.ProcessEnv = process.env): WorkerConfig {
  const parsed = workerEnvSchema.parse({
    WORKER_ID: env.WORKER_ID,
    WORKER_POLL_INTERVAL_MS: env.WORKER_POLL_INTERVAL_MS,
    WORKER_MAX_ATTEMPTS: env.WORKER_MAX_ATTEMPTS,
    REDIS_URL: env.REDIS_URL,
  });

  return {
    workerId: parsed.WORKER_ID,
    pollIntervalMs: parsed.WORKER_POLL_INTERVAL_MS,
    maxAttempts: parsed.WORKER_MAX_ATTEMPTS,
    redisUrl: parsed.REDIS_URL && parsed.REDIS_URL.length > 0 ? parsed.REDIS_URL : null,
  };
}
