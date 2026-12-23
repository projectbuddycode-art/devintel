import type { StoredAlignmentRun } from "@/lib/alignment-store";
import type { StoredAnalysis } from "@/lib/github-store";
import type { PromotedRequirement } from "@/lib/prd-store";
import { ALIGNMENT_STATUSES, type AlignmentFinding } from "@devintel/alignment";
import type { StoredUsage } from "@/lib/copilot-store";

export type NamedCount = {
  name: string;
  count: number;
};

export function alignmentStatusCounts(findings: readonly AlignmentFinding[]): NamedCount[] {
  return ALIGNMENT_STATUSES.map((status) => ({
    name: status,
    count: findings.filter((finding) => finding.status === status).length,
  }));
}

export function openFindingCount(findings: readonly AlignmentFinding[]): number {
  return findings.filter((finding) => finding.status !== "implemented").length;
}

export function requirementProvenanceCounts(requirements: readonly PromotedRequirement[]): NamedCount[] {
  const explicit = requirements.filter((item) => item.provenance === "explicit").length;
  const inferred = requirements.filter((item) => item.provenance === "inferred").length;
  return [
    { name: "Explicit", count: explicit },
    { name: "Inferred", count: inferred },
  ];
}

export function architectureCounts(analysis: StoredAnalysis | null): NamedCount[] {
  if (!analysis) {
    return [
      { name: "Indexed files", count: 0 },
      { name: "Endpoints", count: 0 },
      { name: "Schema objects", count: 0 },
    ];
  }
  return [
    { name: "Indexed files", count: analysis.stats.indexedCount },
    { name: "Endpoints", count: analysis.stats.endpointCount },
    { name: "Schema objects", count: analysis.stats.schemaCount },
  ];
}

export function usageTokenCounts(events: readonly StoredUsage[]): NamedCount[] {
  const input = events.reduce((sum, event) => sum + (event.inputTokens ?? 0), 0);
  const output = events.reduce((sum, event) => sum + (event.outputTokens ?? 0), 0);
  return [
    { name: "Input tokens", count: input },
    { name: "Output tokens", count: output },
  ];
}

export function hasSeries(points: readonly NamedCount[]): boolean {
  return points.some((point) => point.count > 0);
}

export function latestScores(run: StoredAlignmentRun | null): {
  productAlignment: number | null;
  engineeringHealth: number | null;
} {
  const product = run?.scores.find((score) => score.kind === "product_alignment")?.score ?? null;
  const health = run?.scores.find((score) => score.kind === "engineering_health")?.score ?? null;
  return {
    productAlignment: product,
    engineeringHealth: health,
  };
}
