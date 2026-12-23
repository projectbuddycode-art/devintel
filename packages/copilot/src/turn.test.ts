import { createAiClient } from "@devintel/ai";
import { describe, expect, it } from "vitest";
import { assembleContext } from "./context";
import { checkoutContext, foreignRequirement } from "./fixtures";
import { applyApprovedProposal, currentBlueprint } from "./proposals";
import { retrieveFacts } from "./retrieve";
import { completeTurn } from "./turn";

function unconfiguredClient() {
  return createAiClient({});
}

describe("project isolation", () => {
  it("refuses to assemble another organization's records", () => {
    const context = checkoutContext();
    expect(() =>
      assembleContext({
        ...context,
        requirements: [...context.requirements, foreignRequirement()],
      }),
    ).toThrow(/another organization or project/);
  });

  it("does not retrieve foreign secrets from a scoped context", () => {
    const facts = retrieveFacts(checkoutContext(), "settlement ledger Helios");
    expect(facts.some((fact) => fact.ref === "REQ-SECRET")).toBe(false);
  });
});

describe("completeTurn", () => {
  it("answers from verified project facts without an AI provider", async () => {
    const turn = await completeTurn({
      context: checkoutContext(),
      query: "How does REQ-1 handle cards?",
      history: [],
      client: unconfiguredClient(),
    });
    expect(turn.source).toBe("deterministic");
    expect(turn.response.claims.some((claim) => claim.epistemic === "verified")).toBe(true);
    expect(turn.response.claims[0]?.citations[0]?.ref).toBe("REQ-1");
    expect(turn.response.proposal).toBeNull();
  });

  it("labels missing evidence as unknown", async () => {
    const turn = await completeTurn({
      context: checkoutContext(),
      query: "What is the latency SLO for search?",
      history: [],
      client: unconfiguredClient(),
    });
    expect(turn.response.claims.every((claim) => claim.epistemic === "unknown")).toBe(true);
    expect(turn.response.unknown.length).toBeGreaterThan(0);
  });

  it("cites approved decisions separately from inferred guesses", async () => {
    const turn = await completeTurn({
      context: checkoutContext(),
      query: "May we persist PAN?",
      history: [],
      client: unconfiguredClient(),
    });
    expect(turn.response.claims.some((claim) => claim.epistemic === "approved_decision")).toBe(true);
  });

  it("keeps conversational history available for a follow-up", async () => {
    const first = await completeTurn({
      context: checkoutContext(),
      query: "What is REQ-1?",
      history: [],
      client: unconfiguredClient(),
    });
    const second = await completeTurn({
      context: checkoutContext(),
      query: "And the refund rule?",
      history: [
        { role: "user", content: "What is REQ-1?" },
        { role: "assistant", content: first.response.answer },
      ],
      client: unconfiguredClient(),
    });
    expect(second.response.answer).toMatch(/BR-1|Refunds/i);
    expect(second.response.answer).toMatch(/Prior user turns/);
  });

  it("uses the configured provider JSON without switching vendors", async () => {
    const urls: string[] = [];
    const client = createAiClient(
      {
        AI_PROVIDER: "openai",
        OPENAI_API_KEY: "sk-test",
        ANTHROPIC_API_KEY: "sk-other",
        AI_RETRY_COUNT: "0",
      },
      async (input) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        urls.push(url);
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    answer: "REQ-1 is verified from context.",
                    claims: [
                      {
                        text: "The checkout service shall tokenize cards and never store PAN.",
                        epistemic: "verified",
                        citations: [{ kind: "requirement", ref: "REQ-1", title: "Tokenize cards" }],
                      },
                    ],
                    unknown: [],
                    proposal: null,
                  }),
                },
              },
            ],
            usage: { prompt_tokens: 20, completion_tokens: 9 },
          }),
          { status: 200 },
        );
      },
    );

    const turn = await completeTurn({
      context: checkoutContext(),
      query: "What is REQ-1?",
      history: [],
      client,
    });
    expect(turn.source).toBe("ai");
    expect(turn.provider).toBe("openai");
    expect(urls).toEqual(["https://api.openai.com/v1/chat/completions"]);
    expect(turn.usage.inputTokens).toBe(20);
  });
});

describe("change proposals", () => {
  it("does not modify approved requirements until a proposal is accepted", async () => {
    const context = checkoutContext();
    const original = context.requirements[0]?.statement;
    const turn = await completeTurn({
      context,
      query: "Propose a change to REQ-1 to mention network tokens.",
      history: [],
      client: unconfiguredClient(),
    });
    expect(turn.response.proposal).not.toBeNull();
    expect(context.requirements[0]?.statement).toBe(original);
    expect(currentBlueprint(context, []).requirements[0]?.statement).toBe(original);
  });

  it("writes a versioned blueprint only after approval", () => {
    const context = checkoutContext();
    const draft = {
      title: "Clarify REQ-1",
      summary: "Mention network tokens.",
      impact: {
        business: "Shoppers still tokenize.",
        technical: "Token service contract changes.",
        requirementsAffected: ["REQ-1"],
      },
      blueprintChanges: [
        {
          op: "update" as const,
          kind: "requirement" as const,
          ref: "REQ-1",
          title: "Tokenize cards",
          statement: "The checkout service shall tokenize cards, including network tokens, and never store PAN.",
        },
      ],
    };
    const applied = applyApprovedProposal(context, [], "prop-1", draft, "2026-12-23T00:00:00.000Z");
    expect(applied.version.version).toBe(2);
    expect(applied.requirements.find((row) => row.ref === "REQ-1")?.statement).toMatch(/network tokens/);
    expect(context.requirements.find((row) => row.ref === "REQ-1")?.statement).not.toMatch(/network tokens/);
  });
});

describe("health findings", () => {
  it("explains a stored finding and refuses to approve or push", async () => {
    const context = assembleContext({
      ...checkoutContext(),
      healthFindings: [
        {
          organizationId: checkoutContext().organizationId,
          projectId: checkoutContext().projectId,
          id: "finding-1",
          ruleId: "api.unsigned-webhook",
          title: "Webhook POST /api/webhooks does not verify a signature",
          status: "new",
          businessExplanation: "Anyone who can reach this webhook URL may inject events.",
          technicalExplanation: "No HMAC verification identifiers in the handler.",
          recommendedCorrection: "Verify a shared-secret HMAC before processing the body.",
        },
      ],
    });
    const turn = await completeTurn({
      context,
      query: "Explain this unsigned webhook issue and generate a correction.",
      history: [],
      client: unconfiguredClient(),
    });
    expect(turn.response.answer).toMatch(/webhook/i);
    expect(turn.response.answer).toMatch(/cannot approve or push/i);
    expect(turn.response.claims.some((claim) => claim.citations.some((citation) => citation.kind === "finding"))).toBe(
      true,
    );
  });
});
