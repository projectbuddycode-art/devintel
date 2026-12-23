import type { HealthStatus } from "@devintel/health";

export const REMEDIATION_STAGES = [
  { id: "detected", label: "Detected" },
  { id: "investigating", label: "Investigating" },
  { id: "fix_generated", label: "Fix generated" },
  { id: "testing", label: "Testing" },
  { id: "verification", label: "Verification" },
  { id: "approval", label: "Approval required" },
  { id: "approved", label: "Approved" },
  { id: "pull_request", label: "Pull request" },
  { id: "resolved", label: "Resolved" },
] as const;

export type RemediationStageId = (typeof REMEDIATION_STAGES)[number]["id"];

export function remediationStageForStatus(status: HealthStatus): RemediationStageId {
  switch (status) {
    case "new":
    case "confirmed":
    case "reopened":
      return "detected";
    case "investigating":
      return "investigating";
    case "fix_proposed":
    case "fix_generated":
      return "fix_generated";
    case "verification_running":
      return "testing";
    case "verification_failed":
      return "verification";
    case "awaiting_approval":
      return "approval";
    case "approved":
      return "approved";
    case "implemented":
      return "pull_request";
    case "resolved":
    case "accepted_risk":
      return "resolved";
    default:
      return "detected";
  }
}

export function stageIndex(status: HealthStatus): number {
  const current = remediationStageForStatus(status);
  return REMEDIATION_STAGES.findIndex((stage) => stage.id === current);
}
