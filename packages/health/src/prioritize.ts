import { SEVERITY_WEIGHT, type HealthFindingDraft } from "./types";

export function priorityScore(finding: HealthFindingDraft): number {
  const exposureMultiplier = finding.exposure === "public" || finding.exploitability === "public_endpoint" ? 1.25 : 1;
  return Math.round(SEVERITY_WEIGHT[finding.severity] * finding.confidence * exposureMultiplier);
}

export function compareFindings(left: HealthFindingDraft, right: HealthFindingDraft): number {
  return priorityScore(right) - priorityScore(left);
}
