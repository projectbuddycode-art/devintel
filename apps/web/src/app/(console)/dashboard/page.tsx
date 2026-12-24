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
import { countByStatus } from "@/lib/catalog-metrics";
import { listUsage } from "@/lib/copilot-store";
import { formatDate, formatDateTime } from "@/lib/format";
import { listOrganizationInstallations, listProjectAnalyses, listProjectRepositories } from "@/lib/github-store";
import { listOrganizationHealth } from "@/lib/health-store";
import { getIntegrationState } from "@/lib/integrations";
import { openFindingCount } from "@/lib/organization-metrics";
import { PATHS } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { loadWorkspace } from "@/lib/workspace-load";
import { getLatestAlignmentRun } from "@/lib/alignment-store";
import { buildActivityFeed } from "@/lib/activity-feed";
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
  const findings = workspace.projects.flatMap(
    (project) => getLatestAlignmentRun(project.id)?.findings ?? [],
  );
  const openFindings = openFindingCount(findings);
  const usageEvents = workspace.projects.flatMap((project) => listUsage(project.id));
  const hasAlignment = findings.length > 0;
  const githubEnv = readGithubAppEnv();
  const installations = listOrganizationInstallations(workspace.organization.id);
  const projectIds = workspace.projects.map((project) => project.id);
  const health = listOrganizationHealth(projectIds);
  const repositories = workspace.projects.flatMap((project) => listProjectRepositories(project.id));
  const scans = workspace.projects
    .flatMap((project) => listProjectAnalyses(project.id))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  const activity = buildActivityFeed(workspace).slice(0, 5);
  const openHealthFindings = health.findings.filter(
    (finding) => !["implemented", "resolved", "accepted_risk"].includes(finding.status),
  ).length;
  const hasHealthAssessment = health.latestScan !== null;
  const hasRequirementsAssessment = findings.length > 0;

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
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <MetricCard
          label="Overall health"
          value={hasHealthAssessment ? `${openHealthFindings} open` : "Not assessed"}
          hint={hasHealthAssessment ? "From persisted health scans." : "No health scan has stored results."}
          status={hasHealthAssessment ? "ready" : "empty"}
        />
        <MetricCard
          label="Security"
          value={hasHealthAssessment ? String(openHealthFindings) : "Not assessed"}
          hint="Static findings from persisted health evidence."
          status={hasHealthAssessment ? "ready" : "empty"}
        />
        <MetricCard
          label="Code quality"
          value="Not assessed"
          hint="No persisted code-quality assessment is available."
          status="empty"
        />
        <MetricCard
          label="Reliability"
          value="Not assessed"
          hint="No persisted reliability or test assessment is available."
          status="empty"
        />
        <MetricCard
          label="Requirements"
          value={hasRequirementsAssessment ? `${openFindings} open` : "Not assessed"}
          hint={hasRequirementsAssessment ? "Latest alignment findings across projects." : "No alignment run is stored."}
          status={hasRequirementsAssessment ? "ready" : "empty"}
        />
      </div>
      <Card className="mt-4">
        <CardHeader className="border-b">
          <div className="flex items-center justify-between gap-4">
            <CardTitle>Repository scans</CardTitle>
            <Link href={PATHS.projects} className="text-sm font-medium text-primary hover:underline">
              View projects
            </Link>
          </div>
        </CardHeader>
        <CardContent
          className="p-0 overflow-x-auto"
          role="region"
          aria-label="Repository scan history"
          tabIndex={0}
        >
          {scans.length === 0 ? (
            <EmptyState
              icon={<FolderKanbanIcon className="size-4" />}
              title="No repository scans"
              description="Connect a GitHub repository and queue an initial scan to populate scan history."
            />
          ) : (
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b bg-muted/30 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Scan</th>
                  <th className="px-4 py-3 font-medium">Repository</th>
                  <th className="px-4 py-3 font-medium">Trigger</th>
                  <th className="px-4 py-3 font-medium">Started</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Evidence</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {scans.slice(0, 8).map((scan) => {
                  const repository = repositories.find((item) => item.id === scan.repositoryId);
                  return (
                    <tr key={scan.id}>
                      <td className="px-4 py-3 font-mono text-xs">{scan.id.slice(0, 12)}</td>
                      <td className="px-4 py-3">
                        {repository ? repository.fullName : "Unknown repository"}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{scan.trigger}</td>
                      <td className="px-4 py-3 text-muted-foreground">{formatDateTime(scan.createdAt)}</td>
                      <td className="px-4 py-3 capitalize">{scan.status.replaceAll("_", " ")}</td>
                      <td className="px-4 py-3">{scan.evidence.length}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader className="border-b">
            <CardTitle>Reports</CardTitle>
          </CardHeader>
          <CardContent className="p-4">
            <p className="text-sm font-medium">Workspace report</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Generated on demand from persisted PRD, alignment, repository, and health records.
            </p>
            <Link href={PATHS.reports} className="mt-4 inline-flex text-sm font-medium text-primary hover:underline">
              Open Reports
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="border-b">
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {activity.length === 0 ? (
              <p className="px-4 py-8 text-sm text-muted-foreground">No persisted activity.</p>
            ) : (
              <ul className="divide-y">
                {activity.map((event) => (
                  <li key={event.id}>
                    <Link href={event.href} className="block px-4 py-3 hover:bg-muted/40">
                      <p className="text-sm font-medium">{event.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{event.detail}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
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
