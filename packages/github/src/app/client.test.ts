import { describe, expect, it, vi } from "vitest";
import { generateKeyPairSync } from "node:crypto";
import { createGithubAppClient, createGithubRemediationClient } from "./client";
import { GITHUB_APP_PERMISSIONS, GITHUB_APP_REMEDIATION_PERMISSIONS } from "../env";

function testPrivateKey(): string {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" });
  return typeof pem === "string" ? pem : pem.toString("utf8");
}

function env() {
  return {
    appId: "1",
    appSlug: "devintel",
    clientId: "client",
    clientSecret: "secret",
    privateKey: testPrivateKey(),
    webhookSecret: "hook",
  };
}

function repoPayload(id: number, fullName: string) {
  const [owner, name] = fullName.split("/");
  return {
    id,
    full_name: fullName,
    name,
    owner: { login: owner },
    default_branch: "main",
    html_url: `https://github.com/${fullName}`,
    private: true,
    description: "API service",
    language: "TypeScript",
  };
}

describe("createGithubAppClient", () => {
  it("requests an installation token with contents and metadata read only", async () => {
    const fetchImpl: typeof fetch = vi.fn(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/access_tokens") && init?.method === "POST") {
        expect(JSON.parse(String(init.body))).toEqual({ permissions: GITHUB_APP_PERMISSIONS });
        return new Response(JSON.stringify({ token: "ghs_test" }), { status: 201 });
      }
      if (url.includes("/installation/repositories")) {
        return new Response(JSON.stringify({ repositories: [repoPayload(11, "northstar-labs/platform-api")] }), {
          status: 200,
        });
      }
      return new Response("not found", { status: 404 });
    });

    const client = createGithubAppClient(env(), fetchImpl);
    const repos = await client.listInstallationRepositories("99");
    expect(repos).toEqual([
      {
        id: 11,
        fullName: "northstar-labs/platform-api",
        owner: "northstar-labs",
        name: "platform-api",
        defaultBranch: "main",
        htmlUrl: "https://github.com/northstar-labs/platform-api",
        private: true,
        description: "API service",
        language: "TypeScript",
      },
    ]);
    expect(GITHUB_APP_PERMISSIONS).not.toHaveProperty("contents", "write");
  });

  it("paginates installation repositories using Link rel=next", async () => {
    const fetchImpl: typeof fetch = vi.fn(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/access_tokens") && init?.method === "POST") {
        return new Response(JSON.stringify({ token: "ghs_test" }), { status: 201 });
      }
      if (url.includes("&page=1")) {
        return new Response(JSON.stringify({ repositories: [repoPayload(1, "acme/one")] }), {
          status: 200,
          headers: {
            link: '<https://api.github.com/installation/repositories?per_page=100&page=2>; rel="next"',
          },
        });
      }
      if (url.includes("&page=2")) {
        return new Response(JSON.stringify({ repositories: [repoPayload(2, "acme/two")] }), {
          status: 200,
        });
      }
      return new Response("not found", { status: 404 });
    });

    const client = createGithubAppClient(env(), fetchImpl);
    const repos = await client.listInstallationRepositories("99");
    expect(repos.map((row) => row.fullName)).toEqual(["acme/one", "acme/two"]);
  });

  it("retries once after a 401 by minting a new installation token", async () => {
    let tokenCalls = 0;
    let repoCalls = 0;
    const fetchImpl: typeof fetch = vi.fn(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/access_tokens") && init?.method === "POST") {
        tokenCalls += 1;
        return new Response(JSON.stringify({ token: `ghs_${tokenCalls}` }), { status: 201 });
      }
      if (url.includes("/installation/repositories")) {
        repoCalls += 1;
        if (repoCalls === 1) {
          return new Response("expired", { status: 401 });
        }
        return new Response(JSON.stringify({ repositories: [repoPayload(3, "acme/retry")] }), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    });

    const client = createGithubAppClient(env(), fetchImpl);
    const repos = await client.listInstallationRepositories("99");
    expect(tokenCalls).toBe(2);
    expect(repos[0]?.fullName).toBe("acme/retry");
  });

  it("surfaces Retry-After on GitHub rate-limit responses", async () => {
    const fetchImpl: typeof fetch = vi.fn(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/access_tokens") && init?.method === "POST") {
        return new Response(JSON.stringify({ token: "ghs_test" }), { status: 201 });
      }
      return new Response("slow down", { status: 429, headers: { "retry-after": "12" } });
    });
    const client = createGithubAppClient(env(), fetchImpl);
    await expect(client.listInstallationRepositories("99")).rejects.toThrow(/retry-after=12/);
  });
});

describe("createGithubRemediationClient", () => {
  it("requests write contents and pull requests only for remediation tokens", async () => {
    const fetchImpl: typeof fetch = vi.fn(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/access_tokens") && init?.method === "POST") {
        expect(JSON.parse(String(init.body))).toEqual({
          permissions: GITHUB_APP_REMEDIATION_PERMISSIONS,
        });
        return new Response(JSON.stringify({ token: "ghs_write" }), { status: 201 });
      }
      if (url.endsWith("/git/refs") && init?.method === "POST") {
        return new Response(JSON.stringify({ object: { sha: "abc" } }), { status: 201 });
      }
      return new Response("not found", { status: 404 });
    });
    const client = createGithubRemediationClient(env(), fetchImpl);
    const created = await client.createBranch("99", "acme/one", "devintel/health/fix", "abc");
    expect(created.ref).toBe("refs/heads/devintel/health/fix");
    expect(GITHUB_APP_PERMISSIONS).toEqual({ contents: "read", metadata: "read" });
    expect(GITHUB_APP_REMEDIATION_PERMISSIONS.contents).toBe("write");
  });
});
