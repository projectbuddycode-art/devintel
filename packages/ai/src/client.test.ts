import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createAiClient } from "./client";
import { readAiClientEnv } from "./env";
import { buildProviderRequest } from "./http";

const schema = z.object({ answer: z.string() });

describe("readAiClientEnv", () => {
  it("reports unconfigured when keys are missing", () => {
    const env = readAiClientEnv({});
    expect(env.configured).toBe(false);
  });

  it("refuses to pick a provider when several are configured without AI_PROVIDER", () => {
    const env = readAiClientEnv({
      OPENAI_API_KEY: "sk-openai",
      ANTHROPIC_API_KEY: "sk-anthropic",
    });
    expect(env.configured).toBe(false);
    if (env.configured) {
      return;
    }
    expect(env.reason).toMatch(/Set AI_PROVIDER/);
  });

  it("uses the explicit provider and ignores the other keys", () => {
    const env = readAiClientEnv({
      AI_PROVIDER: "anthropic",
      OPENAI_API_KEY: "sk-openai",
      ANTHROPIC_API_KEY: "sk-anthropic",
    });
    expect(env.configured).toBe(true);
    if (!env.configured) {
      return;
    }
    expect(env.value.provider).toBe("anthropic");
    expect(env.value.apiKey).toBe("sk-anthropic");
  });

  it("selects the only configured provider when AI_PROVIDER is unset", () => {
    const env = readAiClientEnv({
      AI_GATEWAY_URL: "https://gateway.example/v1",
      AI_GATEWAY_API_KEY: "gw-key",
    });
    expect(env.configured).toBe(true);
    if (!env.configured) {
      return;
    }
    expect(env.value.provider).toBe("gateway");
  });
});

describe("createAiClient", () => {
  it("does not call a second provider when the selected one fails", async () => {
    const urls: string[] = [];
    const client = createAiClient(
      {
        AI_PROVIDER: "openai",
        OPENAI_API_KEY: "sk-openai",
        ANTHROPIC_API_KEY: "sk-anthropic",
        AI_RETRY_COUNT: "0",
      },
      async (input) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        urls.push(url);
        return new Response("nope", { status: 500 });
      },
    );

    const result = await client.complete({ system: "s", user: "u" });
    expect(result.ok).toBe(false);
    expect(urls).toEqual(["https://api.openai.com/v1/chat/completions"]);
    expect(urls.some((url) => url.includes("anthropic"))).toBe(false);
  });

  it("retries retryable HTTP errors on the same provider", async () => {
    let calls = 0;
    const client = createAiClient(
      {
        AI_GATEWAY_URL: "https://gateway.example/v1",
        AI_GATEWAY_API_KEY: "test-key",
        AI_RETRY_COUNT: "1",
        AI_RETRY_DELAY_MS: "0",
      },
      async () => {
        calls += 1;
        if (calls === 1) {
          return new Response("busy", { status: 429 });
        }
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ answer: "ok" }) } }],
            usage: { prompt_tokens: 11, completion_tokens: 4 },
          }),
          { status: 200 },
        );
      },
    );

    const result = await client.completeJson({ system: "s", user: "u" }, schema);
    expect(result.ok).toBe(true);
    expect(calls).toBe(2);
    if (!result.ok) {
      return;
    }
    expect(result.data.answer).toBe("ok");
    expect(result.usage.attempts).toBe(2);
    expect(result.usage.inputTokens).toBe(11);
    expect(result.usage.outputTokens).toBe(4);
    expect(result.provider).toBe("gateway");
  });

  it("times out according to AI_TIMEOUT_MS", async () => {
    const client = createAiClient(
      {
        GEMINI_API_KEY: "gem-key",
        AI_TIMEOUT_MS: "20",
        AI_RETRY_COUNT: "0",
      },
      async (_input, init) => {
        return new Promise((_, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
          });
        });
      },
    );

    const result = await client.complete({ system: "s", user: "u" });
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.timedOut).toBe(true);
    expect(result.provider).toBe("gemini");
  });

  it("sends Anthropic and Gemini to their native endpoints", () => {
    const anthropic = buildProviderRequest(
      {
        provider: "anthropic",
        apiKey: "sk",
        model: "claude-test",
        baseUrl: "https://api.anthropic.com",
        timeoutMs: 1000,
        retryCount: 0,
        retryDelayMs: 0,
      },
      { system: "sys", user: "hi", json: true },
    );
    expect(anthropic.url).toBe("https://api.anthropic.com/v1/messages");
    expect(anthropic.headers["x-api-key"]).toBe("sk");

    const gemini = buildProviderRequest(
      {
        provider: "gemini",
        apiKey: "g",
        model: "gemini-2.0-flash",
        baseUrl: "https://generativelanguage.googleapis.com/v1beta",
        timeoutMs: 1000,
        retryCount: 0,
        retryDelayMs: 0,
      },
      { system: "sys", user: "hi", json: true },
    );
    expect(gemini.url).toContain("/models/gemini-2.0-flash:generateContent");
    expect(gemini.headers["x-goog-api-key"]).toBe("g");
  });
});
