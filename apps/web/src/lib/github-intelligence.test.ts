import { describe, expect, it } from "vitest";
import { intelligenceFromAnalysis } from "./github-intelligence";

describe("intelligenceFromAnalysis", () => {
  it("returns no intelligence for a missing or failed analysis", () => {
    expect(intelligenceFromAnalysis(null)).toBeNull();
    expect(
      intelligenceFromAnalysis({
        id: "analysis-1",
        repositoryId: "repo-1",
        projectId: "11111111-1111-4111-8111-111111111111",
        commitSha: "abc",
        status: "failed",
        trigger: "manual",
        languages: [],
        frameworks: [],
        buildSystems: [],
        packageManagers: [],
        dependencies: [],
        stats: {
          fileCount: 0,
          skippedCount: 0,
          indexedCount: 0,
          symbolCount: 0,
          importCount: 0,
          endpointCount: 0,
          schemaCount: 0,
          evidenceCount: 0,
        },
        files: [],
        evidence: [],
        createdAt: new Date().toISOString(),
        error: "GitHub API 401",
        mode: null,
        stages: [],
      }),
    ).toBeNull();
  });
});
