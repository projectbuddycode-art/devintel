"use client";

import { EmptyState } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import type { ActivityEvent, ActivityKind } from "@/lib/activity-feed";
import { formatDateTime } from "@/lib/format";
import { ActivityIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

const ACTIVITY_KINDS: readonly ActivityKind[] = [
  "catalog",
  "github",
  "prd",
  "alignment",
  "health",
  "copilot",
];

type ActivityTimelineProps = {
  events: ActivityEvent[];
  showProject?: boolean;
};

export function ActivityTimeline({ events, showProject = true }: ActivityTimelineProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<ActivityKind | "all">("all");

  useEffect(() => {
    const interval = window.setInterval(() => router.refresh(), 30_000);
    return () => window.clearInterval(interval);
  }, [router]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return events.filter((event) => {
      if (kind !== "all" && event.kind !== kind) {
        return false;
      }
      if (!needle) {
        return true;
      }
      return `${event.title} ${event.detail} ${event.projectName} ${event.action}`
        .toLowerCase()
        .includes(needle);
    });
  }, [events, kind, query]);

  return (
    <div className="space-y-4" data-testid="activity-timeline">
      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter by project, action, or detail"
          data-testid="activity-search"
        />
        <select
          className="h-8 rounded-lg border border-border bg-background px-2.5 text-sm"
          value={kind}
          onChange={(event) => setKind(event.target.value as ActivityKind | "all")}
          data-testid="activity-kind"
        >
          <option value="all">All event types</option>
          {ACTIVITY_KINDS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>
      {filtered.length === 0 ? (
        <EmptyState
          icon={<ActivityIcon className="size-4" />}
          title="No recorded activity"
          description="Events appear after catalog, indexing, PRD, alignment, health, or Copilot work is stored. Nothing is invented."
          className="min-h-56"
        />
      ) : (
        <ol className="divide-y rounded-xl border bg-card">
          {filtered.map((event) => (
            <li key={event.id}>
              <Link
                href={event.href}
                className="flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-muted/40 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium">{event.title}</p>
                  <p className="text-sm text-muted-foreground">{event.detail}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {event.actor}
                    {showProject ? ` · ${event.projectName}` : ""} · {event.action}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge variant={event.status === "failed" ? "destructive" : "secondary"}>
                    {event.status}
                  </Badge>
                  <time className="text-xs text-muted-foreground" dateTime={event.createdAt}>
                    {formatDateTime(event.createdAt)}
                  </time>
                </div>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
