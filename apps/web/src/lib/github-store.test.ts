import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { GithubAppClient, GithubRepository } from "@devintel/github";
import { LOCAL_ORGANIZATION_ID, resetCatalogStoreForTests, seedTestCatalog } from "./catalog-store";
import {
  applyLocalWebhookPlan,
  associateGithubRepository,
  disconnectGithubRepository,
  ingestFixtureRepository,
  indexStoredGithubRepository,
  listProjectAnalyses,
  listProjectRepositories,
  persistLocalInstallation,
  recordWebhookDelivery,
  resetGithubStoreForTests,
} from "./github-store";

const projectId = "11111111-1111-4111-8111-111111111111";
const otherProjectId = "22222222-2222-4222-8222-222222222222";

const sampleRepo: GithubRepository = {
  id: 88,
  fullName: "acme/payments",
  owner: "acme",
  name: "payments",
  defaultBranch: "main",
  htmlUrl: "https://github.com/acme/payments",
  private: true,
  description: "Payments API",
  language: "TypeScript",
};

function contentsFor(sha: string): Record<string, string> {
  if (sha === "sha-2") {
    return {
      "package.json": JSON.stringify({
        name: "payments",
        packageManager: "pnpm@9.0.0",
        dependencies: { express: "4.0.0" },
      }),
      "src/server.ts": "export function tokenizeCard() { return true; }\napp.get('/payments/tokenize', () => {});",
    };
  }
  return {
    "package.json": JSON.stringify({
      name: "payments",
      packageManager: "pnpm@9.0.0",
      dependencies: { express: "4.0.0" },
    }),
    "src/server.ts": "export function health() { return 'ok'; }\napp.get('/health', () => {});",
  };
}

function mockGithubClient(headSha: string): GithubAppClient {
  const files = contentsFor(headSha);
  return {
    async getInstallation() {
      return {
        id: 9,
        accountLogin: "acme",
        accountType: "Organization",
        repositorySelection: "selected",
        createdAt: "2026-01-01T00:00:00.000Z",
      };
    },
    async listInstallationRepositories() {
      return [sampleRepo];
    },
    async getRepository() {
      return sampleRepo;
    },
    async getCommitSha() {
      return headSha;
    },
    async getTree() {
      return Object.keys(files).map((path) => ({
        path,
        type: "blob" as const,
        sha: `${headSha}-${path}`,
        size: files[path]?.length ?? 0,
      }));
    },
    async getFileContent(_installationId, _fullName, path) {
      return files[path] ?? null;
    },
    async compare() {
      return [{ filename: "src/server.ts", status: "modified" as const, sha: "changed" }];
    },
  };
}

function connectSampleRepo() {
  const installation = persistLocalInstallation({
    organizationId: LOCAL_ORGANIZATION_ID,
    installationId: "9",
    accountLogin: "acme",
    accountType: "Organization",
    repositorySelection: "selected",
    githubCreatedAt: "2026-01-01T00:00:00.000Z",
  });
  expect(installation.ok).toBe(true);
  return associateGithubRepository({
    projectId,
    organizationId: LOCAL_ORGANIZATION_ID,
    fullName: sampleRepo.fullName,
    externalId: String(sampleRepo.id),
    installationId: "9",
    defaultBranch: sampleRepo.defaultBranch,
    htmlUrl: sampleRepo.htmlUrl,
    owner: sampleRepo.owner,
    name: sampleRepo.name,
    description: sampleRepo.description,
    language: sampleRepo.language,
    isPrivate: sampleRepo.private,
  });
}

beforeEach(() => {
  seedTestCatalog();
});

afterEach(() => {
  resetGithubStoreForTests();
  resetCatalogStoreForTests();
});

