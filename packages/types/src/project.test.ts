import { describe, expect, it } from "vitest";
import { isProjectStatus } from "./project";
import { isJobKind, isJobStatus } from "./job";
import { integrationStatus } from "./integration";

describe("project status", () => {
  it("accepts known statuses", () => {
    expect(isProjectStatus("active")).toBe(true);
    expect(isProjectStatus("archived")).toBe(true);
    expect(isProjectStatus("provisioning")).toBe(true);
  });

  it("rejects unknown statuses", () => {
    expect(isProjectStatus("healthy")).toBe(false);
  });
});

describe("jobs", () => {
  it("only allows the foundation job kind", () => {
    expect(isJobKind("health.ping")).toBe(true);
    expect(isJobKind("repo.analyze")).toBe(false);
  });

  it("validates job status", () => {
    expect(isJobStatus("queued")).toBe(true);
    expect(isJobStatus("pending")).toBe(false);
  });
});

describe("integrations", () => {
  it("maps boolean configuration to a status", () => {
    expect(integrationStatus(false)).toBe("unconfigured");
    expect(integrationStatus(true)).toBe("configured");
  });
});
