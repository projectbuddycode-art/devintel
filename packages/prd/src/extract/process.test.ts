import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { AiGateway } from "../ai/gateway";
import { hashFileBytes } from "../files/hash";
import { validateUpload } from "../files/validate";
import { findDuplicateChecksum, processDocument } from "./process";
import { promoteApprovedItems } from "./promote";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "../../fixtures");

function unconfiguredGateway(): AiGateway {
  return {
    configured: false,
    async completeExtraction() {
      return { ok: false, reason: "AI gateway environment variables are not set." };
    },
  };
}

describe("PRD processing", () => {
  it("rejects unsupported and oversized files", () => {
    expect(
      validateUpload({ filename: "payload.exe", mimeType: "application/octet-stream", byteSize: 12 }),
    ).toMatchObject({ ok: false });
    expect(
      validateUpload({
        filename: "prd.md",
        mimeType: "text/markdown",
        byteSize: 11 * 1024 * 1024,
      }),
    ).toMatchObject({ ok: false });
  });

  it("extracts explicit facts from a representative markdown PRD", async () => {
    const bytes = await readFile(join(fixtures, "checkout-prd.md"));
    const result = await processDocument(
      {
        filename: "checkout-prd.md",
        mimeType: "text/markdown",
        bytes,
      },
      unconfiguredGateway(),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.duplicate).toBe(false);
    expect(result.items.some((item) => item.stableKey === "REQ-1" && item.provenance === "explicit")).toBe(
      true,
    );
    expect(result.items.some((item) => item.kind === "objective" && item.stableKey === "OBJ-1")).toBe(true);
    expect(result.items.some((item) => item.kind === "business_rule" && item.stableKey === "BR-1")).toBe(
      true,
    );
    expect(result.items.some((item) => item.kind === "workflow")).toBe(true);
    expect(result.items.some((item) => item.kind === "dependency" && item.stableKey === "DEP-1")).toBe(true);
    expect(result.items.some((item) => item.kind === "ambiguity")).toBe(true);
    expect(result.items.some((item) => item.kind === "acceptance_criterion" && item.provenance === "explicit")).toBe(
      true,
    );
    expect(result.items.some((item) => item.kind === "acceptance_criterion" && item.provenance === "inferred")).toBe(
      true,
    );
    expect(result.blueprint.explicitCount).toBeGreaterThan(0);
  });

  it("detects a documented contradiction without inventing scores", async () => {
    const bytes = await readFile(join(fixtures, "ambiguous-prd.md"));
    const result = await processDocument(
      {
        filename: "ambiguous-prd.md",
        mimeType: "text/markdown",
        bytes,
      },
      unconfiguredGateway(),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.items.some((item) => item.kind === "contradiction")).toBe(true);
    expect(result.items.filter((item) => item.kind === "ambiguity").length).toBeGreaterThan(0);
  });

  it("extracts requirements from CSV", async () => {
    const bytes = await readFile(join(fixtures, "requirements.csv"));
    const result = await processDocument(
      {
        filename: "requirements.csv",
        mimeType: "text/csv",
        bytes,
      },
      unconfiguredGateway(),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.items.some((item) => item.stableKey === "REQ-10")).toBe(true);
    expect(result.items.some((item) => item.kind === "business_rule")).toBe(true);
  });

  it("skips duplicate checksums", async () => {
    const bytes = await readFile(join(fixtures, "checkout-prd.md"));
    const checksum = hashFileBytes(bytes);
    expect(findDuplicateChecksum([checksum], checksum)).toBe(true);
    const result = await processDocument(
      {
        filename: "checkout-prd.md",
        mimeType: "text/markdown",
        bytes,
        knownChecksum: checksum,
      },
      unconfiguredGateway(),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.duplicate).toBe(true);
    expect(result.items).toHaveLength(0);
  });

  it("does not promote proposed items until they are approved", async () => {
    const bytes = await readFile(join(fixtures, "checkout-prd.md"));
    const result = await processDocument(
      {
        filename: "checkout-prd.md",
        mimeType: "text/markdown",
        bytes,
      },
      unconfiguredGateway(),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const none = promoteApprovedItems(result.items, []);
    expect(none.requirements).toHaveLength(0);
    const selected = result.items.filter((item) => item.stableKey === "REQ-1").map((item) => item.stableKey);
    const promoted = promoteApprovedItems(result.items, selected);
    expect(promoted.requirements).toHaveLength(1);
    expect(promoted.requirements[0]?.provenance).toBe("explicit");
  });

  it("does not call a private AI client when the gateway is unconfigured", async () => {
    const bytes = await readFile(join(fixtures, "checkout-prd.md"));
    const result = await processDocument(
      {
        filename: "checkout-prd.md",
        mimeType: "text/markdown",
        bytes,
      },
      unconfiguredGateway(),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.stats.aiUsed).toBe(false);
    expect(result.items.every((item) => item.provenance === "explicit" || item.stableKey.startsWith("AC-GEN-"))).toBe(
      true,
    );
  });
});
