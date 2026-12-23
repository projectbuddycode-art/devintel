import { createAiClient, readAiClientEnv, type AiClientEnv } from "@devintel/ai";
import { aiExtractionSchema, type AiExtraction } from "../schemas";

export type AiGatewayEnv = AiClientEnv;

export type StructuredCompletion<T> =
  | { ok: true; data: T }
  | { ok: false; reason: string };

export function readAiGatewayEnv(
  env: NodeJS.ProcessEnv = process.env,
): AiGatewayEnv {
  return readAiClientEnv(env);
}

export type AiGateway = {
  configured: boolean;
  completeExtraction(input: {
    documentTitle: string;
    text: string;
  }): Promise<StructuredCompletion<AiExtraction>>;
};

type GatewayFetch = typeof fetch;

export function createAiGateway(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: GatewayFetch = fetch,
): AiGateway {
  const client = createAiClient(env, fetchImpl);

  return {
    configured: client.configured,
    async completeExtraction(input) {
      const result = await client.completeJson(
        {
          system:
            "You extract product knowledge from PRDs. Return JSON only. Distinguish source quotes. Do not invent metrics or scores. If a fact is not in the document, omit it.",
          user: `Document title: ${input.documentTitle}\n\nExtract requirements, objectives, business rules, workflows, acceptance criteria, dependencies, ambiguities, and contradictions.\n\n${input.text}`,
        },
        aiExtractionSchema,
      );
      if (!result.ok) {
        return { ok: false, reason: result.reason };
      }
      return { ok: true, data: result.data };
    },
  };
}
