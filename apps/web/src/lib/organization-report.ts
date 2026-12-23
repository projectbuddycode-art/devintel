import { getLatestAlignmentRun } from "@/lib/alignment-store";
import { listUsage } from "@/lib/copilot-store";
import { getLatestAnalysis } from "@/lib/github-store";
import { listOrganizationHealth } from "@/lib/health-store";
import {
  alignmentStatusCounts,
  architectureCounts,
  requirementProvenanceCounts,
  usageTokenCounts,
  type NamedCount,
} from "@/lib/organization-metrics";
import { listApprovedRequirements } from "@/lib/prd-store";
import type { WorkspaceSnapshot } from "@/lib/workspace";
import type { ReportKind } from "@/lib/catalog";
import { HEALTH_SEVERITIES } from "@devintel/health";

export type OrganizationReportData = {
  generatedAt: string;
  organizationName: string;
  projectCount: number;
  executiveSummary: string;
  limitations: string[];
  delivery: NamedCount[];
  requirements: NamedCount[];
  architecture: NamedCount[];
  findings: NamedCount[];
  health: NamedCount[];
  security: NamedCount[];
  "code-quality": NamedCount[];
  dependencies: NamedCount[];
  remediation: NamedCount[];
  verification: NamedCount[];
  usage: NamedCount[];
  summaries: Record<ReportKind, string>;
};

function mergeCounts(series: NamedCount[][]): NamedCount[] {
  const totals = new Map<string, number>();
  for (const points of series) {
    for (const point of points) {
      totals.set(point.name, (totals.get(point.name) ?? 0) + point.count);
    }
  }
  return [...totals.entries()].map(([name, count]) => ({ name, count }));
}

function healthSeverityCounts(workspace: WorkspaceSnapshot): NamedCount[] {
  const health = listOrganizationHealth(workspace.projects.map((project) => project.id));
  return HEALTH_SEVERITIES.map((severity) => ({
    name: severity,
    count: health.findings.filter((finding) => finding.severity === severity).length,
  }));
}

export function buildOrganizationReport(workspace: WorkspaceSnapshot): OrganizationReportData {
  const alignments = workspace.projects.map((project) => getLatestAlignmentRun(project.id));
  const analyses = workspace.projects.map((project) => getLatestAnalysis(project.id));
  const requirements = workspace.projects.flatMap((project) => listApprovedRequirements(project.id));
  const usage = workspace.projects.flatMap((project) => listUsage(project.id));
  const findings = alignments.flatMap((run) => run?.findings ?? []);
  const health = listOrganizationHealth(workspace.projects.map((project) => project.id));
  const healthSeries = healthSeverityCounts(workspace);

  const scored = alignments.flatMap((run) => {
    if (!run) {
      return [];
    }
    const points: NamedCount[] = [];
    for (const score of run.scores) {
      if (score.score === null) {
        continue;
      }
      points.push({
        name: score.kind === "product_alignment" ? "Product alignment" : "Engineering health",
        count: score.score,
      });
    }
    return points;
  });
  const delivery = mergeCounts(scored.length > 0 ? [scored] : []);
  const architecture = mergeCounts(analyses.map((analysis) => architectureCounts(analysis)));
  const findingsSeries = alignmentStatusCounts(findings);

  const summaryParts: string[] = [
    `${workspace.organization.name} has ${workspace.projects.length} project${workspace.projects.length === 1 ? "" : "s"} in the catalog.`,
  ];
  if (health.latestScan) {
    summaryParts.push(
      `The latest stored health scan recorded ${health.latestScan.findingCount} findings. There is no composite health score.`,
    );
  } else {
    summaryParts.push("Software health is not assessed until a scan is stored.");
  }
  if (findings.length > 0) {
    summaryParts.push(`Alignment stored ${findings.length} requirement-to-code findings.`);
  }
  if (analyses.some((analysis) => analysis)) {
    summaryParts.push("Architecture counts come from indexed files and endpoints, not invented services.");
  }

  const limitations = [
    ...new Set(health.scans.flatMap((scan) => scan.limitations)),
  ];
  if (!health.latestScan) {
    limitations.push("Health, security, and remediation reports stay empty without a stored scan.");
  }

  return {
    generatedAt: new Date().toISOString(),
    organizationName: workspace.organization.name,
    projectCount: workspace.projects.length,
    executiveSummary: summaryParts.join(" "),
    limitations,
    delivery,
    requirements: requirementProvenanceCounts(requirements),
    architecture,
    findings: findingsSeries,
    health: healthSeries,
    security: healthSeries,
    "code-quality": [],
    dependencies: [],
    remediation: [
      ...health.patches.length > 0 ? [{ name: "Fixes generated", count: health.patches.length }] : [],
      ...health.approvals.length > 0 ? [{ name: "Approval decisions", count: health.approvals.length }] : [],
      ...health.deliveries.length > 0 ? [{ name: "GitHub deliveries", count: health.deliveries.length }] : [],
    ],
    verification: [
      ...health.verifications.length > 0
        ? health.verifications.reduce<NamedCount[]>((rows, verification) => {
            const existing = rows.find((row) => row.name === verification.status);
            if (existing) existing.count += 1;
            else rows.push({ name: verification.status, count: 1 });
            return rows;
          }, [])
        : [],
    ],
    usage: usageTokenCounts(usage),
    summaries: {
      delivery:
        alignments.some((run) => run)
          ? "Alignment scores from the latest comparison in each project. Null scores are omitted."
          : "Delivery reports need an alignment run. Scores are not invented.",
      requirements:
        requirements.length > 0
          ? "Approved requirements grouped by provenance. Proposed items are omitted."
          : "Coverage reports need approved PRD items. Requirement rows are not invented.",
      architecture:
        analyses.some((analysis) => analysis)
          ? "Indexed files, endpoints, and schema objects from the latest repository analysis."
          : "Architecture reports need a repository index.",
      findings:
        findings.length > 0
          ? "Deterministic alignment statuses across projects."
          : "Finding reports stay empty until alignment runs exist.",
      health:
        health.latestScan
          ? "Stored static health findings by severity. External scanners listed in limitations were not executed."
          : "Health reports stay empty until a scan is stored.",
      security:
        health.latestScan
          ? "Security findings from stored static health evidence, grouped by severity."
          : "Security reports stay empty until a health scan is stored.",
      "code-quality": "Code-quality metrics remain unassessed because no persisted code-quality result is available.",
      dependencies: "Dependency analysis remains unassessed until persisted dependency evidence is available.",
      remediation:
        health.patches.length > 0 || health.deliveries.length > 0
          ? "Stored patch, approval, and GitHub delivery records for the workspace."
          : "Remediation reports stay empty until patch activity is persisted.",
      verification:
        health.verifications.length > 0
          ? "Persisted verification run outcomes. Failed runs remain visible and prevent verification success."
          : "Verification reports stay empty until an actual verification run is stored.",
    },
  };
}
