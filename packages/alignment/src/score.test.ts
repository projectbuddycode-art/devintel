import { describe, expect, it } from "vitest";
import { alignProject } from "./align";
import { completeCheckoutInput, incompleteCheckoutInput } from "./fixtures";
import { ENGINEERING_HEALTH_FORMULA, PRODUCT_ALIGNMENT_FORMULA } from "./types";

describe("alignment scores", () => {
  it("returns null product alignment when there are no subjects", () => {
    const input = incompleteCheckoutInput();
    const result = alignProject({ ...input, subjects: [] });
    const product = result.scores.find((score) => score.kind === "product_alignment");
    expect(product?.score).toBeNull();
    expect(product?.formula).toBe(PRODUCT_ALIGNMENT_FORMULA);
  });

  it("returns null engineering health when there is no repository index", () => {
    const input = incompleteCheckoutInput();
    const result = alignProject({
      ...input,
      endpoints: [],
      schemaObjects: [],
      imports: [],
      symbols: [],
      evidence: [],
      indexedFileCount: 0,
    });
    const health = result.scores.find((score) => score.kind === "engineering_health");
    expect(health?.score).toBeNull();
    expect(health?.formula).toBe(ENGINEERING_HEALTH_FORMULA);
    expect(health?.coverage.hasRepositoryIndex).toBe(false);
  });

  it("documents coverage and does not invent test passes", () => {
    const result = alignProject(incompleteCheckoutInput());
    for (const score of result.scores) {
      expect(score.coverage.testsFabricated).toBe(false);
      expect(score.coverage.hasTestResults).toBe(false);
      expect(score.score).not.toBeNull();
    }
  });

  it("raises product alignment when a labeled requirement is implemented with tests", () => {
    const incomplete = alignProject(incompleteCheckoutInput());
    const complete = alignProject(completeCheckoutInput());
    const incompleteProduct = incomplete.scores.find((score) => score.kind === "product_alignment")?.score;
    const completeProduct = complete.scores.find((score) => score.kind === "product_alignment")?.score;
    expect(completeProduct).toBe(100);
    expect(incompleteProduct).not.toBeNull();
    expect(incompleteProduct ?? 0).toBeLessThan(completeProduct ?? 0);
  });
});
