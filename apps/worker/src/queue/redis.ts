import type { ConnectionOptions } from "bullmq";

export function redisConnection(redisUrl: string): ConnectionOptions {
  const parsed = new URL(redisUrl);
  const username = parsed.username ? decodeURIComponent(parsed.username) : "";
  const password = parsed.password ? decodeURIComponent(parsed.password) : "";
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 6379),
    ...(username.length > 0 ? { username } : {}),
    ...(password.length > 0 ? { password } : {}),
    ...(parsed.protocol === "rediss:" ? { tls: {} } : {}),
  };
}
