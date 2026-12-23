import { describe, expect, it } from "vitest";
import { approvalIsStale, canApproveRemediation, canGenerateFix } from "./policy";

describe("remediation policy", () => {
  it("lets developers generate fixes but not approve sensitive payment changes", () => {
    expect(canGenerateFix("member")).toBe(true);
    expect(canApproveRemediation("member", false)).toBe(false);
    expect(canApproveRemediation("admin", true)).toBe(false);
    expect(canApproveRemediation("owner", true)).toBe(true);
    expect(canApproveRemediation("admin", false)).toBe(true);
  });

  it("invalidates approvals when the patch hash or base commit changes", () => {
    expect(
      approvalIsStale({
        approvedPatchHash: "aaa",
        currentPatchHash: "bbb",
        approvedBaseSha: "1",
        currentCommitSha: "1",
      }),
    ).toBe(true);
    expect(
      approvalIsStale({
        approvedPatchHash: "aaa",
        currentPatchHash: "aaa",
        approvedBaseSha: "1",
        currentCommitSha: "2",
      }),
    ).toBe(true);
    expect(
      approvalIsStale({
        approvedPatchHash: "aaa",
        currentPatchHash: "aaa",
        approvedBaseSha: "1",
        currentCommitSha: "1",
      }),
    ).toBe(false);
  });
});
