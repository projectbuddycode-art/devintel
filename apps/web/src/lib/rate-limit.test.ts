import { afterEach, describe, expect, it } from "vitest";
import { consumeRateLimit, resetRateLimitForTests } from "./rate-limit";

afterEach(() => {
  resetRateLimitForTests();
});

describe("rate limit", () => {
  it("allows traffic under the window and blocks the overflow", () => {
    const first = consumeRateLimit("hook", 2, 1_000, 10_000);
    const second = consumeRateLimit("hook", 2, 1_000, 10_100);
    const third = consumeRateLimit("hook", 2, 1_000, 10_200);
    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterMs).toBeGreaterThan(0);
  });

  it("resets after the window elapses", () => {
    consumeRateLimit("hook", 1, 1_000, 0);
    expect(consumeRateLimit("hook", 1, 1_000, 1_001).allowed).toBe(true);
  });
});
