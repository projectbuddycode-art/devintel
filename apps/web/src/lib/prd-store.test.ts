import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetCatalogStoreForTests, seedTestCatalog } from "./catalog-store";
import {
  approveRunItems,
  ingestProjectDocument,
  listApprovedRequirements,
  rejectRun,
  resetPrdStoreForTests,
} from "./prd-store";

const projectId = "11111111-1111-4111-8111-111111111111";

function markdownBytes(body: string): Uint8Array {
  return new TextEncoder().encode(body);
}

beforeEach(() => {
  seedTestCatalog();
});

afterEach(() => {
  resetPrdStoreForTests();
  resetCatalogStoreForTests();
});

describe("prd store", () => {
  it("extracts a PRD and keeps items proposed until approval", async () => {
    const result = await ingestProjectDocument({
      projectId,
      filename: "checkout.md",
      mimeType: "text/markdown",
      bytes: markdownBytes(`# Checkout

## Requirements

- REQ-1 The checkout service shall tokenize cards.

## Business rules

- BR-1 Refunds over 500 require approval.
`),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.duplicate).toBe(false);
    expect(result.run.status).toBe("awaiting_review");
    expect(result.run.items.some((item) => item.stableKey === "REQ-1")).toBe(true);
    expect(listApprovedRequirements(projectId)).toHaveLength(0);

    const approved = approveRunItems(result.run.id, ["REQ-1"]);
    expect(approved.ok).toBe(true);
    expect(listApprovedRequirements(projectId)).toHaveLength(1);
    expect(listApprovedRequirements(projectId)[0]?.provenance).toBe("explicit");
  });

  it("skips duplicate checksums without creating a new version", async () => {
    const bytes = markdownBytes("# PRD\n\n## Requirements\n\n- REQ-9 The service shall log access.\n");
    const first = await ingestProjectDocument({
      projectId,
      filename: "access.md",
      mimeType: "text/markdown",
      bytes,
    });
    const second = await ingestProjectDocument({
      projectId,
      filename: "access-copy.md",
      mimeType: "text/markdown",
      bytes,
    });
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) {
      return;
    }
    expect(second.duplicate).toBe(true);
    expect(second.run.id).toBe(first.run.id);
  });

  it("rejects a run without promoting knowledge", async () => {
    const result = await ingestProjectDocument({
      projectId,
      filename: "notes.txt",
      mimeType: "text/plain",
      bytes: markdownBytes("REQ-4 The system shall retain audit logs for 30 days."),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const rejected = rejectRun(result.run.id);
    expect(rejected.ok).toBe(true);
    if (!rejected.ok) {
      return;
    }
    expect(rejected.run.status).toBe("rejected");
    expect(listApprovedRequirements(projectId)).toHaveLength(0);
  });
});
