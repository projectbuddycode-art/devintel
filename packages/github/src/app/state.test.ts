import { describe, expect, it } from "vitest";
import { createInstallState, githubAppInstallUrl, parseInstallState } from "./state";

describe("install state", () => {
  it("round-trips a signed project callback payload", () => {
    const state = createInstallState(
      {
        organizationId: "0e7a1d10-4c2b-4d8a-9f11-7d3c8b2a1e90",
        projectId: "11111111-1111-4111-8111-111111111111",
      },
      "state-secret",
      1_000_000,
    );
    const parsed = parseInstallState(state, "state-secret", 1_000_000);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.state.projectId).toBe("11111111-1111-4111-8111-111111111111");
    expect(parseInstallState(state, "other", 1_000_000).ok).toBe(false);
    expect(parseInstallState(state, "state-secret", 1_000_000 + 16 * 60 * 1000).ok).toBe(false);
  });

  it("builds the GitHub App install URL without write scopes", () => {
    expect(githubAppInstallUrl("devintel", "abc")).toBe(
      "https://github.com/apps/devintel/installations/new?state=abc",
    );
  });
});
