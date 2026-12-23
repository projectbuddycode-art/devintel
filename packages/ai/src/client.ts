import { readAiClientEnv } from "./env";
import { buildProviderRequest, readProviderContent, readProviderUsage } from "./http";
import type {
  AiChatRequest,
  AiClientEnv,
  AiCompletion,
  AiUsage,
  GatewayFetch,
  ResolvedAiClient,
} from "./types";
import type { z } from "zod";

export type AiClient = {
  configured: boolean;
  provider: ResolvedAiClient["provider"] | null;
  model: string | null;
  complete(request: AiChatRequest): Promise<AiCompletion>;
  completeJson<T>(
    request: AiChatRequest,
    schema: z.ZodType<T>,
  ): Promise<
    | { ok: true; data: T; provider: NonNullable<AiClient["provider"]>; model: string; usage: AiUsage }
    | { ok: false; reason: string; usage: AiUsage; timedOut: boolean }
  >;
};

export function createAiClient(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: GatewayFetch = fetch,
): AiClient {
  const config = readAiClientEnv(env);
  return {
    configured: config.configured,
    provider: config.configured ? config.value.provider : null,
    model: config.configured ? config.value.model : null,
    async complete(request) {
      if (!config.configured) {
        return {
          ok: false,
          reason: config.reason,
          provider: null,
          usage: emptyUsage(),
          timedOut: false,
          retried: false,
        };
      }
      return completeWithRetry(config.value, request, fetchImpl);
    },
    async completeJson(request, schema) {
      const completion = await this.complete({ ...request, json: true });
      if (!completion.ok) {
        return {
          ok: false,
          reason: completion.reason,
          usage: completion.usage,
          timedOut: completion.timedOut,
        };
      }
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(stripFences(completion.content));
      } catch {
        return {
          ok: false,
          reason: "AI response was not valid JSON.",
          usage: completion.usage,
          timedOut: false,
        };
      }
      const parsed = schema.safeParse(parsedJson);
      if (!parsed.success) {
        return {
          ok: false,
          reason: "AI JSON did not match the expected schema.",
          usage: completion.usage,
          timedOut: false,
        };
      }
      return {
        ok: true,
        data: parsed.data,
        provider: completion.provider,
        model: completion.model,
        usage: completion.usage,
      };
    },
  };
}

export function readAiGatewayEnv(env: NodeJS.ProcessEnv = process.env): AiClientEnv {
  return readAiClientEnv(env);
}

async function completeWithRetry(
  client: ResolvedAiClient,
  request: AiChatRequest,
  fetchImpl: GatewayFetch,
): Promise<AiCompletion> {
  const started = Date.now();
  const maxAttempts = client.retryCount + 1;
  let lastReason = "AI provider request failed.";
  let timedOut = false;
  let usageTokens = { inputTokens: null as number | null, outputTokens: null as number | null };

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const result = await completeOnce(client, request, fetchImpl);
    if (result.usage.inputTokens !== null || result.usage.outputTokens !== null) {
      usageTokens = { inputTokens: result.usage.inputTokens, outputTokens: result.usage.outputTokens };
    }
    if (result.ok) {
      return {
        ...result,
        usage: {
          ...usageTokens,
          latencyMs: Date.now() - started,
          attempts: attempt,
        },
      };
    }
    lastReason = result.reason;
    timedOut = result.timedOut;
    const retryable = result.timedOut || result.retryable;
    if (!retryable || attempt === maxAttempts) {
      return {
        ok: false,
        reason: lastReason,
        provider: client.provider,
        usage: {
          ...usageTokens,
          latencyMs: Date.now() - started,
          attempts: attempt,
        },
        timedOut,
        retried: attempt > 1,
      };
    }
    if (client.retryDelayMs > 0) {
      await delay(client.retryDelayMs * attempt);
    }
  }

  return {
    ok: false,
    reason: lastReason,
    provider: client.provider,
    usage: {
      ...usageTokens,
      latencyMs: Date.now() - started,
      attempts: maxAttempts,
    },
    timedOut,
    retried: maxAttempts > 1,
  };
}

type OnceResult =
  | { ok: true; content: string; provider: ResolvedAiClient["provider"]; model: string; usage: { inputTokens: number | null; outputTokens: number | null } }
  | { ok: false; reason: string; timedOut: boolean; retryable: boolean; usage: { inputTokens: number | null; outputTokens: number | null } };

async function completeOnce(
  client: ResolvedAiClient,
  request: AiChatRequest,
  fetchImpl: GatewayFetch,
): Promise<OnceResult> {
  const http = buildProviderRequest(client, request);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), client.timeoutMs);
  try {
    const response = await fetchImpl(http.url, {
      method: "POST",
      headers: http.headers,
      body: JSON.stringify(http.body),
      signal: controller.signal,
    });
    const raw: unknown = await readJsonSafe(response);
    const usage = readProviderUsage(client.provider, raw);
    if (!response.ok) {
      return {
        ok: false,
        reason: `AI provider ${client.provider} returned HTTP ${response.status}.`,
        timedOut: false,
        retryable: response.status === 429 || response.status >= 500,
        usage,
      };
    }
    const content = readProviderContent(client.provider, raw);
    if (!content) {
      return {
        ok: false,
        reason: "AI provider response did not include message content.",
        timedOut: false,
        retryable: false,
        usage,
      };
    }
    return {
      ok: true,
      content,
      provider: client.provider,
      model: client.model,
      usage,
    };
  } catch (error) {
    const aborted = isAbortError(error);
    return {
      ok: false,
      reason: aborted
        ? `AI provider ${client.provider} timed out after ${client.timeoutMs}ms.`
        : error instanceof Error
          ? error.message
          : "AI provider request failed.",
      timedOut: aborted,
      retryable: true,
      usage: { inputTokens: null, outputTokens: null },
    };
  } finally {
    clearTimeout(timer);
  }
}

async function readJsonSafe(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof Error && error.name === "AbortError") ||
    (typeof DOMException !== "undefined" && error instanceof DOMException && error.name === "AbortError")
  );
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function stripFences(content: string): string {
  const trimmed = content.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match?.[1] ?? trimmed;
}

function emptyUsage(): AiUsage {
  return { inputTokens: null, outputTokens: null, latencyMs: 0, attempts: 0 };
}
