import { createGitHubAppJwt } from "./jwt";
import type { GithubAppEnv } from "../env";
import { GITHUB_APP_PERMISSIONS, GITHUB_APP_REMEDIATION_PERMISSIONS } from "../env";

const API = "https://api.github.com";

export type GithubRepository = {
  id: number;
  fullName: string;
  owner: string;
  name: string;
  defaultBranch: string;
  htmlUrl: string;
  private: boolean;
  description: string | null;
  language: string | null;
};

export type GithubTreeItem = {
  path: string;
  type: "blob" | "tree" | "commit";
  sha: string;
  size?: number;
};

export type GithubCompareFile = {
  filename: string;
  status: "added" | "removed" | "modified" | "renamed" | "copied" | "changed" | "unchanged";
  sha: string | null;
};

type GithubFetch = typeof fetch;

export class GitHubAuthError extends Error {
  public override readonly name = "GitHubAuthError";
}

export type GithubAppClient = {
  listInstallationRepositories(installationId: string): Promise<GithubRepository[]>;
  getInstallation(installationId: string): Promise<{
    id: number;
    accountLogin: string;
    accountType: "User" | "Organization";
    repositorySelection: "all" | "selected";
    createdAt: string | null;
  }>;
  getRepository(installationId: string, fullName: string): Promise<GithubRepository>;
  getCommitSha(installationId: string, fullName: string, ref: string): Promise<string>;
  getTree(installationId: string, fullName: string, sha: string): Promise<GithubTreeItem[]>;
  getFileContent(
    installationId: string,
    fullName: string,
    path: string,
    ref: string,
  ): Promise<string | null>;
  compare(
    installationId: string,
    fullName: string,
    base: string,
    head: string,
  ): Promise<GithubCompareFile[]>;
};

export type GithubPullRequest = {
  number: number;
  htmlUrl: string;
  head: string;
  base: string;
};

export type GithubRemediationClient = {
  createBranch(
    installationId: string,
    fullName: string,
    branch: string,
    sha: string,
  ): Promise<{ ref: string; sha: string }>;
  putFile(input: {
    installationId: string;
    fullName: string;
    path: string;
    content: string;
    branch: string;
    message: string;
  }): Promise<{ path: string; sha: string }>;
  createPullRequest(input: {
    installationId: string;
    fullName: string;
    title: string;
    body: string;
    head: string;
    base: string;
  }): Promise<GithubPullRequest>;
};

async function githubJson(
  url: string,
  token: string,
  fetchImpl: GithubFetch,
): Promise<{ body: unknown; link: string | null; status: number }> {
  const response = await fetchImpl(url, {
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "devintel-github-app",
    },
  });
  if (response.status === 401) {
    throw new GitHubAuthError(`GitHub API 401 for ${url}`);
  }
  if (!response.ok) {
    const retryAfter = response.headers.get("retry-after");
    throw new Error(
      `GitHub API ${response.status} for ${url}${retryAfter ? `; retry-after=${retryAfter}` : ""}`,
    );
  }
  return {
    body: await response.json(),
    link: response.headers.get("link"),
    status: response.status,
  };
}

