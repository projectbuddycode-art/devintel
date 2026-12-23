import { describe, expect, it } from "vitest";
import { createGithubAppClient } from "./client";
import { GITHUB_APP_PERMISSIONS, readGithubAppEnv } from "../env";
import { githubAppInstallUrl } from "./state";
import { planCommitSync } from "../sync/plan";

const env = readGithubAppEnv();
const installationId = process.env.GITHUB_TEST_INSTALLATION_ID?.trim();
const testRepo = process.env.GITHUB_TEST_REPO?.trim();

describe.skipIf(!env.configured)("live GitHub App configuration", () => {
  it("builds an installation URL for the configured slug", () => {
    if (!env.configured) {
      return;
    }
    const url = githubAppInstallUrl(env.value.appSlug, "state-token");
    expect(url).toContain(`https://github.com/apps/${env.value.appSlug}/installations/new`);
    expect(GITHUB_APP_PERMISSIONS.contents).toBe("read");
    expect(GITHUB_APP_PERMISSIONS).not.toHaveProperty("contents", "write");
  });
});

describe.skipIf(!env.configured || !installationId)("live GitHub App installation", () => {
  it("issues a read-only installation token and lists repositories", async () => {
    if (!env.configured || !installationId) {
      return;
    }
    const client = createGithubAppClient(env.value);
    const installation = await client.getInstallation(installationId);
    expect(installation.id).toBeGreaterThan(0);
    const repos = await client.listInstallationRepositories(installationId);
    expect(Array.isArray(repos)).toBe(true);
  });

  it.skipIf(!testRepo)("reads a commit and tree for the controlled test repository", async () => {
    if (!env.configured || !installationId || !testRepo) {
      return;
    }
    const client = createGithubAppClient(env.value);
    const repo = await client.getRepository(installationId, testRepo);
    const sha = await client.getCommitSha(installationId, testRepo, repo.defaultBranch);
    expect(sha.length).toBeGreaterThan(7);
    const tree = await client.getTree(installationId, testRepo, sha);
    expect(tree.some((item) => item.type === "blob")).toBe(true);
    const plan = planCommitSync({
      currentSha: sha,
      previousSha: null,
      tree,
    });
    expect(plan.mode).toBe("full");
    expect(plan.pathsToFetch.length).toBeGreaterThan(0);
  });
});
