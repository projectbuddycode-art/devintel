import type { AlignmentFinding, AlignmentStatus } from "./types";

export type AccuracyReport = {
  truePositives: number;
  trueNegatives: number;
  falsePositives: number;
  falseNegatives: number;
  labeled: number;
  unmatched: string[];
};

const POSITIVE: ReadonlySet<AlignmentStatus> = new Set(["implemented", "partial"]);

export function measureAlignmentAccuracy(
  findings: readonly AlignmentFinding[],
  expected: readonly { requirementRef: string; status: AlignmentStatus }[],
): AccuracyReport {
  const byRef = new Map(findings.map((finding) => [finding.requirementRef, finding]));
  let truePositives = 0;
  let trueNegatives = 0;
  let falsePositives = 0;
  let falseNegatives = 0;
  const unmatched: string[] = [];

  for (const label of expected) {
    const actual = byRef.get(label.requirementRef);
    if (!actual) {
      unmatched.push(label.requirementRef);
      continue;
    }
    const expectedPositive = POSITIVE.has(label.status);
    const actualPositive = POSITIVE.has(actual.status);
    if (expectedPositive && actualPositive) {
      truePositives += 1;
    } else if (!expectedPositive && !actualPositive) {
      trueNegatives += 1;
    } else if (!expectedPositive && actualPositive) {
      falsePositives += 1;
    } else {
      falseNegatives += 1;
    }
  }

  return {
    truePositives,
    trueNegatives,
    falsePositives,
    falseNegatives,
    labeled: expected.length,
    unmatched,
  };
}
