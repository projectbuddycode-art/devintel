import { ActivityTimeline } from "@/components/activity/activity-timeline";
import { MetricCard } from "@/components/dashboard/metric-card";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { buildActivityFeed } from "@/lib/activity-feed";
import { formatDate } from "@/lib/format";
import { requireProject } from "@/lib/project-page";
import { loadWorkspace } from "@/lib/workspace-load";
import { getProjectStaticParams } from "@/lib/workspace";
import type { Metadata } from "next";
import { Suspense } from "react";

export function generateStaticParams() {
  return getProjectStaticParams();
}

export const metadata: Metadata = {
  title: "Activity",
};

export default function ProjectTrackingPage({
  params,
}: PageProps<"/projects/[projectId]/tracking">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ProjectTrackingBody params={params} />
    </Suspense>
  );
}

async function ProjectTrackingBody({
  params,
}: {
  params: PageProps<"/projects/[projectId]/tracking">["params"];
}) {
  const { projectId } = await params;
  const project = await requireProject(projectId);
  const workspace = await loadWorkspace();
  const events = buildActivityFeed(workspace, project.id);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <CapabilityBadge capability="jobs" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard
          label="Catalog status"
          value={project.status}
          hint="From the workspace snapshot, not a delivery score."
          status="ready"
        />
        <MetricCard
          label="Last catalog update"
          value={formatDate(project.updatedAt)}
          hint="Not a deploy timestamp."
          status="ready"
        />
        <MetricCard
          label="Recorded events"
          value={String(events.length)}
          hint="Catalog, indexing, PRD, alignment, health, and Copilot records for this project."
          status={events.length > 0 ? "ready" : "empty"}
        />
      </div>
      <ActivityTimeline events={events} showProject={false} />
    </div>
  );
}
