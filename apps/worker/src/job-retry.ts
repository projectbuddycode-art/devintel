export const DEFAULT_JOB_MAX_ATTEMPTS = 5;

export type JobRetryPlan =
  | { outcome: "retry"; attempts: number; delayMs: number }
  | { outcome: "fail"; attempts: number; delayMs: 0 };

export function backoffDelayMs(attempts: number): number {
  const exponent = Math.max(0, attempts - 1);
  return Math.min(60_000, 1_000 * 2 ** exponent);
}

export function planJobRetry(
  attempts: number,
  maxAttempts: number = DEFAULT_JOB_MAX_ATTEMPTS,
): JobRetryPlan {
  if (attempts < maxAttempts) {
    return {
      outcome: "retry",
      attempts,
      delayMs: backoffDelayMs(attempts),
    };
  }
  return {
    outcome: "fail",
    attempts,
    delayMs: 0,
  };
}
