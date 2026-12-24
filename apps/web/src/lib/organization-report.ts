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
import { createServiceClient, readServiceSupabaseEnv } from "@devintel/database";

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

function asJson(value: unknown): import("@devintel/database").Json {
  return JSON.parse(JSON.stringify(value));
}

export type PersistedOrganizationReportView = {
  id: string;
  projectId: string;
  repositoryId: string | null;
  analysisRunId: string | null;
  category: string;
  title: string;
  status: "queued" | "succeeded" | "failed";
  commitSha: string | null;
  scope: Record<string, unknown>;
  content: Record<string, unknown> | null;
  findings: unknown[];
  evidence: unknown[];
  limitations: unknown[];
  error: string | null;
  generatedAt: string | null;
  createdAt: string;
};

export async function listPersistedOrganizationReports(
  workspace: WorkspaceSnapshot,
): Promise<PersistedOrganizationReportView[]> {
  const supabase = readServiceSupabaseEnv();
  if (!supabase.configured) {
    return [];
  }
  const client = createServiceClient();
  const result = await client
    .from("reports")
    .select("*")
    .eq("organization_id", workspace.organization.id)
    .order("generated_at", { ascending: false });
  if (result.error) {
    throw new Error(result.error.message);
  }
  return (result.data ?? []).map((row) => ({
    id: row.id,
    projectId: row.project_id,
    repositoryId: row.repository_id,
    analysisRunId: row.analysis_run_id,
    category: row.category,
    title: row.title,
    status: row.status,
    commitSha: row.commit_sha,
    scope: typeof row.scope === "object" && row.scope !== null ? row.scope as Record<string, unknown> : {},
    content: typeof row.content === "object" && row.content !== null ? row.content as Record<string, unknown> : null,
    findings: Array.isArray(row.findings) ? row.findings : [],
    evidence: Array.isArray(row.evidence) ? row.evidence : [],
    limitations: Array.isArray(row.limitations) ? row.limitations : [],
    error: row.error,
    generatedAt: row.generated_at,
    createdAt: row.created_at,
  }));
}

export type PersistedOrganizationReportStatus = {
  persisted: number;
  existing: number;
  skipped: number;
};

export async function persistOrganizationReports(
  workspace: WorkspaceSnapshot,
): Promise<PersistedOrganizationReportStatus> {
  const supabase = readServiceSupabaseEnv();
  if (!supabase.configured) {
    return { persisted: 0, existing: 0, skipped: 0 };
  }
  const client = createServiceClient();
  const report = buildOrganizationReport(workspace);
  let persisted = 0;
  let existing = 0;
  let skipped = 0;

  const categories: ReportKind[] = [
    "delivery",
    "requirements",
    "architecture",
    "findings",
    "health",
    "security",
    "code-quality",
    "dependencies",
    "remediation",
    "verification",
  ];

  for (const project of workspace.projects) {
    const alignment = getLatestAlignmentRun(project.id);
    const analysis = getLatestAnalysis(project.id);
    const health = listOrganizationHealth([project.id]);
    const projectRequirements = listApprovedRequirements(project.id);
    for (const category of categories) {
      const series = report[category];
      const hasEvidence =
        (category === "architecture" && Boolean(analysis)) ||
        (category === "health" && Boolean(health.latestScan)) ||
        (category === "security" && Boolean(health.latestScan)) ||
        (category === "requirements" && projectRequirements.length > 0) ||
        (category === "findings" && Boolean(alignment)) ||
        (category === "delivery" && Boolean(alignment)) ||
        (category === "remediation" && (health.patches.length > 0 || health.deliveries.length > 0)) ||
        (category === "verification" && health.verifications.length > 0);
      if (!hasEvidence) {
        skipped += 1;
        continue;
      }
      const sourceKey = [
        project.id,
        category,
        analysis?.id ?? "no-analysis",
        health.latestScan?.id ?? "no-health",
        alignment?.id ?? "no-alignment",
      ].join(":");
      const existingRow = await client
        .from("reports")
        .select("id")
        .eq("project_id", project.id)
        .eq("category", category)
        .eq("dedupe_key", sourceKey)
        .maybeSingle();
      if (existingRow.error) {
        throw new Error(existingRow.error.message);
      }
      if (existingRow.data) {
        existing += 1;
        continue;
      }
      const inserted = await client
        .from("reports")
        .insert({
          organization_id: workspace.organization.id,
          project_id: project.id,
          repository_id: analysis?.repositoryId ?? null,
          analysis_run_id: analysis?.id ?? null,
          category,
          title: REPORT_CATEGORY_TITLE(category),
          dedupe_key: sourceKey,
          status: "succeeded",
          commit_sha: analysis?.commitSha ?? null,
          scope: asJson({
            projectId: project.id,
            projectName: project.name,
            repositoryId: analysis?.repositoryId ?? null,
            analysisRunId: analysis?.id ?? null,
            healthScanId: health.latestScan?.id ?? null,
          }),
          content: asJson({
            executiveSummary: report.executiveSummary,
            description: report.summaries[category],
            series,
          }),
          findings: asJson(series),
          evidence: asJson(
            series.map((point) => ({
              name: point.name,
              count: point.count,
              source: analysis?.id ?? health.latestScan?.id ?? alignment?.id ?? "stored-record",
            })),
          ),
          limitations: asJson(report.limitations),
          generated_at: new Date().toISOString(),
        });
      if (inserted.error) {
        throw new Error(inserted.error.message);
      }
      persisted += 1;
    }
  }
  return { persisted, existing, skipped };
}

function REPORT_CATEGORY_TITLE(category: ReportKind): string {
  const titles: Record<ReportKind, string> = {
    delivery: "Executive delivery report",
    requirements: "Requirements alignment report",
    architecture: "Architecture analysis report",
    findings: "Alignment findings report",
    health: "Software health report",
    security: "Security assessment report",
    "code-quality": "Code quality report",
    dependencies: "Dependency analysis report",
    remediation: "Remediation report",
    verification: "Testing and verification report",
  };
  return titles[category];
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
