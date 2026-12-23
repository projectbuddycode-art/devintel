"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/states/empty-state";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/lib/health-actions";
import { formatDateTime } from "@/lib/format";
import { projectPath } from "@/lib/routes";
import type { StoredNotification } from "@/lib/health-store";
import { BellIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type NotificationCentreProps = {
  notifications: StoredNotification[];
  projectNames: Record<string, string>;
  projectIds: string[];
};

export function NotificationCentre({ notifications, projectNames, projectIds }: NotificationCentreProps) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const unreadCount = notifications.filter((notification) => notification.readAt === null).length;

  async function readOne(notification: StoredNotification): Promise<void> {
    setPendingId(notification.id);
    await markNotificationReadAction(notification.id, projectIds);
    setPendingId(null);
    router.refresh();
  }

  async function readAll(): Promise<void> {
    setPendingId("all");
    await markAllNotificationsReadAction(projectIds);
    setPendingId(null);
    router.refresh();
  }

  return (
    <div className="space-y-4" data-testid="notification-centre">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {unreadCount === 0 ? "No unread notifications" : `${unreadCount} unread`}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void readAll()}
          disabled={unreadCount === 0 || pendingId !== null}
          data-testid="notifications-read-all"
        >
          {pendingId === "all" ? "Updating..." : "Mark all read"}
        </Button>
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          icon={<BellIcon className="size-4" />}
          title="No notifications"
          description="Notifications appear when project scans, verification, approvals, or GitHub operations create stored alerts."
          className="min-h-64"
        />
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card" data-testid="notification-list">
          {notifications.map((notification) => {
            const href = notification.kind.includes("github")
              ? projectPath(notification.projectId, "repository")
              : projectPath(notification.projectId, "health");
            return (
              <li key={notification.id} className={notification.readAt === null ? "bg-accent/35" : ""}>
                <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <Link href={href} className="min-w-0 flex-1 focus-visible:outline-none">
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{notification.title}</p>
                      {notification.readAt === null ? <Badge>Unread</Badge> : null}
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{notification.body}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {projectNames[notification.projectId] ?? "Project"} · {formatDateTime(notification.createdAt)}
                    </p>
                  </Link>
                  {notification.readAt === null ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void readOne(notification)}
                      disabled={pendingId !== null}
                      data-testid={`notification-read-${notification.id}`}
                    >
                      {pendingId === notification.id ? "Updating..." : "Mark read"}
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