describe("github store", () => {
  it("indexes the bundled fixture without executing it", async () => {
    const result = await ingestFixtureRepository(projectId);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.repository.fullName).toBe("northstar-labs/checkout-edge");
    expect(result.analysis.stats.indexedCount).toBeGreaterThan(0);
    expect(result.analysis.evidence.some((item) => item.kind === "endpoint")).toBe(true);
    expect(result.analysis.files.some((row) => row.file.path.startsWith("node_modules/"))).toBe(true);
    expect(
      result.analysis.files.some((row) => row.file.path.startsWith("node_modules/") && row.file.indexed),
    ).toBe(false);
  });

  it("treats duplicate webhook deliveries as idempotent", () => {
    const first = recordWebhookDelivery({
      deliveryId: "del-1",
      event: "push",
      rawBody: '{"after":"abc"}',
    });
    const second = recordWebhookDelivery({
      deliveryId: "del-1",
      event: "push",
      rawBody: '{"after":"abc"}',
    });
    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
  });

  it("rejects repository association without an organization installation", () => {
    const result = associateGithubRepository({
      projectId,
      organizationId: LOCAL_ORGANIZATION_ID,
      fullName: sampleRepo.fullName,
      externalId: String(sampleRepo.id),
      installationId: "missing",
      defaultBranch: "main",
      htmlUrl: sampleRepo.htmlUrl,
    });
    expect(result.ok).toBe(false);
  });

  it("rejects cross-organization project association", () => {
    persistLocalInstallation({
      organizationId: LOCAL_ORGANIZATION_ID,
      installationId: "9",
      accountLogin: "acme",
      accountType: "Organization",
      repositorySelection: "selected",
    });
    const result = associateGithubRepository({
      projectId,
      organizationId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      fullName: sampleRepo.fullName,
      externalId: String(sampleRepo.id),
      installationId: "9",
      defaultBranch: "main",
      htmlUrl: sampleRepo.htmlUrl,
    });
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.message).toMatch(/organization/i);
  });

  it("connects a selected repository once and reports duplicates", () => {
    const first = connectSampleRepo();
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }
    expect(first.duplicate).toBe(false);
    const second = connectSampleRepo();
    expect(second.ok).toBe(true);
    if (!second.ok) {
      return;
    }
    expect(second.duplicate).toBe(true);
    expect(listProjectRepositories(projectId)).toHaveLength(1);
    expect(listProjectRepositories(otherProjectId)).toHaveLength(0);
  });

  it("indexes a connected GitHub repository from installation files", async () => {
    const connected = connectSampleRepo();
    expect(connected.ok).toBe(true);
    if (!connected.ok) {
      return;
    }
    const indexed = await indexStoredGithubRepository({
      repositoryId: connected.repository.id,
      trigger: "manual",
      client: mockGithubClient("sha-1"),
    });
    expect(indexed.ok).toBe(true);
    if (!indexed.ok) {
      return;
    }
    expect(indexed.analysis.status).toBe("succeeded");
    expect(indexed.analysis.files.some((row) => row.endpoints.some((item) => item.path === "/health"))).toBe(
      true,
    );
    expect(indexed.analysis.packageManagers).toEqual(["pnpm"]);
    expect(indexed.analysis.files.some((row) => row.file.indexed && row.file.path === "src/server.ts")).toBe(
      true,
    );
  });

  it("applies an incremental push without re-fetching unchanged manifests", async () => {
    const connected = connectSampleRepo();
    expect(connected.ok).toBe(true);
    if (!connected.ok) {
      return;
    }
    const first = await indexStoredGithubRepository({
      repositoryId: connected.repository.id,
      trigger: "manual",
      client: mockGithubClient("sha-1"),
    });
    expect(first.ok).toBe(true);
    const second = await indexStoredGithubRepository({
      repositoryId: connected.repository.id,
      trigger: "webhook",
      commitSha: "sha-2",
      client: mockGithubClient("sha-2"),
    });
    expect(second.ok).toBe(true);
    if (!second.ok) {
      return;
    }
    expect(second.analysis.mode).toBe("incremental");
    expect(second.analysis.files.some((row) => row.symbols.some((item) => item.name === "tokenizeCard"))).toBe(
      true,
    );
    expect(second.analysis.packageManagers).toEqual(["pnpm"]);
  });

  it("records failed webhook synchronization status", async () => {
    const connected = connectSampleRepo();
    expect(connected.ok).toBe(true);
    if (!connected.ok) {
      return;
    }
    const failing: GithubAppClient = {
      ...mockGithubClient("sha-1"),
      async getCommitSha() {
        throw new Error("GitHub API 401 for commits");
      },
    };
    const result = await indexStoredGithubRepository({
      repositoryId: connected.repository.id,
      trigger: "webhook",
      client: failing,
    });
    expect(result.ok).toBe(false);
    const analyses = listProjectAnalyses(projectId);
    expect(analyses[0]?.status).toBe("failed");
    expect(listProjectRepositories(projectId)[0]?.lastSyncStatus).toBe("failed");
  });

  it("revokes a repository when GitHub removes installation access", async () => {
    const connected = connectSampleRepo();
    expect(connected.ok).toBe(true);
    await applyLocalWebhookPlan({
      kind: "sync",
      installationId: "9",
      repositories: [],
      removedRepositories: [{ externalId: String(sampleRepo.id), fullName: sampleRepo.fullName }],
    });
    expect(listProjectRepositories(projectId)[0]?.status).toBe("revoked");
  });

  it("disconnects a repository from the current project only", () => {
    const connected = connectSampleRepo();
    expect(connected.ok).toBe(true);
    if (!connected.ok) {
      return;
    }
    const disconnected = disconnectGithubRepository(projectId, connected.repository.id);
    expect(disconnected.ok).toBe(true);
    expect(listProjectRepositories(projectId)[0]?.status).toBe("disconnected");
  });
});
