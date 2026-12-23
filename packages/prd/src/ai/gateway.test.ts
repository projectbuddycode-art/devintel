import { describe, expect, it } from "vitest";
import { createAiGateway, readAiGatewayEnv } from "./gateway";

describe("AI provider gateway", () => {
  it("reports unconfigured when keys are missing", () => {
    const env = readAiGatewayEnv({});
    expect(env.configured).toBe(false);
  });

  it("uses the gateway HTTP API rather than a vendor SDK", async () => {
    const gateway = createAiGateway(
      {
        AI_GATEWAY_URL: "https://gateway.example/v1",
        AI_GATEWAY_API_KEY: "test-key",
        AI_GATEWAY_MODEL: "test-model",
      },
      async (input) => {
        const url =
          typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        expect(url).toBe("https://gateway.example/v1/chat/completions");
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    requirements: [
                      {
                        title: "Inferred requirement",
                        statement: "The service shall emit an audit event.",
                        sourceRef: "Security",
                      },
                    ],
                    objectives: [],
                    businessRules: [],
                    workflows: [],
                    acceptanceCriteria: [],
                    dependencies: [],
                    ambiguities: [],
                    contradictions: [],
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        );
      },
    );

    const result = await gateway.completeExtraction({
      documentTitle: "Test",
      text: "Security: emit audit events.",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.requirements[0]?.statement).toContain("audit");
  });
});
