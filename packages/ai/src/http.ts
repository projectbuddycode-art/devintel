import type { AiChatRequest, ResolvedAiClient } from "./types";

export type ProviderHttpRequest = {
  url: string;
  headers: Record<string, string>;
  body: unknown;
};

export function buildProviderRequest(
  client: ResolvedAiClient,
  request: AiChatRequest,
): ProviderHttpRequest {
  const temperature = request.temperature ?? 0;
  switch (client.provider) {
    case "openai":
    case "gateway":
      return {
        url: `${client.baseUrl}/chat/completions`,
        headers: {
          authorization: `Bearer ${client.apiKey}`,
          "content-type": "application/json",
        },
        body: {
          model: client.model,
          temperature,
          ...(request.json ? { response_format: { type: "json_object" } } : {}),
          messages: [
            { role: "system", content: request.system },
            { role: "user", content: request.user },
          ],
        },
      };
    case "anthropic":
      return {
        url: `${client.baseUrl}/v1/messages`,
        headers: {
          "x-api-key": client.apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: {
          model: client.model,
          max_tokens: 4096,
          temperature,
          system: request.json
            ? `${request.system}\n\nReturn a JSON object only. Do not wrap it in markdown.`
            : request.system,
          messages: [{ role: "user", content: request.user }],
        },
      };
    case "gemini":
      return {
        url: `${client.baseUrl}/models/${encodeURIComponent(client.model)}:generateContent`,
        headers: {
          "x-goog-api-key": client.apiKey,
          "content-type": "application/json",
        },
        body: {
          systemInstruction: { parts: [{ text: request.system }] },
          contents: [{ role: "user", parts: [{ text: request.user }] }],
          generationConfig: {
            temperature,
            ...(request.json ? { responseMimeType: "application/json" } : {}),
          },
        },
      };
  }
}

export function readProviderContent(provider: ResolvedAiClient["provider"], body: unknown): string | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const record = body as Record<string, unknown>;
  if (provider === "openai" || provider === "gateway") {
    return readOpenAiContent(record);
  }
  if (provider === "anthropic") {
    return readAnthropicContent(record);
  }
  return readGeminiContent(record);
}

export function readProviderUsage(
  provider: ResolvedAiClient["provider"],
  body: unknown,
): { inputTokens: number | null; outputTokens: number | null } {
  if (typeof body !== "object" || body === null) {
    return { inputTokens: null, outputTokens: null };
  }
  const record = body as Record<string, unknown>;
  if (provider === "openai" || provider === "gateway") {
    const usage = asRecord(record["usage"]);
    return {
      inputTokens: asFiniteNumber(usage?.["prompt_tokens"]),
      outputTokens: asFiniteNumber(usage?.["completion_tokens"]),
    };
  }
  if (provider === "anthropic") {
    const usage = asRecord(record["usage"]);
    return {
      inputTokens: asFiniteNumber(usage?.["input_tokens"]),
      outputTokens: asFiniteNumber(usage?.["output_tokens"]),
    };
  }
  const usage = asRecord(record["usageMetadata"]);
  return {
    inputTokens: asFiniteNumber(usage?.["promptTokenCount"]),
    outputTokens: asFiniteNumber(usage?.["candidatesTokenCount"]),
  };
}

function readOpenAiContent(record: Record<string, unknown>): string | null {
  const choices = record["choices"];
  if (!Array.isArray(choices) || choices.length === 0) {
    return null;
  }
  const first = choices[0];
  if (typeof first !== "object" || first === null) {
    return null;
  }
  const message = asRecord((first as Record<string, unknown>)["message"]);
  const content = message?.["content"];
  return typeof content === "string" ? content : null;
}

function readAnthropicContent(record: Record<string, unknown>): string | null {
  const content = record["content"];
  if (!Array.isArray(content) || content.length === 0) {
    return null;
  }
  const first = content[0];
  if (typeof first !== "object" || first === null) {
    return null;
  }
  const text = (first as Record<string, unknown>)["text"];
  return typeof text === "string" ? text : null;
}

function readGeminiContent(record: Record<string, unknown>): string | null {
  const candidates = record["candidates"];
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return null;
  }
  const first = candidates[0];
  if (typeof first !== "object" || first === null) {
    return null;
  }
  const content = asRecord((first as Record<string, unknown>)["content"]);
  const parts = content?.["parts"];
  if (!Array.isArray(parts) || parts.length === 0) {
    return null;
  }
  const part = parts[0];
  if (typeof part !== "object" || part === null) {
    return null;
  }
  const text = (part as Record<string, unknown>)["text"];
  return typeof text === "string" ? text : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
