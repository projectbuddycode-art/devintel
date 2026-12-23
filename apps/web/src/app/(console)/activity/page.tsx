import { ActivityTimeline } from "@/components/activity/activity-timeline";
import { PageHeader } from "@/components/layout/page-header";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { buildActivityFeed } from "@/lib/activity-feed";
import { loadWorkspace } from "@/lib/workspace-load";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Activity",
};

export default function ActivityPage() {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ActivityBody />
    </Suspense>
  );
}

async function ActivityBody() {
  await connection();
  const workspace = await loadWorkspace();
  const events = buildActivityFeed(workspace);

  return (
    <div>
      <PageHeader
        eyebrow={workspace.organization.name}
        title="Activity"
        description="Stored catalog, indexing, PRD, alignment, health, and Copilot events. Running jobs appear only when a record exists."
      />
      <ActivityTimeline events={events} />
    </div>
  );
}
