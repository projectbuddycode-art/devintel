import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as healthGet } from "@/app/api/health/route";
import { runProjectAlignment, resetAlignmentStoreForTests } from "./alignment-store";
import { architectureGraphFromAnalysis } from "./architecture-graph";
import {
  createLocalProject,
  resetCatalogStoreForTests,
  updateLocalOrganization,
} from "./catalog-store";
import {
  createConversation,
  listConversations,
  resetCopilotStoreForTests,
  sendCopilotMessage,
} from "./copilot-store";
import { ingestFixtureRepository, resetGithubStoreForTests } from "./github-store";
import { resetHealthStoreForTests } from "./health-store";
import { isDemoCatalogEnabled } from "./catalog-store";
import { buildOrganizationReport } from "./organization-report";
import {
  approveRunItems,
  ingestProjectDocument,
  listApprovedBusinessRules,
  listApprovedRequirements,
  listProjectDocuments,
  resetPrdStoreForTests,
} from "./prd-store";
import { getWorkspace } from "./workspace";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "../../../../packages/prd/fixtures");

beforeEach(() => {
  resetCatalogStoreForTests();
  resetPrdStoreForTests();
  resetGithubStoreForTests();
  resetAlignmentStoreForTests();
  resetCopilotStoreForTests();
  resetHealthStoreForTests();
});

afterEach(() => {
  resetCatalogStoreForTests();
  resetPrdStoreForTests();
  resetGithubStoreForTests();
  resetAlignmentStoreForTests();
  resetCopilotStoreForTests();
  resetHealthStoreForTests();
});

describe("beta release pipeline", () => {
  it("never seeds the demo catalog in production", () => {
    expect(isDemoCatalogEnabled({ NODE_ENV: "production", DEVINTEL_DEMO_CATALOG: "1" })).toBe(false);
    expect(isDemoCatalogEnabled({ NODE_ENV: "test", DEVINTEL_DEMO_CATALOG: "1" })).toBe(true);
    expect(isDemoCatalogEnabled({ NODE_ENV: "test" })).toBe(false);
  });

  it("runs the controlled checkout PRD and sample-service path with expected outcomes", async () => {
    const org = updateLocalOrganization({ name: "Beta Org", slug: "beta-org" });
    expect(org.ok).toBe(true);

    const project = createLocalProject({ name: "Checkout Edge", description: "Controlled beta fixture" });
    expect(project.ok).toBe(true);
    if (!project.ok) {
      return;
    }
    const isolated = createLocalProject({ name: "Other Service" });
    expect(isolated.ok).toBe(true);
    if (!isolated.ok) {
      return;
    }

    const bytes = await readFile(join(fixtures, "checkout-prd.md"));
    const extracted = await ingestProjectDocument({
      projectId: project.project.id,
      filename: "checkout-prd.md",
      mimeType: "text/markdown",
      bytes,
    });
    expect(extracted.ok).toBe(true);
    if (!extracted.ok) {
      return;
    }
    const keys = extracted.run.items.map((item) => item.stableKey);
    expect(keys).toEqual(expect.arrayContaining(["REQ-1", "REQ-2", "REQ-3", "BR-1", "BR-2"]));
    expect(extracted.run.items.some((item) => /Apple Pay/i.test(item.statement))).toBe(true);
    expect(listApprovedRequirements(project.project.id)).toHaveLength(0);

    const approved = approveRunItems(extracted.run.id, ["REQ-1", "REQ-2", "REQ-3", "BR-1", "BR-2"]);
    expect(approved.ok).toBe(true);
    expect(listApprovedRequirements(project.project.id).map((row) => row.title)).toEqual(
      expect.arrayContaining(["REQ-1", "REQ-2", "REQ-3"]),
    );
    expect(listApprovedBusinessRules(project.project.id).map((row) => row.title)).toEqual(
      expect.arrayContaining(["BR-1", "BR-2"]),
    );
    expect(listProjectDocuments(isolated.project.id)).toHaveLength(0);
    expect(listApprovedRequirements(isolated.project.id)).toHaveLength(0);

    const indexed = await ingestFixtureRepository(project.project.id);
    expect(indexed.ok).toBe(true);
    if (!indexed.ok) {
      return;
    }
    expect(indexed.analysis.evidence.some((item) => item.kind === "endpoint")).toBe(true);
    expect(
      indexed.analysis.files.some((row) =>
        row.endpoints.some((endpoint) => endpoint.path === "/payments/tokenize"),
      ),
    ).toBe(true);

    const aligned = runProjectAlignment(project.project.id);
    expect(aligned.ok).toBe(true);
    if (!aligned.ok) {
      return;
    }

    const byRef = Object.fromEntries(
      aligned.run.findings.map((finding) => [finding.requirementRef, finding.status]),
    );

    // Manually verified against packages/prd/fixtures/checkout-prd.md and
    // packages/github/fixtures/sample-service:
    // REQ-1 tokenize: payment_tokens schema + tokenizeCard name overlap. No supplied tests.
    // Implemented is withheld without passing tests, so this cannot be implemented.
    expect(byRef["REQ-1"]).toBe("partial");
    // REQ-2 shall not persist PAN: payment_tokens has no PAN-like columns. Not conflicting.
    expect(byRef["REQ-2"]).toBe("partial");
    // REQ-3 two clicks: sample-service has no two-click flow or tests.
    expect(byRef["REQ-3"]).toBe("missing");
    // BR-1 supervisor approval for refunds > 500: enqueue_refund name overlap only.
    expect(byRef["BR-1"]).toBe("unverified");
    // BR-2 guest checkout for digital goods: no matching indexed evidence.
    expect(byRef["BR-2"]).toBe("missing");
    expect(aligned.run.findings.every((finding) => finding.status !== "implemented")).toBe(true);
    expect(aligned.run.scores.every((score) => score.coverage.testsFabricated === false)).toBe(true);

    const product = aligned.run.scores.find((score) => score.kind === "product_alignment");
    expect(product?.score).not.toBeNull();
    expect(product?.score).toBeLessThan(100);

    const graph = architectureGraphFromAnalysis(indexed.analysis);
    expect(graph.nodes.some((node) => String(node.data.label).includes("/payments/tokenize"))).toBe(
      true,
    );

    const conversation = createConversation(project.project.id, "project");
    expect(conversation.ok).toBe(true);
    if (!conversation.ok) {
      return;
    }
    const turn = await sendCopilotMessage(
      project.project.id,
      conversation.conversation.id,
      "What is the status of REQ-1?",
    );
    expect(turn.ok).toBe(true);
    expect(listConversations(isolated.project.id)).toEqual([]);

    const report = buildOrganizationReport(getWorkspace());
    expect(report.findings.some((point) => point.count > 0)).toBe(true);
    expect(report.requirements.some((point) => point.name === "Explicit" && point.count > 0)).toBe(
      true,
    );

    const health = await healthGet();
    expect(health.status).toBe(200);
  });
});
