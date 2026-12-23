import { describe, expect, it } from "vitest";
import { generateDeterministicPatch } from "./patch";
import { PRIORITY_FORMULA, scanRepositoryHealth } from "./index";
import { verifyPatchStatically } from "./verify";

const files = [
  {
    path: "src/payments.ts",
    content: `export async function tokenizeCard(pan: string): Promise<string> {
  return \`tok_\${pan.slice(-4)}\`;
}
`,
  },
  {
    path: "src/server.ts",
    content: `import express from "express";
import { tokenizeCard } from "./payments";
export const app = express();
app.post("/payments/tokenize", async (request, response) => {
  const token = await tokenizeCard(String(request.body.card));
  response.json({ token });
});
`,
  },
  {
    path: "src/app/api/webhooks/route.ts",
    content: `export async function POST(): Promise<Response> {
  return new Response("ok");
}
`,
  },
  {
    path: "db/schema.sql",
    content: `create table if not exists public.payment_tokens (
  id uuid primary key,
  order_id uuid not null references public.orders (id)
);
`,
  },
];

describe("scanRepositoryHealth", () => {
  it("reports evidence-backed issues without claiming the app is secure", () => {
    const result = scanRepositoryHealth({
      commitSha: "a".repeat(40),
      files,
      endpoints: [
        {
          method: "POST",
          path: "/payments/tokenize",
          filePath: "src/server.ts",
          framework: "Express",
        },
        {
          method: "POST",
          path: "/api/webhooks",
          filePath: "src/app/api/webhooks/route.ts",
          framework: "Next.js",
        },
      ],
      schemaObjects: [
        {
          kind: "table",
          name: "payment_tokens",
          filePath: "db/schema.sql",
          excerpt: files[3]?.content ?? "",
        },
      ],
      dependencies: [{ name: "express", version: "^4.21.0", sourcePath: "package.json" }],
      languages: ["TypeScript"],
      frameworks: ["Express"],
    });

    expect(result.findings.some((item) => item.ruleId === "api.unauthenticated-sensitive-route")).toBe(true);
    expect(result.findings.some((item) => item.ruleId === "quality.missing-input-validation")).toBe(true);
    expect(result.findings.some((item) => item.ruleId === "api.unsigned-webhook")).toBe(true);
    expect(result.findings.some((item) => item.ruleId === "testing.no-indexed-tests")).toBe(true);
    expect(result.limitations.some((item) => /not a security certification/i.test(item))).toBe(true);
    expect(PRIORITY_FORMULA).toMatch(/not a project health score/);
    const fingerprints = result.findings.map((item) => item.fingerprint);
    expect(new Set(fingerprints).size).toBe(fingerprints.length);
  });

  it("does not treat skipped dependency directories as source", () => {
    const result = scanRepositoryHealth({
      commitSha: "b".repeat(40),
      files: [{ path: "node_modules/express/index.js", content: "eval(user)" }],
      endpoints: [],
      schemaObjects: [],
      dependencies: [],
      languages: [],
      frameworks: [],
    });
    expect(result.findings.some((item) => item.ruleId === "sast.eval")).toBe(false);
  });
});

describe("deterministic patch verification", () => {
  it("clears the unsigned webhook finding after a patch and does not claim tests ran", () => {
    const scanInput = {
      commitSha: "c".repeat(40),
      files,
      endpoints: [
        {
          method: "POST",
          path: "/api/webhooks",
          filePath: "src/app/api/webhooks/route.ts",
          framework: "Next.js",
        },
      ],
      schemaObjects: [],
      dependencies: [],
      languages: ["TypeScript"],
      frameworks: [],
    };
    const scanned = scanRepositoryHealth(scanInput);
    const finding = scanned.findings.find((item) => item.ruleId === "api.unsigned-webhook");
    expect(finding).toBeTruthy();
    if (!finding) {
      return;
    }
    const patch = generateDeterministicPatch(finding, files);
    expect(patch).not.toBeNull();
    if (!patch) {
      return;
    }
    const verified = verifyPatchStatically({
      scan: scanInput,
      patch,
      fingerprint: finding.fingerprint,
    });
    expect(verified.status).toBe("passed");
    expect(verified.checks.some((check) => check.name === "unit-tests" && check.status === "skipped")).toBe(
      true,
    );
  });
});
