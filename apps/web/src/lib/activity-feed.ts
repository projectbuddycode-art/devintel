import { listAlignmentRuns } from "@/lib/alignment-store";
import { listConversations } from "@/lib/copilot-store";
import { listProjectAnalyses, listProjectRepositories } from "@/lib/github-store";
import {
  listAuditEventsForProjects,
  listOrganizationHealth,
  type StoredAuditEvent,
} from "@/lib/health-store";
import { listProjectRuns } from "@/lib/prd-store";
import { projectPath } from "@/lib/routes";
import type { WorkspaceSnapshot } from "@/lib/workspace";

export const ACTIVITY_KINDS = [
  "catalog",
  "github",
  "prd",
  "alignment",
  "health",
  "copilot",
] as const;

export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export type ActivityEvent = {
  id: string;
  kind: ActivityKind;
  action: string;
  title: string;
  detail: string;
  status: "completed" | "failed" | "running";
  createdAt: string;
  projectId: string;
  projectName: string;
  actor: string;
  href: string;
};

function healthTitle(action: string): string {
  switch (action) {
    case "health.scan":
      return "Security scan completed";
    case "health.remediate":
      return "Fix generation completed";
    case "health.approved":
      return "Founder approval recorded";
    case "health.rejected":
      return "Remediation rejected";
    case "health.changes_requested":
      return "Changes requested on a patch";
    default:
      return action.replaceAll(".", " ");
  }
}

function healthDetail(event: StoredAuditEvent): string {
  if (event.action === "health.scan") {
    return `${event.payload.findings ?? "0"} stored findings.`;
  }
  if (event.payload.findingId) {
    return `Finding ${event.payload.findingId}.`;
  }
  return Object.values(event.payload).join(" · ");
}

export function buildActivityFeed(
  workspace: WorkspaceSnapshot,
  projectId?: string,
): ActivityEvent[] {
  const projects = projectId
    ? workspace.projects.filter((project) => project.id === projectId)
    : workspace.projects;
  const names = new Map(projects.map((project) => [project.id.toString(), project.name]));
  const ids = projects.map((project) => project.id);
  const events: ActivityEvent[] = [];

  for (const project of projects) {
    events.push({
      id: `catalog:${project.id}`,
      kind: "catalog",
      action: "project.created",
      title: "Project created",
      detail: project.description ?? "No description provided.",
      status: "completed",
      createdAt: project.createdAt,
      projectId: project.id,
      projectName: project.name,
      actor: "Workspace",
      href: projectPath(project.id),
    });

    for (const repository of listProjectRepositories(project.id)) {
      events.push({
        id: `repo:${repository.id}`,
        kind: "github",
        action: "github.repository_connected",
        title: "Repository connected",
        detail: `${repository.fullName} (${repository.source}).`,
        status: repository.status === "connected" ? "completed" : "failed",
        createdAt: repository.lastSyncedAt ?? project.updatedAt,
        projectId: project.id,
        projectName: project.name,
        actor: "GitHub",
        href: projectPath(project.id, "repository"),
      });
    }

    for (const analysis of listProjectAnalyses(project.id)) {
      const indexed = analysis.stats.indexedCount;
      events.push({
        id: `analysis:${analysis.id}`,
        kind: "github",
        action: "github.index",
        title:
          analysis.status === "succeeded"
            ? "Repository indexing completed"
            : `Repository indexing ${analysis.status}`,
        detail: `${indexed} files classified · ${analysis.commitSha.slice(0, 7)} · ${analysis.trigger}.`,
        status:
          analysis.status === "failed"
            ? "failed"
            : analysis.status === "running" || analysis.status === "queued"
              ? "running"
              : "completed",
        createdAt: analysis.createdAt,
        projectId: project.id,
        projectName: project.name,
        actor: "Indexer",
        href: projectPath(project.id, "repository"),
      });
    }

    for (const run of listProjectRuns(project.id)) {
      events.push({
        id: `prd:${run.id}`,
        kind: "prd",
        action: "prd.process",
        title: run.duplicate ? "PRD duplicate skipped" : "PRD extraction completed",
        detail: `${run.items.length} items · ${run.status}.`,
        status: run.status === "failed" ? "failed" : "completed",
        createdAt: run.createdAt,
        projectId: project.id,
        projectName: project.name,
        actor: "PRD",
        href: `${projectPath(project.id, "prd")}/review/${run.id}`,
      });
    }

    for (const run of listAlignmentRuns(project.id)) {
      events.push({
        id: `align:${run.id}`,
        kind: "alignment",
        action: "alignment.run",
        title: "Requirement alignment completed",
        detail: `${run.findings.length} findings from ${run.source} comparison.`,
        status: "completed",
        createdAt: run.createdAt,
        projectId: project.id,
        projectName: project.name,
        actor: "Alignment",
        href: projectPath(project.id, "intelligence"),
      });
    }

    for (const conversation of listConversations(project.id)) {
      events.push({
        id: `copilot:${conversation.id}`,
        kind: "copilot",
        action: "copilot.conversation",
        title: "Copilot conversation started",
        detail: conversation.title,
        status: "completed",
        createdAt: conversation.createdAt,
        projectId: project.id,
        projectName: project.name,
        actor: "Copilot",
        href: projectPath(project.id, "copilot"),
      });
    }
  }

  for (const audit of listAuditEventsForProjects(ids)) {
    const projectName = names.get(audit.projectId) ?? "Project";
    events.push({
      id: audit.id,
      kind: "health",
      action: audit.action,
      title: healthTitle(audit.action),
      detail: healthDetail(audit),
      status: "completed",
      createdAt: audit.createdAt,
      projectId: audit.projectId,
      projectName,
      actor: audit.actorId ? "Owner" : "Health engine",
      href: audit.payload.findingId
        ? `${projectPath(audit.projectId, "health")}/${audit.payload.findingId}`
        : projectPath(audit.projectId, "health"),
    });
  }

  const health = listOrganizationHealth(ids);
  for (const notification of health.notifications) {
    events.push({
      id: `notify:${notification.id}`,
      kind: "health",
      action: notification.kind,
      title: notification.title,
      detail: notification.body,
      status: "completed",
      createdAt: notification.createdAt,
      projectId: notification.projectId,
      projectName: names.get(notification.projectId) ?? "Project",
      actor: "Notifications",
      href: projectPath(notification.projectId, "health"),
    });
  }

  return events.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}
