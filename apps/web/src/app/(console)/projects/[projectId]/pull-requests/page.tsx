import { EmptyState } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { formatDate } from "@/lib/format";
import { listHealthWorkspace } from "@/lib/health-store";
import { requireProject } from "@/lib/project-page";
import { projectPath } from "@/lib/routes";
import { getProjectStaticParams } from "@/lib/workspace";
import { GitPullRequestIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

export function generateStaticParams() {
  return getProjectStaticParams();
}

export const metadata: Metadata = {
  title: "Pull requests",
};

export default function ProjectPullRequestsPage({
  params,
}: PageProps<"/projects/[projectId]/pull-requests">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ProjectPullRequestsBody params={params} />
    </Suspense>
  );
}

async function ProjectPullRequestsBody({
  params,
}: {
  params: PageProps<"/projects/[projectId]/pull-requests">["params"];
}) {
  const { projectId } = await params;
  const project = await requireProject(projectId);
  const health = listHealthWorkspace(project.id);
  const deliveries = health.deliveries;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-heading text-lg font-semibold tracking-tight">Pull requests</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            GitHub pull requests created by approved remediations. Repository-wide PR listing is not
            part of this beta.
          </p>
        </div>
        <CapabilityBadge capability="analysis" />
      </div>
      {deliveries.length === 0 ? (
        <EmptyState
          icon={<GitPullRequestIcon className="size-4" />}
          title="No remediation pull requests"
          description="A row appears after an approved patch is pushed. Fixture repositories cannot open GitHub pull requests."
          className="min-h-56"
        />
      ) : (
        <ul className="divide-y rounded-xl border bg-card" data-testid="pr-deliveries">
          {deliveries.map((delivery) => (
            <li key={delivery.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium">
                  {delivery.branch ?? "Unpushed patch"}
                  {delivery.pullRequestNumber ? ` · #${delivery.pullRequestNumber}` : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(delivery.createdAt)}
                  {delivery.error ? ` · ${delivery.error}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={delivery.status === "pushed" ? "secondary" : "outline"}>
                  {delivery.status}
                </Badge>
                <Link
                  className="text-sm text-primary"
                  href={`${projectPath(project.id, "health")}/${delivery.findingId}`}
                >
                  Finding
                </Link>
                {delivery.pullRequestUrl ? (
                  <a className="text-sm text-primary" href={delivery.pullRequestUrl} rel="noreferrer">
                    GitHub
                  </a>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
