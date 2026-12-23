import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/github/setup/route";
import { readGithubAppEnv } from "@devintel/github";

const env = readGithubAppEnv();

describe.skipIf(!env.configured)("GitHub App installation callback", () => {
  it("rejects missing parameters and invalid install state", async () => {
    const missing = await GET(new Request("http://localhost/api/github/setup"));
    expect(missing.status).toBeGreaterThanOrEqual(300);
    expect(missing.status).toBeLessThan(400);
    expect(missing.headers.get("location") ?? "").toContain("github=invalid-callback");

    const invalid = await GET(
      new Request("http://localhost/api/github/setup?state=not-a-signed-state&installation_id=1"),
    );
    expect(invalid.status).toBeGreaterThanOrEqual(300);
    expect(invalid.status).toBeLessThan(400);
    expect(invalid.headers.get("location") ?? "").toContain("github=invalid-state");
  });
});
