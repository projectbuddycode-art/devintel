import { NotificationCentre } from "@/components/notifications/notification-centre";
import { PageHeader } from "@/components/layout/page-header";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { listOrganizationNotifications } from "@/lib/health-store";
import { loadWorkspace } from "@/lib/workspace-load";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Notifications",
};

export default function NotificationsPage() {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <NotificationsBody />
    </Suspense>
  );
}

async function NotificationsBody() {
  await connection();
  const workspace = await loadWorkspace();
  const projectIds = workspace.projects.map((project) => project.id);
  const notifications = listOrganizationNotifications(projectIds);
  const projectNames = Object.fromEntries(
    workspace.projects.map((project) => [project.id, project.name]),
  );

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Notifications"
        description="Unread and recorded alerts derived from stored project operations and remediation events."
      />
      <NotificationCentre
        notifications={notifications}
        projectNames={projectNames}
        projectIds={projectIds}
      />
    </div>
  );
}
