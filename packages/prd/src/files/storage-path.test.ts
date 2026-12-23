import { describe, expect, it } from "vitest";
import { PRD_STORAGE_BUCKET, projectDocumentStoragePath } from "./storage-path";

describe("projectDocumentStoragePath", () => {
  it("scopes objects to org, project, and checksum", () => {
    expect(PRD_STORAGE_BUCKET).toBe("project-documents");
    expect(
      projectDocumentStoragePath({
        organizationId: "org-1",
        projectId: "proj-1",
        checksum: "abc123",
        filename: "Q1 PRD (final).pdf",
      }),
    ).toBe("org-1/proj-1/abc123/Q1_PRD_final_.pdf");
  });
});
