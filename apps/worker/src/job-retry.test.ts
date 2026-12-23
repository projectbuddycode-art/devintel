import { describe, expect, it } from "vitest";
import { backoffDelayMs, planJobRetry } from "./job-retry";

describe("job retry", () => {
  it("requeues until the attempt cap", () => {
    expect(planJobRetry(1, 5)).toEqual({ outcome: "retry", attempts: 1, delayMs: 1_000 });
    expect(planJobRetry(4, 5).outcome).toBe("retry");
    expect(planJobRetry(5, 5)).toEqual({ outcome: "fail", attempts: 5, delayMs: 0 });
  });

  it("caps backoff at one minute", () => {
    expect(backoffDelayMs(1)).toBe(1_000);
    expect(backoffDelayMs(10)).toBe(60_000);
  });
});