async function githubMutate(
  url: string,
  token: string,
  fetchImpl: GithubFetch,
  method: "POST" | "PUT" | "GET",
  body?: unknown,
): Promise<{ body: unknown; status: number }> {
  const headers: Record<string, string> = {
    authorization: `Bearer ${token}`,
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": "devintel-github-app",
  };
  if (body !== undefined) {
    headers["content-type"] = "application/json";
  }
  const response = await fetchImpl(url, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (response.status === 401) {
    throw new GitHubAuthError(`GitHub API 401 for ${url}`);
  }
  if (!response.ok) {
    const retryAfter = response.headers.get("retry-after");
    const text = await response.text();
    throw new Error(
      `GitHub API ${response.status} for ${url}${retryAfter ? `; retry-after=${retryAfter}` : ""}: ${text.slice(0, 300)}`,
    );
  }
  if (response.status === 204) {
    return { body: null, status: response.status };
  }
  return {
    body: await response.json(),
    status: response.status,
  };
}

export function createGithubAppClient(
  env: GithubAppEnv,
  fetchImpl: GithubFetch = fetch,
): GithubAppClient {
  const tokenCache = new Map<string, string>();

  async function installationToken(installationId: string, force = false): Promise<string> {
    const cached = tokenCache.get(installationId);
    if (cached && !force) {
      return cached;
    }
    const jwt = createGitHubAppJwt(env.appId, env.privateKey);
    const response = await fetchImpl(`${API}/app/installations/${installationId}/access_tokens`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${jwt}`,
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        "user-agent": "devintel-github-app",
        "content-type": "application/json",
      },
      body: JSON.stringify({ permissions: GITHUB_APP_PERMISSIONS }),
    });
    if (!response.ok) {
      throw new Error(`GitHub installation token request failed (${response.status}).`);
    }
    const body: unknown = await response.json();
    if (typeof body !== "object" || body === null || !("token" in body)) {
      throw new Error("GitHub installation token response was invalid.");
    }
    const token = (body as { token: unknown }).token;
    if (typeof token !== "string") {
      throw new Error("GitHub installation token was missing.");
    }
    tokenCache.set(installationId, token);
    return token;
  }

  async function withInstallationJson(
    installationId: string,
    url: string,
  ): Promise<{ body: unknown; link: string | null }> {
    const token = await installationToken(installationId);
    try {
      return await githubJson(url, token, fetchImpl);
    } catch (error) {
      if (!(error instanceof GitHubAuthError)) {
        throw error;
      }
      const refreshed = await installationToken(installationId, true);
      return githubJson(url, refreshed, fetchImpl);
    }
  }

  return {
    async getInstallation(installationId) {
      const jwt = createGitHubAppJwt(env.appId, env.privateKey);
      const { body } = await githubJson(`${API}/app/installations/${installationId}`, jwt, fetchImpl);
      const record = asRecord(body);
      const account = asRecord(record["account"]);
      const accountType = account["type"] === "Organization" ? "Organization" : "User";
      return {
        id: Number(record["id"]),
        accountLogin: String(account["login"] ?? ""),
        accountType,
        repositorySelection: record["repository_selection"] === "all" ? "all" : "selected",
        createdAt: typeof record["created_at"] === "string" ? record["created_at"] : null,
      };
    },

    async listInstallationRepositories(installationId) {
      const collected: GithubRepository[] = [];
      let page = 1;
      while (page <= 20) {
        const { body, link } = await withInstallationJson(
          installationId,
          `${API}/installation/repositories?per_page=100&page=${page}`,
        );
        const record = asRecord(body);
        const repos = Array.isArray(record["repositories"]) ? record["repositories"] : [];
        collected.push(...repos.map(mapRepository));
        if (!linkHasNext(link) || repos.length === 0) {
          break;
        }
        page += 1;
      }
      return collected;
    },

    async getRepository(installationId, fullName) {
      const { body } = await withInstallationJson(installationId, `${API}/repos/${fullName}`);
      return mapRepository(body);
    },

    async getCommitSha(installationId, fullName, ref) {
      const { body } = await withInstallationJson(
        installationId,
        `${API}/repos/${fullName}/commits/${encodeURIComponent(ref)}`,
      );
      const sha = asRecord(body)["sha"];
      if (typeof sha !== "string") {
        throw new Error("GitHub commit SHA was missing.");
      }
      return sha;
    },

    async getTree(installationId, fullName, sha) {
      const { body } = await withInstallationJson(
        installationId,
        `${API}/repos/${fullName}/git/trees/${sha}?recursive=1`,
      );
      if (asRecord(body)["truncated"] === true) {
        throw new Error("GitHub tree is truncated; refusing an incomplete index.");
      }
      const tree = asRecord(body)["tree"];
      if (!Array.isArray(tree)) {
        return [];
      }
      return tree.flatMap((item) => {
        const row = asRecord(item);
        const path = row["path"];
        const type = row["type"];
        const itemSha = row["sha"];
        if (typeof path !== "string" || typeof itemSha !== "string") {
          return [];
        }
        if (type !== "blob" && type !== "tree" && type !== "commit") {
          return [];
        }
        const size = row["size"];
        return [
          {
            path,
            type,
            sha: itemSha,
            ...(typeof size === "number" ? { size } : {}),
          },
        ];
      });
    },

    async getFileContent(installationId, fullName, path, ref) {
      const request = async (token: string): Promise<Response> =>
        fetchImpl(
          `${API}/repos/${fullName}/contents/${encodeUriPath(path)}?ref=${encodeURIComponent(ref)}`,
          {
            headers: {
              authorization: `Bearer ${token}`,
              accept: "application/vnd.github.raw",
              "x-github-api-version": "2022-11-28",
              "user-agent": "devintel-github-app",
            },
          },
        );
      let response = await request(await installationToken(installationId));
      if (response.status === 401) {
        response = await request(await installationToken(installationId, true));
      }
      if (response.status === 404) {
        return null;
      }
      if (!response.ok) {
        const retryAfter = response.headers.get("retry-after");
        throw new Error(
          `GitHub file fetch failed (${response.status})${retryAfter ? `; retry-after=${retryAfter}` : ""}.`,
        );
      }
      return response.text();
    },

    async compare(installationId, fullName, base, head) {
      const { body } = await withInstallationJson(
        installationId,
        `${API}/repos/${fullName}/compare/${base}...${head}`,
      );
      const files = asRecord(body)["files"];
      if (!Array.isArray(files)) {
        return [];
      }
      return files.flatMap((item) => {
        const row = asRecord(item);
        const filename = row["filename"];
        if (typeof filename !== "string") {
          return [];
        }
        const status = asCompareStatus(row["status"]);
        const sha = typeof row["sha"] === "string" ? row["sha"] : null;
        return [{ filename, status, sha }];
      });
    },
  };
}

export function createGithubRemediationClient(
  env: GithubAppEnv,
  fetchImpl: GithubFetch = fetch,
): GithubRemediationClient {
  const tokenCache = new Map<string, string>();

  async function installationToken(installationId: string, force = false): Promise<string> {
    const cached = tokenCache.get(installationId);
    if (cached && !force) {
      return cached;
    }
    const jwt = createGitHubAppJwt(env.appId, env.privateKey);
    const response = await fetchImpl(`${API}/app/installations/${installationId}/access_tokens`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${jwt}`,
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        "user-agent": "devintel-github-app",
        "content-type": "application/json",
      },
      body: JSON.stringify({ permissions: GITHUB_APP_REMEDIATION_PERMISSIONS }),
    });
    if (!response.ok) {
      throw new Error(
        `GitHub remediation token request failed (${response.status}). The App needs contents:write and pull_requests:write.`,
      );
    }
    const body: unknown = await response.json();
    if (typeof body !== "object" || body === null || !("token" in body)) {
      throw new Error("GitHub installation token response was invalid.");
    }
    const token = (body as { token: unknown }).token;
    if (typeof token !== "string") {
      throw new Error("GitHub installation token was missing.");
    }
    tokenCache.set(installationId, token);
    return token;
  }

  async function withWrite<T>(
    installationId: string,
    run: (token: string) => Promise<T>,
  ): Promise<T> {
    try {
      return await run(await installationToken(installationId));
    } catch (error) {
      if (!(error instanceof GitHubAuthError)) {
        throw error;
      }
      return run(await installationToken(installationId, true));
    }
  }

  return {
    async createBranch(installationId, fullName, branch, sha) {
      return withWrite(installationId, async (token) => {
        const { body } = await githubMutate(
          `${API}/repos/${fullName}/git/refs`,
          token,
          fetchImpl,
          "POST",
          { ref: `refs/heads/${branch}`, sha },
        );
        const record = asRecord(body);
        const object = asRecord(record["object"]);
        const objectSha = typeof object["sha"] === "string" ? object["sha"] : sha;
        return { ref: `refs/heads/${branch}`, sha: objectSha };
      });
    },

    async putFile(input) {
      return withWrite(input.installationId, async (token) => {
        let existingSha: string | undefined;
        const existing = await fetchImpl(
          `${API}/repos/${input.fullName}/contents/${encodeUriPath(input.path)}?ref=${encodeURIComponent(input.branch)}`,
          {
            headers: {
              authorization: `Bearer ${token}`,
              accept: "application/vnd.github+json",
              "x-github-api-version": "2022-11-28",
              "user-agent": "devintel-github-app",
            },
          },
        );
        if (existing.ok) {
          const payload: unknown = await existing.json();
          const sha = asRecord(payload)["sha"];
          if (typeof sha === "string") {
            existingSha = sha;
          }
        }
        const { body } = await githubMutate(
          `${API}/repos/${input.fullName}/contents/${encodeUriPath(input.path)}`,
          token,
          fetchImpl,
          "PUT",
          {
            message: input.message,
            content: Buffer.from(input.content, "utf8").toString("base64"),
            branch: input.branch,
            ...(existingSha ? { sha: existingSha } : {}),
          },
        );
        const content = asRecord(asRecord(body)["content"]);
        const sha = typeof content["sha"] === "string" ? content["sha"] : "";
        return { path: input.path, sha };
      });
    },

    async createPullRequest(input) {
      return withWrite(input.installationId, async (token) => {
        const { body } = await githubMutate(
          `${API}/repos/${input.fullName}/pulls`,
          token,
          fetchImpl,
          "POST",
          {
            title: input.title,
            body: input.body,
            head: input.head,
            base: input.base,
          },
        );
        const record = asRecord(body);
        const number = record["number"];
        const htmlUrl = record["html_url"];
        if (typeof number !== "number" || typeof htmlUrl !== "string") {
          throw new Error("GitHub pull request response was incomplete.");
        }
        return {
          number,
          htmlUrl,
          head: input.head,
          base: input.base,
        };
      });
    },
  };
}

