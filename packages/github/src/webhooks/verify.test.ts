import { describe, expect, it } from "vitest";
import { signGitHubPayload, verifyGitHubSignature } from "./verify";

describe("verifyGitHubSignature", () => {
  it("accepts a matching HMAC and rejects a mutated body", () => {
    const body = '{"zen":"check"}';
    const secret = "webhook-secret";
    const signature = signGitHubPayload(body, secret);
    expect(verifyGitHubSignature(body, signature, secret)).toBe(true);
    expect(verifyGitHubSignature(`${body} `, signature, secret)).toBe(false);
    expect(verifyGitHubSignature(body, "sha256=deadbeef", secret)).toBe(false);
    expect(verifyGitHubSignature(body, null, secret)).toBe(false);
  });
});
