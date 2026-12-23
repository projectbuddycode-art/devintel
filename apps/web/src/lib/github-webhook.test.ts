import { afterEach, describe, expect, it } from "vitest";
import { signGitHubPayload } from "@devintel/github";
import { POST } from "@/app/api/github/webhook/route";
import { resetGithubStoreForTests } from "./github-store";
import { resetRateLimitForTests } from "./rate-limit";

const webhookSecret = "webhook-secret";

function githubEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    GITHUB_APP_ID: "1",
    GITHUB_APP_SLUG: "devintel",
    GITHUB_CLIENT_ID: "client",
    GITHUB_CLIENT_SECRET: "secret",
    GITHUB_APP_PRIVATE_KEY: "not-a-real-key",
    GITHUB_WEBHOOK_SECRET: webhookSecret,
  };
}

async function postWebhook(
  event: string,
  body: string,
  extraHeaders: Record<string, string> = {},
): Promise<Response> {
  const previous = { ...process.env };
  Object.assign(process.env, githubEnv());
  try {
    return await POST(
      new Request("http://localhost/api/github/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-github-event": event,
          "x-github-delivery": extraHeaders["x-github-delivery"] ?? "delivery-1",
          "x-hub-signature-256": signGitHubPayload(body, webhookSecret),
          ...extraHeaders,
        },
        body,
      }),
    );
  } finally {
    for (const key of Object.keys(process.env)) {
      if (!(key in previous)) {
        delete process.env[key];
      }
    }
    Object.assign(process.env, previous);
  }
}

afterEach(() => {
  resetRateLimitForTests();
  resetGithubStoreForTests();
});

describe("GitHub webhook route", () => {
  it("returns 503 when the GitHub App is unconfigured", async () => {
    const response = await POST(
      new Request("http://localhost/api/github/webhook", {
        method: "POST",
        body: "{}",
      }),
    );
    expect(response.status).toBe(503);
  });

  it("rejects an invalid HMAC signature", async () => {
    const previous = { ...process.env };
    Object.assign(process.env, githubEnv());
    try {
      const response = await POST(
        new Request("http://localhost/api/github/webhook", {
          method: "POST",
          headers: {
            "x-github-event": "ping",
            "x-github-delivery": "delivery-sig",
            "x-hub-signature-256": "sha256=deadbeef",
          },
          body: "{}",
        }),
      );
      expect(response.status).toBe(401);
    } finally {
      for (const key of Object.keys(process.env)) {
        if (!(key in previous)) {
          delete process.env[key];
        }
      }
      Object.assign(process.env, previous);
    }
  });

  it("accepts a signed ping and is idempotent for the same delivery id", async () => {
    const body = JSON.stringify({ zen: "check" });
    const first = await postWebhook("ping", body, { "x-github-delivery": "dup-1" });
    const second = await postWebhook("ping", body, { "x-github-delivery": "dup-1" });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ ok: true, duplicate: true });
  });
});
