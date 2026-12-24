import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createInstallState, type GithubAppClient, type GithubRepository } from "@devintel/github";
import { LOCAL_ORGANIZATION_ID, resetCatalogStoreForTests, seedTestCatalog } from "./catalog-store";
import { completeGithubAppSetup } from "./github-install";
import {
  listOrganizationInstallations,
  listProjectRepositories,
  resetGithubStoreForTests,
  seedGithubInstallationForTests,
} from "./github-store";

const projectId = "11111111-1111-4111-8111-111111111111";
const secret = "install-secret";
const env = {
  appId: "1",
  appSlug: "devintel",
  clientId: "client",
  clientSecret: secret,
  privateKey: "key",
  webhookSecret: "hook",
};

function mockClient(installationId = 44): GithubAppClient {
  const repo: GithubRepository = {
    id: 7,
    fullName: "acme/api",
    owner: "acme",
    name: "api",
    defaultBranch: "main",
    htmlUrl: "https://github.com/acme/api",
    private: true,
    description: "API",
    language: "TypeScript",
  };
  return {
    async getInstallation() {
      return {
        id: installationId,
        accountLogin: "acme",
        accountType: "Organization",
        repositorySelection: "selected",
        createdAt: "2026-02-01T00:00:00.000Z",
      };
    },
    async listInstallationRepositories() {
      return [repo];
    },
    async getRepository() {
      return repo;
    },
    async getCommitSha() {
      return "abc";
    },
    async getTree() {
      return [];
    },
    async getFileContent() {
      return null;
    },
    async compare() {
      return [];
    },
  };
}

beforeEach(() => {
  seedTestCatalog();
});

afterEach(() => {
  resetGithubStoreForTests();
  resetCatalogStoreForTests();
});

describe("completeGithubAppSetup", () => {
  it("accepts a direct setup callback without signed state", async () => {
    const result = await completeGithubAppSetup({
      origin: "https://app.example.com",
      stateValue: null,
      installationId: "44",
      setupAction: "install",
      env,
      workspace: seedTestCatalog(),
      client: mockClient(),
    });
    expect(result.location).toContain("github=installed");
    expect(result.location).toContain("/settings");
    expect(listOrganizationInstallations(LOCAL_ORGANIZATION_ID)).toHaveLength(1);
  });

  it("rejects missing callback parameters", async () => {
    const result = await completeGithubAppSetup({
      origin: "http://localhost:3000",
      stateValue: null,
      installationId: null,
      setupAction: null,
      env,
      workspace: seedTestCatalog(),
      client: mockClient(),
    });
    expect(result.location).toContain("github=invalid-callback");
  });

  it("treats a setup action without an installation as cancelled and returns to the project", async () => {
    const state = createInstallState(
      { organizationId: LOCAL_ORGANIZATION_ID, projectId },
      secret,
    );
    const result = await completeGithubAppSetup({
      origin: "http://localhost:3000",
      stateValue: state,
      installationId: null,
      setupAction: "request",
      env,
      workspace: seedTestCatalog(),
      client: mockClient(),
    });
    expect(result.location).toContain("github=cancelled");
    expect(result.location).toContain(`/projects/${projectId}/repository`);
  });

  it("rejects an invalid install state signature", async () => {
    const result = await completeGithubAppSetup({
      origin: "http://localhost:3000",
      stateValue: "not-signed",
      installationId: "44",
      setupAction: "install",
      env,
      workspace: seedTestCatalog(),
      client: mockClient(),
    });
    expect(result.location).toContain("github=invalid-state");
  });

  it("rejects a state organization that is not the current workspace", async () => {
    const state = createInstallState(
      {
        organizationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        projectId,
      },
      secret,
    );
    const result = await completeGithubAppSetup({
      origin: "http://localhost:3000",
      stateValue: state,
      installationId: "44",
      setupAction: "install",
      env,
      workspace: seedTestCatalog(),
      client: mockClient(),
    });
    expect(result.location).toContain("github=unauthorized");
  });

  it("associates the installation with the organization and does not auto-connect repositories", async () => {
    const state = createInstallState(
      {
        organizationId: LOCAL_ORGANIZATION_ID,
        projectId,
      },
      secret,
    );
    const result = await completeGithubAppSetup({
      origin: "http://localhost:3000",
      stateValue: state,
      installationId: "44",
      setupAction: "install",
      env,
      workspace: seedTestCatalog(),
      client: mockClient(44),
    });
    expect(result.location).toContain("github=installed");
    expect(result.location).toContain(`/projects/${projectId}/repository`);
    expect(listOrganizationInstallations(LOCAL_ORGANIZATION_ID)).toHaveLength(1);
    expect(listProjectRepositories(projectId)).toHaveLength(0);
  });

  it("refuses to steal an installation already linked to another organization", async () => {
    seedGithubInstallationForTests({
      id: "install-foreign",
      organizationId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      githubInstallationId: "44",
      accountLogin: "other",
      accountType: "Organization",
      repositorySelection: "selected",
      githubCreatedAt: null,
      connectedAt: new Date().toISOString(),
      disconnectedAt: null,
    });
    const state = createInstallState(
      {
        organizationId: LOCAL_ORGANIZATION_ID,
        projectId,
      },
      secret,
    );
    const result = await completeGithubAppSetup({
      origin: "http://localhost:3000",
      stateValue: state,
      installationId: "44",
      setupAction: "install",
      env,
      workspace: seedTestCatalog(),
      client: mockClient(44),
    });
    expect(result.location).toContain("github=conflict");
    expect(listOrganizationInstallations(LOCAL_ORGANIZATION_ID)).toHaveLength(0);
  });
});
