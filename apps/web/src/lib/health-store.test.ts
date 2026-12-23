import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ingestFixtureRepository, resetGithubStoreForTests } from "./github-store";
import { resetCatalogStoreForTests, seedTestCatalog } from "./catalog-store";
import {
  applyApprovedHealthFix,
  decideHealthFinding,
  generateHealthFix,
  getHealthFinding,
  listAuditEvents,
  listHealthWorkspace,
  listOrganizationHealth,
  listOrganizationNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  resetHealthStoreForTests,
  scanProjectHealth,
  verifyHealthFix,
} from "./health-store";

const projectA = "11111111-1111-4111-8111-111111111111";
const projectB = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  seedTestCatalog();
});

afterEach(() => {
  resetHealthStoreForTests();
  resetGithubStoreForTests();
  resetCatalogStoreForTests();
});

describe("health store", () => {
  it("scans the fixture, deduplicates fingerprints, and never invents a score", async () => {
    const ingested = await ingestFixtureRepository(projectA);
    expect(ingested.ok).toBe(true);
    const first = await scanProjectHealth(projectA);
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }
    const workspace = listHealthWorkspace(projectA);
    expect(workspace.findings.length).toBeGreaterThan(0);
    expect(workspace.findings.some((row) => row.ruleId === "api.unsigned-webhook")).toBe(true);
    expect(workspace.findings.some((row) => row.ruleId === "api.unauthenticated-sensitive-route")).toBe(true);
    expect(workspace.latestScan?.limitations.some((line) => /not a security certification/i.test(line))).toBe(
      true,
    );
    const fingerprints = workspace.findings.map((row) => row.fingerprint);
    expect(new Set(fingerprints).size).toBe(fingerprints.length);
    const second = await scanProjectHealth(projectA);
    expect(second.ok).toBe(true);
    expect(listHealthWorkspace(projectA).findings).toHaveLength(workspace.findings.length);
    expect(listHealthWorkspace(projectB).findings).toEqual([]);
    expect(listOrganizationHealth([projectA, projectB]).findings).toHaveLength(workspace.findings.length);
    expect(listOrganizationHealth([projectB]).findings).toEqual([]);
  });

  it("generates, verifies, and refuses unverified approval", async () => {
    await ingestFixtureRepository(projectA);
    await scanProjectHealth(projectA);
    const finding = listHealthWorkspace(projectA).findings.find((row) => row.ruleId === "api.unsigned-webhook");
    expect(finding).toBeTruthy();
    if (!finding) {
      return;
    }
    const generated = generateHealthFix(projectA, finding.id);
    expect(generated.ok).toBe(true);
    const premature = decideHealthFinding(projectA, finding.id, "approved", null);
    expect(premature.ok).toBe(false);
    const verified = verifyHealthFix(projectA, finding.id);
    expect(verified.ok).toBe(true);
    if (!verified.ok) {
      return;
    }
    expect(verified.verification.checks.some((check) => check.name === "unit-tests" && check.status === "skipped")).toBe(
      true,
    );
    expect(verified.report?.body.labels.unverifiedAssumptions.length).toBeGreaterThan(0);
    const member = decideHealthFinding(projectA, finding.id, "approved", null, {
      role: "member",
      actorId: "dev-1",
    });
    expect(member.ok).toBe(false);
    const approved = decideHealthFinding(projectA, finding.id, "approved", null);
    expect(approved.ok).toBe(true);
    const applied = await applyApprovedHealthFix(projectA, finding.id);
    expect(applied.ok).toBe(true);
    if (!applied.ok) {
      return;
    }
    expect(applied.delivery.status).toBe("unconfigured");
    expect(getHealthFinding(projectA, finding.id)?.status).toBe("approved");
    expect(listAuditEvents(projectA).some((row) => row.action === "health.approved")).toBe(true);
  });

  it("creates scoped notifications once and supports read-state transitions", async () => {
    await ingestFixtureRepository(projectA);
    await scanProjectHealth(projectA);

    const first = listOrganizationNotifications([projectA, projectB]);
    expect(first.length).toBeGreaterThan(0);
    expect(first.every((notification) => notification.projectId === projectA)).toBe(true);

    const scoped = listOrganizationNotifications([projectB]);
    expect(scoped).toEqual([]);

    const notification = first[0];
    expect(notification).toBeTruthy();
    if (!notification) {
      return;
    }
    expect(markNotificationRead(notification.id, [projectB])).toBeNull();
    expect(markNotificationRead(notification.id, [projectA])?.readAt).toBeTruthy();
    expect(markAllNotificationsRead([projectA])).toBeGreaterThanOrEqual(0);
    expect(listOrganizationNotifications([projectA]).every((row) => row.readAt !== null)).toBe(true);
  });

  it("rejects stale approvals when the patch hash would change", async () => {
    await ingestFixtureRepository(projectA);
    await scanProjectHealth(projectA);
    const finding = listHealthWorkspace(projectA).findings.find(
      (row) => row.ruleId === "quality.missing-input-validation" && row.filePath?.includes("payments.ts"),
    );
    expect(finding).toBeTruthy();
    if (!finding) {
      return;
    }
    expect(generateHealthFix(projectA, finding.id).ok).toBe(true);
    expect(verifyHealthFix(projectA, finding.id).ok).toBe(true);
    const approved = decideHealthFinding(projectA, finding.id, "approved", null);
    expect(approved.ok).toBe(true);
    finding.commitSha = "deadbeef";
    const applied = await applyApprovedHealthFix(projectA, finding.id);
    expect(applied.ok).toBe(false);
  });
});
