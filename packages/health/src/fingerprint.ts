import { createHash } from "node:crypto";

export function fingerprintFinding(input: {
  ruleId: string;
  filePath: string | null;
  symbol: string | null;
  startLine: number | null;
}): string {
  return createHash("sha256")
    .update(
      `${input.ruleId}|${input.filePath ?? ""}|${input.symbol ?? ""}|${input.startLine ?? ""}`,
    )
    .digest("hex");
}

export function hashPatch(files: readonly { path: string; next: string }[]): string {
  const payload = files
    .map((file) => `${file.path}\n${file.next}`)
    .sort()
    .join("\n--\n");
  return createHash("sha256").update(payload).digest("hex");
}

export function lineNumber(content: string, index: number): number {
  if (index <= 0) {
    return 1;
  }
  return content.slice(0, index).split("\n").length;
}

export function excerptAround(content: string, index: number, length = 80): string {
  const start = Math.max(0, index - 40);
  const end = Math.min(content.length, index + length);
  return content.slice(start, end).replaceAll(/\s+/g, " ").trim();
}
