import type { AiClient } from "@devintel/ai";
import { deterministicResponse } from "./deterministic";
import { retrieveFacts } from "./retrieve";
import { copilotResponseSchema } from "./schema";
import type {
  ChatTurn,
  CopilotStructuredResponse,
  ProjectContext,
  RetrievedFact,
} from "./types";

export type CompletedTurn = {
  response: CopilotStructuredResponse;
  facts: RetrievedFact[];
  source: "ai" | "deterministic";
  provider: string;
  model: string | null;
  usage: {
    inputTokens: number | null;
    outputTokens: number | null;
    latencyMs: number;
    attempts: number;
  };
  timedOut: boolean;
};

const SYSTEM = `You are DevIntel Copilot for a single project. Use only the supplied context.
Classify every claim as verified, inferred, unknown, approved_decision, or proposed_change.
Verified facts must cite context. Do not treat filenames or function names as implementation proof.
Unknown means the context does not contain the answer.
Approved decisions are user-accepted historical decisions.
Proposed changes are drafts. Never modify approved requirements.
Return JSON only.`;

export async function completeTurn(input: {
  context: ProjectContext;
  query: string;
  history: readonly ChatTurn[];
  client: AiClient;
}): Promise<CompletedTurn> {
  const facts = retrieveFacts(input.context, input.query);
  if (!input.client.configured) {
    return {
      response: deterministicResponse(input.context, input.query, input.history),
      facts,
      source: "deterministic",
      provider: "deterministic",
      model: null,
      usage: { inputTokens: null, outputTokens: null, latencyMs: 0, attempts: 0 },
      timedOut: false,
    };
  }

  const result = await input.client.completeJson(
    {
      system: SYSTEM,
      user: buildUserPrompt(input.context, input.query, input.history, facts),
    },
    copilotResponseSchema,
  );

  if (!result.ok) {
    return {
      response: deterministicResponse(input.context, input.query, input.history),
      facts,
      source: "deterministic",
      provider: input.client.provider ?? "deterministic",
      model: input.client.model,
      usage: result.usage,
      timedOut: result.timedOut,
    };
  }

  return {
    response: constrainToContext(result.data, facts),
    facts,
    source: "ai",
    provider: result.provider,
    model: result.model,
    usage: result.usage,
    timedOut: false,
  };
}

function buildUserPrompt(
  context: ProjectContext,
  query: string,
  history: readonly ChatTurn[],
  facts: readonly RetrievedFact[],
): string {
  return [
    `Project: ${context.projectName}`,
    `Organization scope: ${context.organizationId}`,
    `Project scope: ${context.projectId}`,
    "Retrieved context:",
    JSON.stringify(facts, null, 2),
    "Recent thread:",
    JSON.stringify(history.slice(-6), null, 2),
    `User question: ${query}`,
  ].join("\n\n");
}

function constrainToContext(
  response: CopilotStructuredResponse,
  facts: readonly RetrievedFact[],
): CopilotStructuredResponse {
  const allowed = new Set(facts.map((fact) => `${fact.kind}:${fact.ref}`));
  const claims = response.claims.map((claim) => {
    if (claim.epistemic !== "verified" && claim.epistemic !== "approved_decision") {
      return claim;
    }
    const citations = claim.citations.filter((citation) => allowed.has(`${citation.kind}:${citation.ref}`));
    if (citations.length === 0) {
      return {
        ...claim,
        epistemic: "inferred" as const,
        citations: [],
      };
    }
    return { ...claim, citations };
  });
  return { ...response, claims };
}
