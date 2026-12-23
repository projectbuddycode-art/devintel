export const AI_PROVIDERS = ["openai", "anthropic", "gemini", "gateway"] as const;

export type AiProviderId = (typeof AI_PROVIDERS)[number];

export type ResolvedAiClient = {
  provider: AiProviderId;
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
  retryCount: number;
  retryDelayMs: number;
};

export type AiClientEnv =
  | { configured: true; value: ResolvedAiClient }
  | { configured: false; reason: string };

export type AiUsage = {
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number;
  attempts: number;
};

export type AiCompletionOk = {
  ok: true;
  content: string;
  provider: AiProviderId;
  model: string;
  usage: AiUsage;
};

export type AiCompletionFail = {
  ok: false;
  reason: string;
  provider: AiProviderId | null;
  usage: AiUsage;
  timedOut: boolean;
  retried: boolean;
};

export type AiCompletion = AiCompletionOk | AiCompletionFail;

export type AiChatRequest = {
  system: string;
  user: string;
  json?: boolean;
  temperature?: number;
};

export type GatewayFetch = typeof fetch;
