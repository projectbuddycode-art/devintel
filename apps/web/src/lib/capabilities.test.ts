import { describe, expect, it } from "vitest";
import { CAPABILITIES, capabilityBadgeLabel } from "./capabilities";

describe("capabilities", () => {
  it("marks the workspace catalog as live", () => {
    expect(CAPABILITIES.catalog.state).toBe("live");
    expect(capabilityBadgeLabel(CAPABILITIES.catalog)).toBe("Workspace catalog");
  });

  it("marks PRD processing, analysis, architecture, jobs, and copilot as live", () => {
    expect(CAPABILITIES.prd.state).toBe("live");
    expect(CAPABILITIES.repository.state).toBe("live");
    expect(CAPABILITIES.health.state).toBe("live");
    expect(CAPABILITIES.analysis.state).toBe("live");
    expect(CAPABILITIES.architecture.state).toBe("live");
    expect(CAPABILITIES.onboarding.state).toBe("live");
    expect(CAPABILITIES.jobs.state).toBe("live");
    expect(CAPABILITIES.copilot.state).toBe("live");
    expect(capabilityBadgeLabel(CAPABILITIES.copilot)).toBe("AI Copilot");
  });
});
