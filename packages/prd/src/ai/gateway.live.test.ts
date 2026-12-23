import { describe, expect, it } from "vitest";
import { createAiGateway } from "./gateway";

const gateway = createAiGateway();

describe.skipIf(!gateway.configured)("live structured PRD extraction", () => {
  it("extracts requirements from a short checkout excerpt without switching providers", async () => {
    const client = createAiGateway();
    expect(client.configured).toBe(true);
    const result = await client.completeExtraction({
      documentTitle: "Checkout Edge",
      text: [
        "REQ-1 The checkout service shall tokenize cards through the payment gateway.",
        "REQ-2 The checkout service shall not persist raw card numbers.",
        "BR-1 Refunds over 500 require a supervisor approval.",
      ].join("\n"),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const statements = [
      ...result.data.requirements.map((row) => row.statement),
      ...result.data.businessRules.map((row) => row.statement),
    ].join(" ");
    expect(statements.toLowerCase()).toMatch(/token|card|refund/);
  });
});
