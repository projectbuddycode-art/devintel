import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createGitHubAppJwt } from "./jwt";

describe("createGitHubAppJwt", () => {
  it("signs an RS256 JWT for the GitHub App id", () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" });
    const key = typeof pem === "string" ? pem : pem.toString("utf8");
    const token = createGitHubAppJwt("12345", key, 1_700_000_000_000);
    const [header] = token.split(".");
    expect(header).toBeTruthy();
    const decoded = JSON.parse(Buffer.from(header ?? "", "base64url").toString("utf8")) as {
      alg: string;
    };
    expect(decoded.alg).toBe("RS256");
    expect(token.split(".").length).toBe(3);
  });
});
