import { describe, expect, it } from "vitest";
import { subjectRef } from "./subject-ref";

describe("subjectRef", () => {
  it("prefers the requirement key in the title over a section sourceRef", () => {
    expect(
      subjectRef({
        title: "REQ-1",
        sourceRef: "Requirements",
        statement: "The checkout service shall tokenize cards.",
        kind: "requirement",
      }),
    ).toBe("REQ-1");
  });

  it("reads business rule keys from the title", () => {
    expect(
      subjectRef({
        title: "BR-2",
        sourceRef: "Business rules",
        statement: "Guest checkout is allowed only for digital goods.",
        kind: "business_rule",
      }),
    ).toBe("BR-2");
  });
});
