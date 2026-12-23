import {
  ENGINEERING_HEALTH_FORMULA,
  PRODUCT_ALIGNMENT_FORMULA,
  type AlignmentFinding,
  type AlignmentInput,
  type AlignmentScore,
  type AlignmentStatus,
  type ScoreCoverage,
} from "./types";

const STATUS_WEIGHT: Record<AlignmentStatus, number> = {
  implemented: 1,
  partial: 0.5,
  unverified: 0.25,
  missing: 0,
  conflicting: 0,
};

export function coverageFrom(input: AlignmentInput): ScoreCoverage {
  return {
    requirementCount: input.subjects.filter((subject) => subject.kind === "requirement").length,
    businessRuleCount: input.subjects.filter((subject) => subject.kind === "business_rule").length,
    acceptanceCriterionCount: input.subjects.reduce(
      (sum, subject) => sum + subject.acceptanceCriteria.length,
      0,
    ),
    architectureComponentCount: input.architecture.length,
    indexedFileCount: input.indexedFileCount,
    evidenceRecordCount: input.evidence.length,
    testResultCount: input.testResults.length,
    hasRepositoryIndex: input.indexedFileCount > 0 || input.endpoints.length > 0 || input.schemaObjects.length > 0,
    hasTestResults: input.testResults.length > 0,
    testsFabricated: false,
  };
}

export function scoreAlignment(input: AlignmentInput, findings: AlignmentFinding[]): AlignmentScore[] {
  const coverage = coverageFrom(input);
  return [
    {
      kind: "product_alignment",
      score: productAlignmentScore(findings, coverage),
      formula: PRODUCT_ALIGNMENT_FORMULA,
      coverage,
    },
    {
      kind: "engineering_health",
      score: engineeringHealthScore(findings, coverage, input.testResults),
      formula: ENGINEERING_HEALTH_FORMULA,
      coverage,
    },
  ];
}

export function productAlignmentScore(
  findings: AlignmentFinding[],
  coverage: ScoreCoverage,
): number | null {
  if (coverage.requirementCount + coverage.businessRuleCount === 0) {
    return null;
  }
  if (findings.length === 0) {
    return 0;
  }
  const total = findings.reduce((sum, finding) => sum + STATUS_WEIGHT[finding.status], 0);
  return Math.round((100 * total) / findings.length);
}

export function engineeringHealthScore(
  findings: AlignmentFinding[],
  coverage: ScoreCoverage,
  testResults: AlignmentInput["testResults"],
): number | null {
  if (!coverage.hasRepositoryIndex) {
    return null;
  }
  const n = Math.max(findings.length, 1);
  const conflicting = findings.filter((finding) => finding.status === "conflicting").length;
  const integrity = 1 - conflicting / n;
  const density = Math.min(1, coverage.evidenceRecordCount / Math.max(1, coverage.indexedFileCount));
  const decided = testResults.filter((result) => result.status === "passed" || result.status === "failed");
  const passRate =
    decided.length === 0
      ? 0
      : decided.filter((result) => result.status === "passed").length / decided.length;
  return Math.round(40 * integrity + 30 * density + 30 * passRate);
}
