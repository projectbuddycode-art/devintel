import type { HealthPingResult } from "@devintel/types";

export function runHealthPing(workerId: string, now: Date = new Date()): HealthPingResult {
  return {
    ok: true,
    workerId,
    checkedAt: now.toISOString(),
  };
}
