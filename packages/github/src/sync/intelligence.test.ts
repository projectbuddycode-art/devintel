import { describe, expect, it } from "vitest";
import { loadSampleServiceFiles, sampleServiceCommitSha } from "../fixtures";
import { analyzeRepository } from "./analyze";
import { summarizeRepositoryIntelligence } from "./intelligence";

describe("summarizeRepositoryIntelligence", () => {
  it("derives stack and API evidence from indexed files only", async () => {
    const files = await loadSampleServiceFiles();
    const analysis = analyzeRepository({
      commitSha: sampleServiceCommitSha(files),
      files,
    });
    const intelligence = summarizeRepositoryIntelligence(analysis);

    expect(intelligence.stack.frameworks).toEqual(expect.arrayContaining(["Express", "Prisma"]));
    expect(intelligence.stack.buildSystems).toEqual(expect.arrayContaining(["Node.js"]));
    expect(intelligence.apis.some((item) => item.label.includes("/payments/tokenize"))).toBe(true);
    expect(intelligence.database.some((item) => item.label.includes("orders"))).toBe(true);
    expect(intelligence.businessLogic.some((item) => item.label === "tokenizeCard" && item.line !== null)).toBe(
      true,
    );
    expect(intelligence.skipped.some((item) => item.filePath.startsWith("node_modules/"))).toBe(true);
    expect(intelligence.overview.indexedCount).toBe(analysis.stats.indexedCount);
  });
});
