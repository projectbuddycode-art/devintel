import { describe, expect, it } from "vitest";
import { createAiClient } from "./client";
import { readAiClientEnv } from "./env";

const live = readAiClientEnv();

describe.skipIf(!live.configured)("live AI provider", () => {
  it("completes on the configured provider without switching", async () => {
    const client = createAiClient();
    expect(client.configured).toBe(true);
    const result = await client.complete({
      system: "Reply with the single word ok.",
      user: "ping",
    });
    expect(result.provider).toBe(client.provider);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.content.toLowerCase()).toContain("ok");
    expect(result.usage.attempts).toBeGreaterThan(0);
    expect(result.usage.latencyMs).toBeGreaterThan(0);
    expect(result.usage.inputTokens === null || result.usage.inputTokens >= 0).toBe(true);
    expect(result.usage.outputTokens === null || result.usage.outputTokens >= 0).toBe(true);
  });

  it("times out without calling a second provider", async () => {
    if (!live.configured) {
      return;
    }
    const client = createAiClient({
      ...process.env,
      AI_TIMEOUT_MS: "1",
      AI_RETRY_COUNT: "0",
    });
    const result = await client.complete({
      system: "Reply with the single word ok.",
      user: "ping",
    });
    expect(result.ok).toBe(false);
    expect(result.provider).toBe(client.provider);
    if (result.ok) {
      return;
    }
    expect(result.timedOut).toBe(true);
  });
});
