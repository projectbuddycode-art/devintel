import { describe, expect, it } from "vitest";
import { planWebhookEvent } from "./events";

describe("planWebhookEvent", () => {
  it("turns a push into an incremental sync plan", () => {
    const plan = planWebhookEvent("push", {
      after: "abc123",
      repository: { id: 42, full_name: "acme/api" },
      installation: { id: 9 },
    });
    expect(plan).toMatchObject({
      kind: "sync",
      installationId: "9",
      commitSha: "abc123",
    });
  });

  it("turns pull request updates into repository sync plans", () => {
    const plan = planWebhookEvent("pull_request", {
      action: "synchronize",
      repository: { id: 42, full_name: "acme/api" },
      installation: { id: 9 },
      pull_request: { head: { sha: "pr-head-123" } },
    });
    expect(plan).toMatchObject({
      kind: "sync",
      installationId: "9",
      commitSha: "pr-head-123",
    });
  });

  it("ignores ping and unknown events", () => {
    expect(planWebhookEvent("ping", {})).toEqual({ kind: "ignore", reason: "ping" });
    expect(planWebhookEvent("star", {}).kind).toBe("ignore");
  });

  it("records repositories removed from an installation without auto-connecting them", () => {
    const plan = planWebhookEvent("installation_repositories", {
      action: "removed",
      installation: { id: 9 },
      repositories_added: [],
      repositories_removed: [{ id: 7, full_name: "acme/gone" }],
    });
    expect(plan).toMatchObject({
      kind: "sync",
      installationId: "9",
      repositories: [],
      removedRepositories: [{ externalId: "7", fullName: "acme/gone" }],
    });
  });

  it("captures installation metadata without requesting write access", () => {
    const plan = planWebhookEvent("installation", {
      action: "created",
      installation: {
        id: 9,
        account: { login: "northstar-labs", type: "Organization" },
        repository_selection: "selected",
      },
      repositories: [{ id: 1, full_name: "northstar-labs/platform-api" }],
    });
    expect(plan).toMatchObject({
      kind: "installation",
      installationId: "9",
      accountLogin: "northstar-labs",
    });
  });
});
