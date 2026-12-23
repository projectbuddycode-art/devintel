import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  resetAlignmentStoreForTests,
  runFixtureAlignment,
  runProjectAlignment,
} from "./alignment-store";
import { resetCatalogStoreForTests, seedTestCatalog } from "./catalog-store";
import { resetGithubStoreForTests } from "./github-store";
import { resetPrdStoreForTests } from "./prd-store";

const projectId = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  seedTestCatalog();
});

afterEach(() => {
  resetAlignmentStoreForTests();
  resetGithubStoreForTests();
  resetPrdStoreForTests();
  resetCatalogStoreForTests();
});

describe("alignment store", () => {
  it("runs the labeled incomplete fixture without fabricating tests", () => {
    const result = runFixtureAlignment(projectId);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.run.findings.some((finding) => finding.status === "missing")).toBe(true);
    expect(result.run.findings.some((finding) => finding.status === "unverified")).toBe(true);
    expect(result.run.scores.every((score) => score.coverage.testsFabricated === false)).toBe(true);
    expect(result.run.findings.find((finding) => finding.requirementRef === "REQ-3")?.status).toBe(
      "unverified",
    );
  });

  it("refuses a project run without approved requirements", () => {
    const result = runProjectAlignment(projectId);
    expect(result.ok).toBe(false);
  });
});
