import { afterEach, describe, expect, it } from "vitest";
import { resetCatalogStoreForTests, seedTestCatalog } from "./catalog-store";
import { startGithubInstallAction, startGithubInstallForWorkspaceAction } from "./github-actions";

const projectId = "11111111-1111-4111-8111-111111111111";

afterEach(() => {
  resetCatalogStoreForTests();
});

describe("github install actions", () => {
  it("does not start an App install when GitHub env is unset", async () => {
    seedTestCatalog();
    const result = await startGithubInstallAction(projectId);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toMatch(/not set|incomplete/i);
    }
  });

  it("requires a project before workspace install", async () => {
    const result = await startGithubInstallForWorkspaceAction();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toMatch(/create a project/i);
    }
  });
});
