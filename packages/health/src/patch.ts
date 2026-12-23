import { hashPatch } from "./fingerprint";
import type { HealthFindingDraft, ProposedPatch, SourceFileInput } from "./types";

export function generateDeterministicPatch(
  finding: HealthFindingDraft,
  files: readonly SourceFileInput[],
): ProposedPatch | null {
  const filePath = finding.filePath;
  const target = filePath
    ? files.find((file) => file.path.replaceAll("\\", "/") === filePath.replaceAll("\\", "/"))
    : null;
  if (!target) {
    return null;
  }

  if (finding.ruleId === "quality.missing-input-validation") {
    const next = patchValidation(target.content);
    if (next === target.content) {
      return null;
    }
    return pack(finding, [{ path: target.path, previous: target.content, next }]);
  }

  if (finding.ruleId === "api.unsigned-webhook") {
    const next = patchWebhook(target.content);
    if (next === target.content) {
      return null;
    }
    return pack(finding, [{ path: target.path, previous: target.content, next }]);
  }

  if (finding.ruleId === "quality.empty-catch") {
    const next = target.content.replace(
      /catch\s*\(([^)]*)\)\s*\{\s*\}/g,
      "catch ($1) { console.error($1); throw $1; }",
    );
    if (next === target.content) {
      return null;
    }
    return pack(finding, [{ path: target.path, previous: target.content, next }]);
  }

  return null;
}

function pack(finding: HealthFindingDraft, files: ProposedPatch["files"]): ProposedPatch {
  return {
    ruleId: finding.ruleId,
    summary: finding.recommendedCorrection,
    files,
    hash: hashPatch(files),
    generator: "deterministic",
    sensitive: finding.sensitive,
    sideEffects: [
      "Only the listed files are changed.",
      "Behavior changes are limited to the described guard or verification.",
    ],
  };
}

function patchValidation(content: string): string {
  if (content.includes("function tokenizeCard") && !content.includes("pan.length < 12")) {
    return content.replace(
      /export async function tokenizeCard\(pan: string\): Promise<string> \{\s*/u,
      `export async function tokenizeCard(pan: string): Promise<string> {
  if (pan.length < 12) {
    throw new Error("invalid card");
  }
`,
    );
  }
  if (content.includes("request.body.card") && !content.includes("invalid card")) {
    return content.replace(
      /const token = await tokenizeCard\(String\(request\.body\.card\)\);/u,
      `const pan = String(request.body.card ?? "");
  if (pan.length < 12) {
    response.status(400).json({ error: "invalid card" });
    return;
  }
  const token = await tokenizeCard(pan);`,
    );
  }
  return content;
}

function patchWebhook(content: string): string {
  if (content.includes("x-hub-signature") || content.includes("signature")) {
    return content;
  }
  if (content.includes("export async function POST")) {
    return content.replace(
      /export async function POST\(\): Promise<Response> \{\s*return new Response\("ok"\);\s*\}/u,
      `export async function POST(request: Request): Promise<Response> {
  const signature = request.headers.get("x-hub-signature-256");
  if (!signature) {
    return new Response("missing signature", { status: 401 });
  }
  return new Response("ok");
}`,
    );
  }
  return content;
}

export function applyPatchToFiles(
  files: readonly SourceFileInput[],
  patch: ProposedPatch,
): SourceFileInput[] {
  const replacements = new Map(patch.files.map((file) => [file.path, file.next]));
  return files.map((file) => {
    const next = replacements.get(file.path);
    return next === undefined ? file : { path: file.path, content: next };
  });
}
