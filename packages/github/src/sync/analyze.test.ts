import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createGithubAppClient } from "../app/client";
import { GITHUB_APP_PERMISSIONS, readGithubAppEnv } from "../env";
import { loadFilesFromDirectory, loadSampleServiceFiles, sampleServiceCommitSha } from "../fixtures";
import { analyzeRepository } from "./analyze";
import { planCommitSync } from "./plan";

describe("repository analysis", () => {
  it("indexes a synthetic checkout service and skips binaries and dependencies", async () => {
    const files = await loadSampleServiceFiles();
    const commitSha = sampleServiceCommitSha(files);
    const result = analyzeRepository({ commitSha, files });

    expect(result.duplicate).toBe(false);
    expect(result.frameworks).toEqual(expect.arrayContaining(["Express", "Prisma"]));
    expect(result.buildSystems).toEqual(expect.arrayContaining(["Node.js"]));
    expect(result.dependencies.some((item) => item.sourcePath.endsWith("package.json"))).toBe(true);
    expect(result.languages).toEqual(expect.arrayContaining(["TypeScript", "Python", "SQL"]));
    expect(result.files.some((row) => row.file.path.startsWith("node_modules/") && !row.file.indexed)).toBe(
      true,
    );
    expect(result.files.some((row) => row.file.path.startsWith("dist/") && !row.file.indexed)).toBe(true);
    expect(result.stats.endpointCount).toBeGreaterThan(0);
    expect(result.files.some((row) => row.endpoints.some((item) => item.path === "/payments/tokenize"))).toBe(
      true,
    );
    expect(result.files.some((row) => row.endpoints.some((item) => item.framework === "Next.js"))).toBe(true);
    expect(result.files.some((row) => row.endpoints.some((item) => item.framework === "FastAPI"))).toBe(true);
    expect(result.files.some((row) => row.schemaObjects.some((item) => item.name === "orders"))).toBe(true);
    expect(result.files.some((row) => row.schemaObjects.some((item) => item.kind === "model"))).toBe(true);
    expect(result.files.some((row) => row.symbols.some((item) => item.name === "tokenizeCard"))).toBe(true);
    expect(result.evidence.every((item) => item.commitSha === commitSha && item.contentHash.length === 64)).toBe(
      true,
    );
  });

  it("skips reprocessing when the commit SHA has not changed", async () => {
    const files = await loadSampleServiceFiles();
    const commitSha = sampleServiceCommitSha(files);
    const result = analyzeRepository({
      commitSha,
      files,
      previousCommitSha: commitSha,
    });
    expect(result.duplicate).toBe(true);
    expect(result.stats.indexedCount).toBe(0);
  });

  it("plans incremental fetch from a GitHub compare payload", () => {
    const plan = planCommitSync({
      previousSha: "aaa",
      currentSha: "bbb",
      tree: [],
      changed: [
        { filename: "src/server.ts", status: "modified", sha: "1" },
        { filename: "node_modules/express/index.js", status: "added", sha: "2" },
        { filename: "src/gone.ts", status: "removed", sha: null },
      ],
    });
    expect(plan.mode).toBe("incremental");
    expect(plan.pathsToFetch).toEqual(["src/server.ts"]);
    expect(plan.pathsToDelete).toEqual(["src/gone.ts"]);
  });

  it("requests only read contents and metadata from GitHub", () => {
    expect(GITHUB_APP_PERMISSIONS).toEqual({ contents: "read", metadata: "read" });
  });

  it("indexes this package source tree as a connected repository", async () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
    const files = await loadFilesFromDirectory(root);
    const commitSha = sampleServiceCommitSha(files);
    const result = analyzeRepository({ commitSha, files });

    expect(result.stats.indexedCount).toBeGreaterThan(0);
    expect(
      result.files.some((row) => row.file.path.replaceAll("\\", "/").endsWith("src/parse/endpoints.ts")),
    ).toBe(true);
    expect(result.evidence.some((item) => item.kind === "symbol" && item.symbol === "extractEndpoints")).toBe(
      true,
    );
    expect(result.evidence.every((item) => item.commitSha === commitSha && item.contentHash.length === 64)).toBe(
      true,
    );
    expect(
      result.files.every((row) => !row.file.path.includes("node_modules") || !row.file.indexed),
    ).toBe(true);
    expect("findings" in result).toBe(false);
  });
});

const liveEnv = readGithubAppEnv();
const liveInstallationId = process.env.GITHUB_TEST_INSTALLATION_ID?.trim();

describe.skipIf(!liveEnv.configured || !liveInstallationId)("live GitHub App installation", () => {
  it("lists repositories with a read-only installation token", async () => {
    if (!liveEnv.configured || !liveInstallationId) {
      return;
    }
    const client = createGithubAppClient(liveEnv.value);
    const repos = await client.listInstallationRepositories(liveInstallationId);
    expect(Array.isArray(repos)).toBe(true);
    for (const repo of repos) {
      expect(repo.fullName.length).toBeGreaterThan(0);
    }
  });
});