function mapRepository(value: unknown): GithubRepository {
  const row = asRecord(value);
  const fullName = String(row["full_name"] ?? "");
  const ownerRecord = asRecord(row["owner"]);
  const ownerFromAccount = typeof ownerRecord["login"] === "string" ? ownerRecord["login"] : "";
  const [ownerFromName, nameFromFull] = fullName.split("/");
  const name = typeof row["name"] === "string" && row["name"].length > 0 ? row["name"] : (nameFromFull ?? "");
  return {
    id: Number(row["id"]),
    fullName,
    owner: ownerFromAccount || ownerFromName || "",
    name,
    defaultBranch: String(row["default_branch"] ?? "main"),
    htmlUrl: String(row["html_url"] ?? ""),
    private: Boolean(row["private"]),
    description: typeof row["description"] === "string" ? row["description"] : null,
    language: typeof row["language"] === "string" ? row["language"] : null,
  };
}

function linkHasNext(link: string | null): boolean {
  if (!link) {
    return false;
  }
  return /rel=["']next["']/.test(link);
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null) {
    return {};
  }
  return value as Record<string, unknown>;
}

function encodeUriPath(path: string): string {
  return path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function asCompareStatus(value: unknown): GithubCompareFile["status"] {
  switch (value) {
    case "added":
    case "removed":
    case "modified":
    case "renamed":
    case "copied":
    case "changed":
    case "unchanged":
      return value;
    default:
      return "modified";
  }
}
