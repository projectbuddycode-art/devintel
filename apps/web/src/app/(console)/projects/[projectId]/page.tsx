import { DistributionChart } from "@/components/charts/distribution-chart";
import { MetricCard } from "@/components/dashboard/metric-card";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { loadAlignmentWorkspaceAction } from "@/lib/alignment-actions";
import { formatDate } from "@/lib/format";
import { alignmentStatusCounts } from "@/lib/organization-metrics";
import { loadRepositoryWorkspaceAction } from "@/lib/github-actions";
import { listHealthWorkspace } from "@/lib/health-store";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { requireProject } from "@/lib/project-page";
import { getProjectById, getProjectStaticParams } from "@/lib/workspace";
import type { Metadata } from "next";
import { Suspense } from "react";

export function generateStaticParams() {
  return getProjectStaticParams();
}

export async function generateMetadata({
  params,
}: PageProps<"/projects/[projectId]">): Promise<Metadata> {
  const { projectId } = await params;
  const project = getProjectById(projectId);
  return {
    title: project?.name ?? "Project",
  };
}

export default function ProjectOverviewPage({
  params,
}: PageProps<"/projects/[projectId]">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ProjectOverviewBody params={params} />
    </Suspense>
  );
}

async function ProjectOverviewBody({
  params,
}: {
  params: PageProps<"/projects/[projectId]">["params"];
}) {
  const { projectId } = await params;
  const project = await requireProject(projectId);
  const alignment = await loadAlignmentWorkspaceAction(project.id);
  const openFindings =
    alignment.latest?.findings.filter((finding) => finding.status !== "implemented").length ?? 0;
  const repository = await loadRepositoryWorkspaceAction(project.id);
  const health = listHealthWorkspace(project.id);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <CapabilityBadge capability="catalog" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard
          label="Status"
          value={project.status}
          hint="Provisioning, active, or archived."
          status="ready"
        />
        <MetricCard
          label="Updated"
          value={formatDate(project.updatedAt)}
          hint="Last catalog change for this project."
          status="ready"
        />
        <MetricCard
          label="Open findings"
          value={alignment.latest ? String(openFindings) : "—"}
          hint="Non-implemented alignment findings from the latest comparison."
          status={alignment.latest ? "ready" : "empty"}
        />
      </div>
      <MetricCard
        label="Repository"
        value={repository.latest?.commitSha ? repository.latest.commitSha.slice(0, 12) : "Not indexed"}
        hint={
          repository.repositories[0]
            ? `${repository.repositories[0].fullName} · ${repository.repositories[0].defaultBranch}`
            : "No GitHub repository connected."
        }
        status={repository.latest ? "ready" : "empty"}
      />
      <MetricCard
        label="Security and health"
        value={String(health.findings.filter((finding) => !["implemented", "resolved", "accepted_risk"].includes(finding.status)).length)}
        hint="Open findings from persisted health scans."
        status={health.scans.length > 0 ? "ready" : "empty"}
      />
      <DistributionChart
        title="Alignment statuses"
        description={`Latest comparison for ${project.name}. Statuses come from stored findings.`}
        data={alignmentStatusCounts(alignment.latest?.findings ?? [])}
        seriesName="Findings"
        emptyTitle="No alignment run"
        emptyDescription="Run alignment after approving requirements and indexing a repository."
      />
    </div>
  );
}
