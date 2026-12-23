import { afterEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/github/webhook/route";
import { resetRateLimitForTests } from "@/lib/rate-limit";
import { readGithubAppEnv, signGitHubPayload } from "@devintel/github";

const env = readGithubAppEnv();

afterEach(() => {
  resetRateLimitForTests();
});

describe.skipIf(!env.configured)("signed GitHub webhook", () => {
  it("accepts a HMAC-signed ping and rejects a bad signature", async () => {
    if (!env.configured) {
      return;
    }
    const raw = JSON.stringify({ zen: "Design for failure." });
    const valid = await POST(
      new Request("http://localhost/api/github/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-hub-signature-256": signGitHubPayload(raw, env.value.webhookSecret),
          "x-github-delivery": crypto.randomUUID(),
          "x-github-event": "ping",
        },
        body: raw,
      }),
    );
    expect(valid.status).toBeLessThan(500);

    const deliveryId = crypto.randomUUID();
    const pushBody = JSON.stringify({
      after: "abc1234",
      ref: "refs/heads/main",
      repository: {
        id: 1,
        full_name: "acme/controlled",
        default_branch: "main",
        html_url: "https://github.com/acme/controlled",
      },
      installation: { id: 1 },
    });
    const first = await POST(
      new Request("http://localhost/api/github/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-hub-signature-256": signGitHubPayload(pushBody, env.value.webhookSecret),
          "x-github-delivery": deliveryId,
          "x-github-event": "push",
        },
        body: pushBody,
      }),
    );
    const second = await POST(
      new Request("http://localhost/api/github/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-hub-signature-256": signGitHubPayload(pushBody, env.value.webhookSecret),
          "x-github-delivery": deliveryId,
          "x-github-event": "push",
        },
        body: pushBody,
      }),
    );
    expect(first.status).toBeLessThan(500);
    expect(second.status).toBe(200);
    const duplicate = (await second.json()) as { duplicate?: boolean };
    expect(duplicate.duplicate).toBe(true);

    const invalid = await POST(
      new Request("http://localhost/api/github/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-hub-signature-256": "sha256=deadbeef",
          "x-github-delivery": crypto.randomUUID(),
          "x-github-event": "ping",
        },
        body: raw,
      }),
    );
    expect(invalid.status).toBe(401);
  });
});
