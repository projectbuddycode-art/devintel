import { z } from "zod";
import { AI_PROVIDERS, type AiClientEnv, type AiProviderId, type ResolvedAiClient } from "./types";

const positiveInt = z.coerce.number().int().positive();

function trim(value: string | undefined): string | undefined {
  const next = value?.trim();
  return next && next.length > 0 ? next : undefined;
}

function parseProvider(value: string | undefined): AiProviderId | null {
  if (!value) {
    return null;
  }
  return (AI_PROVIDERS as readonly string[]).includes(value) ? (value as AiProviderId) : null;
}

type DetectedProvider = {
  provider: AiProviderId;
  apiKey: string;
  model: string;
  baseUrl: string;
};

function detectProviders(env: NodeJS.ProcessEnv): DetectedProvider[] {
  const detected: DetectedProvider[] = [];
  const gatewayUrl = trim(env.AI_GATEWAY_URL);
  const gatewayKey = trim(env.AI_GATEWAY_API_KEY);
  const openaiKey = trim(env.OPENAI_API_KEY);
  const anthropicKey = trim(env.ANTHROPIC_API_KEY);
  const geminiKey = trim(env.GEMINI_API_KEY);

  if (gatewayUrl && gatewayKey) {
    detected.push({
      provider: "gateway",
      apiKey: gatewayKey,
      model: trim(env.AI_GATEWAY_MODEL) ?? "gpt-4o-mini",
      baseUrl: gatewayUrl.replace(/\/$/, ""),
    });
  }
  if (openaiKey) {
    detected.push({
      provider: "openai",
      apiKey: openaiKey,
      model: trim(env.OPENAI_MODEL) ?? "gpt-4o-mini",
      baseUrl: "https://api.openai.com/v1",
    });
  }
  if (anthropicKey) {
    detected.push({
      provider: "anthropic",
      apiKey: anthropicKey,
      model: trim(env.ANTHROPIC_MODEL) ?? "claude-sonnet-4-20250514",
      baseUrl: "https://api.anthropic.com",
    });
  }
  if (geminiKey) {
    detected.push({
      provider: "gemini",
      apiKey: geminiKey,
      model: trim(env.GEMINI_MODEL) ?? "gemini-2.0-flash",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    });
  }
  return detected;
}

function limits(env: NodeJS.ProcessEnv): Pick<ResolvedAiClient, "timeoutMs" | "retryCount" | "retryDelayMs"> {
  const timeoutMs = positiveInt.safeParse(env.AI_TIMEOUT_MS ?? "30000");
  const retryCount = z.coerce.number().int().min(0).max(5).safeParse(env.AI_RETRY_COUNT ?? "2");
  const retryDelayMs = z.coerce.number().int().min(0).safeParse(env.AI_RETRY_DELAY_MS ?? "250");
  return {
    timeoutMs: timeoutMs.success ? timeoutMs.data : 30_000,
    retryCount: retryCount.success ? retryCount.data : 2,
    retryDelayMs: retryDelayMs.success ? retryDelayMs.data : 250,
  };
}

export function readAiClientEnv(env: NodeJS.ProcessEnv = process.env): AiClientEnv {
  const requested = parseProvider(trim(env.AI_PROVIDER));
  if (trim(env.AI_PROVIDER) && !requested) {
    return {
      configured: false,
      reason: "AI_PROVIDER must be openai, anthropic, gemini, or gateway.",
    };
  }

  const detected = detectProviders(env);
  if (requested) {
    const match = detected.find((item) => item.provider === requested);
    if (!match) {
      return {
        configured: false,
        reason: `AI_PROVIDER is ${requested}, but that provider's credentials are not configured.`,
      };
    }
    return { configured: true, value: { ...match, ...limits(env) } };
  }

  if (detected.length === 0) {
    return {
      configured: false,
      reason: "No AI provider is configured. Set AI_PROVIDER and the matching API key.",
    };
  }

  if (detected.length > 1) {
    return {
      configured: false,
      reason: `Multiple AI providers are configured (${detected.map((item) => item.provider).join(", ")}). Set AI_PROVIDER to choose one. Providers are never switched silently.`,
    };
  }

  const only = detected[0];
  if (!only) {
    return {
      configured: false,
      reason: "No AI provider is configured. Set AI_PROVIDER and the matching API key.",
    };
  }
  return { configured: true, value: { ...only, ...limits(env) } };
}

export function isAiProviderId(value: string): value is AiProviderId {
  return (AI_PROVIDERS as readonly string[]).includes(value);
}
