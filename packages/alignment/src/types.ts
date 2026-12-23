export const ALIGNMENT_STATUSES = [
  "implemented",
  "partial",
  "missing",
  "unverified",
  "conflicting",
] as const;

export type AlignmentStatus = (typeof ALIGNMENT_STATUSES)[number];

export const EVIDENCE_KINDS = [
  "endpoint",
  "schema",
  "import",
  "test",
  "prohibition",
  "architecture",
  "name",
] as const;

export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export type TestResultStatus = "passed" | "failed" | "skipped";

export type AlignmentSubject = {
  id: string;
  ref: string;
  title: string;
  statement: string;
  kind: "requirement" | "business_rule";
  acceptanceCriteria: string[];
};

export type CodeEndpoint = {
  method: string;
  path: string;
  framework: string;
  filePath: string;
  contentHash: string;
};

export type CodeSchemaObject = {
  kind: string;
  name: string;
  excerpt: string;
  filePath: string;
  contentHash: string;
};

export type CodeImport = {
  specifier: string;
  filePath: string;
  contentHash: string;
};

export type CodeSymbol = {
  name: string;
  kind: string;
  signature: string;
  filePath: string;
  contentHash: string;
};

export type CodeEvidence = {
  filePath: string;
  symbol: string | null;
  contentHash: string;
  commitSha: string;
  kind: string;
};

export type ArchitectureComponent = {
  key: string;
  name: string;
  kind: string;
};

export type TestResult = {
  name: string;
  status: TestResultStatus;
  requirementRef?: string;
};

export type AlignmentInput = {
  commitSha: string | null;
  subjects: AlignmentSubject[];
  endpoints: CodeEndpoint[];
  schemaObjects: CodeSchemaObject[];
  imports: CodeImport[];
  symbols: CodeSymbol[];
  evidence: CodeEvidence[];
  architecture: ArchitectureComponent[];
  testResults: TestResult[];
  indexedFileCount: number;
};

export type MatchedEvidence = {
  kind: EvidenceKind;
  structural: boolean;
  filePath: string | null;
  symbol: string | null;
  contentHash: string | null;
  commitSha: string | null;
  detail: string;
};

export type AlignmentFinding = {
  requirementId: string;
  requirementRef: string;
  status: AlignmentStatus;
  source: "deterministic";
  severity: "info" | "low" | "medium" | "high" | "critical";
  title: string;
  explanation: string;
  filePath: string | null;
  symbol: string | null;
  contentHash: string | null;
  commitSha: string | null;
  businessImpact: string;
  technicalImpact: string;
  confidence: number;
  recommendedCorrection: string;
  verificationSteps: string;
  evidence: MatchedEvidence[];
  aiConclusion: string | null;
};

export type ScoreCoverage = {
  requirementCount: number;
  businessRuleCount: number;
  acceptanceCriterionCount: number;
  architectureComponentCount: number;
  indexedFileCount: number;
  evidenceRecordCount: number;
  testResultCount: number;
  hasRepositoryIndex: boolean;
  hasTestResults: boolean;
  testsFabricated: false;
};

export type AlignmentScore = {
  kind: "engineering_health" | "product_alignment";
  score: number | null;
  formula: string;
  coverage: ScoreCoverage;
};

export type AlignmentResult = {
  findings: AlignmentFinding[];
  scores: AlignmentScore[];
  commitSha: string | null;
};

export const PRODUCT_ALIGNMENT_FORMULA =
  "Null when there are no approved requirements or business rules. Otherwise 100 * mean(statusWeight) over deterministic subject findings, where implemented=1, partial=0.5, unverified=0.25, missing=0, conflicting=0.";

export const ENGINEERING_HEALTH_FORMULA =
  "Null when no repository index is present. Otherwise round(40 * (1 - conflicting/n) + 30 * min(1, hashedEvidence/max(1, indexedFiles)) + 30 * testPassRate). testPassRate is 0 when no test results were supplied. Test outcomes are never fabricated.";
