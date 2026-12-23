import { getLatestAlignmentRun } from "@/lib/alignment-store";
import { getLatestAnalysis, listProjectRepositories } from "@/lib/github-store";
import { listHealthWorkspace } from "@/lib/health-store";
import { listApprovedRequirements } from "@/lib/prd-store";
import type { BriefEvidence } from "@/lib/project-brief";

export function collectBriefEvidence(projectId: string): BriefEvidence {
  const repositories = listProjectRepositories(projectId);
  const analysis = getLatestAnalysis(projectId);
  const health = listHealthWorkspace(projectId);
  const requirements = listApprovedRequirements(projectId);
  const alignment = getLatestAlignmentRun(projectId);

  const repositoryStatus =
    repositories.length === 0
      ? "No repository is connected. Analysis status stays empty until source is indexed."
      : analysis
        ? `${repositories[0]?.fullName ?? "Repository"} indexed at ${analysis.commitSha.slice(0, 7)} (${analysis.stats.indexedCount} files).`
        : `${repositories.length} connected repositor${repositories.length === 1 ? "y" : "ies"} have not been indexed yet.`;

  const analysisParts: string[] = [];
  if (health.latestScan) {
    analysisParts.push(
      `Health scan stored ${health.latestScan.findingCount} findings with ${health.latestScan.limitations.length} recorded limitation${health.latestScan.limitations.length === 1 ? "" : "s"}.`,
    );
  } else {
    analysisParts.push("No health scan is stored.");
  }
  if (requirements.length > 0) {
    analysisParts.push(`${requirements.length} approved requirement${requirements.length === 1 ? "" : "s"}.`);
  }
  if (alignment) {
    analysisParts.push(`Alignment run stored ${alignment.findings.length} findings.`);
  } else {
    analysisParts.push("No alignment run is stored.");
  }

  const knownRisks = health.findings
    .filter((finding) => finding.severity === "critical" || finding.severity === "high")
    .slice(0, 5)
    .map((finding) => `${finding.title} (${finding.severity}, ${finding.impactKind}).`);

  const developmentPriorities = health.findings
    .filter((finding) => finding.status === "awaiting_approval" || finding.status === "approved")
    .slice(0, 5)
    .map((finding) => `${finding.title} is ${finding.status.replaceAll("_", " ")}.`);

  return {
    repositoryStatus,
    analysisStatus: analysisParts.join(" "),
    knownRisks,
    developmentPriorities,
  };
}
