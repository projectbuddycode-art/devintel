export const DOCUMENT_KINDS = ["prd", "spec", "brief", "other"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const REQUIREMENT_STATUSES = ["draft", "active", "deprecated"] as const;
export type RequirementStatus = (typeof REQUIREMENT_STATUSES)[number];

export const REQUIREMENT_PRIORITIES = ["p0", "p1", "p2", "p3"] as const;
export type RequirementPriority = (typeof REQUIREMENT_PRIORITIES)[number];

export const FINDING_SEVERITIES = ["info", "low", "medium", "high", "critical"] as const;
export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];

export const FINDING_STATUSES = ["open", "acknowledged", "resolved", "dismissed"] as const;
export type FindingStatusFilter = (typeof FINDING_STATUSES)[number];

export const REPORT_KINDS = [
  "delivery",
  "requirements",
  "architecture",
  "security",
  "code-quality",
  "dependencies",
  "findings",
  "health",
  "remediation",
  "verification",
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export const REPORT_KIND_LABELS: Record<ReportKind, string> = {
  delivery: "Delivery",
  requirements: "Requirements coverage",
  architecture: "Architecture",
  findings: "Alignment findings",
  health: "Software health",
  security: "Security assessment",
  "code-quality": "Code quality",
  dependencies: "Dependency health",
  remediation: "Remediation",
  verification: "Testing and verification",
};
