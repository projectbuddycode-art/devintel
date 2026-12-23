import { describe, expect, it } from "vitest";
import { measureAlignmentAccuracy } from "./accuracy";
import { applyAiConclusions } from "./ai";
import { alignProject } from "./align";
import { completeCheckoutInput, INCOMPLETE_EXPECTED, incompleteCheckoutInput } from "./fixtures";

describe("alignment engine", () => {
  it("classifies a known incomplete checkout against labeled expectations", () => {
    const result = alignProject(incompleteCheckoutInput());
    const byRef = Object.fromEntries(result.findings.map((finding) => [finding.requirementRef, finding.status]));

    expect(byRef["REQ-1"]).toBe("partial");
    expect(byRef["REQ-2"]).toBe("partial");
    expect(byRef["REQ-3"]).toBe("unverified");
    expect(byRef["REQ-4"]).toBe("missing");
    expect(byRef["REQ-5"]).toBe("conflicting");
    expect(byRef["BR-1"]).toBe("unverified");

    expect(result.findings.every((finding) => finding.source === "deterministic")).toBe(true);
    expect(result.findings.every((finding) => finding.commitSha?.length === 40)).toBe(true);
  });

  it("does not treat filename or function name overlap as implemented", () => {
    const result = alignProject(incompleteCheckoutInput());
    const twoClicks = result.findings.find((finding) => finding.requirementRef === "REQ-3");
    expect(twoClicks?.status).toBe("unverified");
    expect(twoClicks?.evidence.some((item) => item.kind === "name" && item.structural === false)).toBe(true);
    expect(twoClicks?.evidence.some((item) => item.kind === "endpoint" || item.kind === "schema")).toBe(
      false,
    );
  });

  it("requires a supplied passing test before reporting implemented", () => {
    const withoutTests = alignProject(completeCheckoutInput());
    const withEmptyTests = withoutTests.findings[0];
    expect(withEmptyTests?.status).toBe("implemented");

    const incomplete = alignProject(incompleteCheckoutInput());
    expect(incomplete.findings.find((finding) => finding.requirementRef === "REQ-1")?.status).not.toBe(
      "implemented",
    );
  });

  it("measures false positives and false negatives against labels", () => {
    const result = alignProject(incompleteCheckoutInput());
    const accuracy = measureAlignmentAccuracy(result.findings, INCOMPLETE_EXPECTED);
    expect(accuracy.unmatched).toEqual([]);
    expect(accuracy.falsePositives).toBe(0);
    expect(accuracy.falseNegatives).toBe(0);
    expect(accuracy.truePositives).toBeGreaterThan(0);
    expect(accuracy.trueNegatives).toBeGreaterThan(0);
  });

  it("does not fabricate test outcomes", () => {
    const result = alignProject(incompleteCheckoutInput());
    expect(result.scores[0]?.coverage.testsFabricated).toBe(false);
    expect(result.scores[0]?.coverage.testResultCount).toBe(0);
    expect(result.findings.every((finding) => finding.evidence.every((item) => item.kind !== "test"))).toBe(
      true,
    );
  });

  it("keeps AI notes off the deterministic status", () => {
    const result = alignProject(incompleteCheckoutInput());
    const withNotes = applyAiConclusions(result.findings, [
      { requirementRef: "REQ-4", conclusion: "Still missing an invoices route." },
    ]);
    const invoices = withNotes.find((finding) => finding.requirementRef === "REQ-4");
    expect(invoices?.status).toBe("missing");
    expect(invoices?.source).toBe("deterministic");
    expect(invoices?.aiConclusion).toContain("invoices");
  });
});
