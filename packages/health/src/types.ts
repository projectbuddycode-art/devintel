export const HEALTH_CATEGORIES = [
  "security",
  "dependency",
  "secret",
  "quality",
  "performance",
  "database",
  "api",
  "testing",
  "reliability",
] as const;

export type HealthCategory = (typeof HEALTH_CATEGORIES)[number];

export const HEALTH_SEVERITIES = ["info", "low", "medium", "high", "critical"] as const;

export type HealthSeverity = (typeof HEALTH_SEVERITIES)[number];

export const HEALTH_STATUSES = [
  "new",
  "confirmed",
  "investigating",
  "fix_proposed",
  "fix_generated",
  "verification_running",
  "verification_failed",
  "awaiting_approval",
  "approved",
  "implemented",
  "resolved",
  "reopened",
  "accepted_risk",
] as const;

export type HealthStatus = (typeof HEALTH_STATUSES)[number];

export const EVIDENCE_TYPES = ["static_pattern", "dependency_advisory", "schema", "test_inventory", "scan_tool"] as const;

export type HealthEvidenceType = (typeof EVIDENCE_TYPES)[number];

export const IMPACT_KINDS = ["measured", "plausible", "estimated"] as const;

export type ImpactKind = (typeof IMPACT_KINDS)[number];

export const SENSITIVE_RULE_FAMILIES = [
  "secret",
  "authentication",
  "authorization",
  "cryptography",
  "payment",
  "migration",
] as const;

export type SourceFileInput = {
  path: string;
  content: string;
};

export type EndpointInput = {
  method: string;
  path: string;
  filePath: string;
  framework: string;
};

export type SchemaInput = {
  kind: string;
  name: string;
  filePath: string;
  excerpt: string;
};

export type DeclaredDependencyInput = {
  name: string;
  version: string | null;
  sourcePath: string;
};

export type HealthScanInput = {
  commitSha: string;
  files: SourceFileInput[];
  endpoints: EndpointInput[];
  schemaObjects: SchemaInput[];
  dependencies: DeclaredDependencyInput[];
  languages: string[];
  frameworks: string[];
};

export type HealthFindingDraft = {
  fingerprint: string;
  ruleId: string;
  category: HealthCategory;
  title: string;
  businessExplanation: string;
  technicalExplanation: string;
  severity: HealthSeverity;
  confidence: number;
  evidenceType: HealthEvidenceType;
  filePath: string | null;
  startLine: number | null;
  endLine: number | null;
  symbol: string | null;
  rootCause: string;
  businessImpact: string;
  operationalImpact: string;
  recommendedCorrection: string;
  detectionSource: string;
  exploitability: "unknown" | "local" | "network" | "public_endpoint";
  exposure: "unknown" | "internal" | "authenticated" | "public";
  sensitive: boolean;
  impactKind: ImpactKind;
  evidenceExcerpt: string | null;
};

export type HealthScanResult = {
  commitSha: string;
  findings: HealthFindingDraft[];
  stats: {
    findingCount: number;
    bySeverity: Record<HealthSeverity, number>;
    byCategory: Record<HealthCategory, number>;
    skippedTools: { id: string; reason: string }[];
  };
  limitations: string[];
};

export type PatchFile = {
  path: string;
  previous: string;
  next: string;
};

export type ProposedPatch = {
  ruleId: string;
  summary: string;
  files: PatchFile[];
  hash: string;
  generator: "deterministic" | "ai";
  sensitive: boolean;
  sideEffects: string[];
};

export type VerificationCheck = {
  name: string;
  command: string | null;
  status: "passed" | "failed" | "skipped";
  detail: string;
};

export type VerificationOutcome = {
  patchHash: string;
  status: "passed" | "failed" | "unavailable";
  checks: VerificationCheck[];
  environment: "static-rescan" | "unconfigured";
  limitations: string[];
};

export const SEVERITY_WEIGHT: Record<HealthSeverity, number> = {
  critical: 100,
  high: 70,
  medium: 40,
  low: 15,
  info: 5,
};

export const PRIORITY_FORMULA =
  "priority = severityWeight * confidence * exposureMultiplier. Weights: critical=100, high=70, medium=40, low=15, info=5. exposureMultiplier is 1.25 for public endpoints, otherwise 1. This is a ranking aid, not a project health score.";
