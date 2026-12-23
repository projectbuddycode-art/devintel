import { DistributionChart } from "@/components/charts/distribution-chart";
import { StatusDistributionChart } from "@/components/charts/status-distribution-chart";
import { DashboardHealth } from "@/components/dashboard/dashboard-health";
import { MetricCard } from "@/components/dashboard/metric-card";
import { GithubConnectPanel } from "@/components/github/github-connect-panel";
import { IntegrationBanner } from "@/components/layout/integration-banner";
import { PageHeader } from "@/components/layout/page-header";
import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import { EmptyState } from "@/components/states/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { countByStatus, countProjectsByStatus } from "@/lib/catalog-metrics";
import { listUsage } from "@/lib/copilot-store";
import { formatDate } from "@/lib/format";
import { listOrganizationInstallations } from "@/lib/github-store";
import { listOrganizationHealth } from "@/lib/health-store";
import { getIntegrationState } from "@/lib/integrations";
import { alignmentStatusCounts, openFindingCount } from "@/lib/organization-metrics";
import { PATHS } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { loadWorkspace } from "@/lib/workspace-load";
import { getLatestAlignmentRun } from "@/lib/alignment-store";
import { readGithubAppEnv } from "@devintel/github";
import { FolderKanbanIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default function OrganizationDashboardPage() {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <DashboardBody />
    </Suspense>
  );
}

async function DashboardBody() {
  await connection();
  const workspace = await loadWorkspace();
  const integrations = getIntegrationState();
  const recentProjects = workspace.projects.slice(0, 3);
  const statusCounts = countProjectsByStatus(workspace.projects);
  const findings = workspace.projects.flatMap(
    (project) => getLatestAlignmentRun(project.id)?.findings ?? [],
  );
  const findingCounts = alignmentStatusCounts(findings);
  const openFindings = openFindingCount(findings);
  const usageEvents = workspace.projects.flatMap((project) => listUsage(project.id));
  const hasAlignment = findings.length > 0;
  const githubEnv = readGithubAppEnv();
  const installations = listOrganizationInstallations(workspace.organization.id);
  const projectIds = workspace.projects.map((project) => project.id);
  const health = listOrganizationHealth(projectIds);

  return (
    <div>
      <PageHeader
        eyebrow={workspace.organization.name}
        title="Organization dashboard"
        description="Operational overview for the current workspace. Catalog, alignment, and usage counts come from stored work. Empty charts stay empty."
        actions={<CapabilityBadge capability="catalog" />}
      />
      <IntegrationBanner integrations={integrations} />
      <div className="mb-6">
        <GithubConnectPanel
          githubConfigured={githubEnv.configured}
          githubReason={githubEnv.configured ? null : githubEnv.reason}
          projects={workspace.projects.map((project) => ({ id: project.id, name: project.name }))}
          installations={installations}
          callbackStatus={null}
          compact
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Projects"
          value={String(workspace.projects.length)}
          hint="Projects in the current workspace catalog."
          status="ready"
          testId="metric-projects"
        />
        <MetricCard
          label="Active"
          value={String(countByStatus(workspace.projects, "active"))}
          hint="Projects with status active."
          status="ready"
        />
        <MetricCard
          label="Open findings"
          value={hasAlignment ? String(openFindings) : "—"}
          hint="Non-implemented alignment findings from the latest comparison in each project."
          status={hasAlignment ? "ready" : "empty"}
        />
        <MetricCard
          label="AI usage events"
          value={String(usageEvents.length)}
          hint="Recorded Copilot completions for this workspace. Token fields stay null when a provider did not report them."
          status={usageEvents.length > 0 ? "ready" : "empty"}
        />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <StatusDistributionChart data={statusCounts} />
        <DistributionChart
          title="Alignment statuses"
          description="Latest deterministic findings across projects. Statuses are not invented."
          data={findingCounts}
          seriesName="Findings"
          emptyTitle="No alignment runs"
          emptyDescription="Alignment charts appear after a project comparison has been stored."
        />
      </div>
      <Card className="mt-4">
        <CardHeader className="border-b">
          <CardTitle>Projects</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {recentProjects.length === 0 ? (
            <EmptyState
              icon={<FolderKanbanIcon className="size-4" />}
              title="No projects yet"
              description="Create a project to start PRD review, repository indexing, and alignment."
            />
          ) : (
            <ul className="divide-y">
              {recentProjects.map((project) => (
                <li key={project.id}>
                  <Link
                    href={`${PATHS.projects}/${project.id}`}
                    className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{project.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        Updated {formatDate(project.updatedAt)}
                      </p>
                    </div>
                    <ProjectStatusBadge status={project.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <DashboardHealth projectIds={projectIds} initial={health} />
      <div className="mt-6">
        <Link href={PATHS.projects} className={cn(buttonVariants({ variant: "outline" }))}>
          View all projects
        </Link>
      </div>
    </div>
  );
}
