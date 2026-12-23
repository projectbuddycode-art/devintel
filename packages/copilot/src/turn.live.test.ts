import { createAiClient, readAiClientEnv } from "@devintel/ai";
import { describe, expect, it } from "vitest";
import { checkoutContext } from "./fixtures";
import { completeTurn } from "./turn";

const live = readAiClientEnv();

describe.skipIf(!live.configured)("live project-aware Copilot", () => {
  it("cites REQ-1 from project evidence and records token usage", async () => {
    if (!live.configured) {
      return;
    }
    const client = createAiClient();
    expect(client.configured).toBe(true);
    expect(client.provider).toBe(live.value.provider);
    const turn = await completeTurn({
      context: checkoutContext(),
      query: "What is the status of REQ-1 tokenization?",
      history: [],
      client,
    });
    expect(turn.provider).toBe(client.provider);
    expect(turn.response.claims.some((claim) => claim.citations.some((citation) => citation.ref === "REQ-1"))).toBe(
      true,
    );
    expect(turn.usage.attempts).toBeGreaterThan(0);
    expect(turn.usage.latencyMs).toBeGreaterThanOrEqual(0);
  });
});
