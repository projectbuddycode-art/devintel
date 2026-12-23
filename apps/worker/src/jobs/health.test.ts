import { describe, expect, it } from "vitest";
import { parseHealthApplyPayload, parseHealthScanPayload } from "./registry";

describe("health job payloads", () => {
  it("parses a complete health.scan payload", () => {
    const parsed = parseHealthScanPayload({
      organizationId: "0e7a1d10-4c2b-4d8a-9f11-7d3c8b2a1e90",
      projectId: "11111111-1111-4111-8111-111111111111",
      repositoryId: "repo-1",
      analysisRunId: "run-1",
      trigger: "manual",
    });
    expect(parsed.trigger).toBe("manual");
    expect(parsed.repositoryId).toBe("repo-1");
  });

  it("rejects an incomplete health.apply payload", () => {
    expect(() =>
      parseHealthApplyPayload({
        organizationId: "0e7a1d10-4c2b-4d8a-9f11-7d3c8b2a1e90",
        projectId: "11111111-1111-4111-8111-111111111111",
      }),
    ).toThrow(/incomplete/);
  });
});
