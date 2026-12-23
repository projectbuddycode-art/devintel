import { getLatestAlignmentRun } from "@/lib/alignment-store";
import { getLatestAnalysis, listProjectRepositories } from "@/lib/github-store";
import { listOrganizationHealth } from "@/lib/health-store";
import { listApprovedRequirements } from "@/lib/prd-store";
import { PATHS, projectPath } from "@/lib/routes";
import type { WorkspaceSnapshot } from "@/lib/workspace";

export type NextAction = {
  id: string;
  title: string;
  detail: string;
  href: string;
};

export function buildWorkspaceNextActions(workspace: WorkspaceSnapshot): NextAction[] {
  const actions: NextAction[] = [];
  if (workspace.projects.length === 0) {
    return [
      {
        id: "create-project",
        title: "Create a project",
        detail: "Catalog a product before connecting a repository or uploading a PRD.",
        href: PATHS.projects,
      },
    ];
  }

  const first = workspace.projects[0];
  if (!first) {
    return actions;
  }

  const health = listOrganizationHealth(workspace.projects.map((project) => project.id));
  const awaiting = health.findings.filter((finding) => finding.status === "awaiting_approval");
  if (awaiting.length > 0) {
    const finding = awaiting[0];
    if (finding) {
      actions.push({
        id: "approve-finding",
        title: "Review a verified patch",
        detail: `${finding.title} is awaiting approval.`,
        href: `${projectPath(finding.projectId, "health")}/${finding.id}`,
      });
    }
  }

  const critical = health.findings.filter(
    (finding) =>
      (finding.severity === "critical" || finding.severity === "high") &&
      finding.status !== "resolved" &&
      finding.status !== "implemented" &&
      finding.status !== "accepted_risk",
  );
  if (critical.length > 0 && awaiting.length === 0) {
    const finding = critical[0];
    if (finding) {
      actions.push({
        id: "urgent-finding",
        title: "Inspect an urgent finding",
        detail: `${finding.title} (${finding.severity}).`,
        href: `${projectPath(finding.projectId, "health")}/${finding.id}`,
      });
    }
  }

  for (const project of workspace.projects) {
    const repos = listProjectRepositories(project.id);
    if (repos.length === 0) {
      actions.push({
        id: `connect-${project.id}`,
        title: `Connect a repository to ${project.name}`,
        detail: "Indexing and health scans need stored source, not invented topology.",
        href: projectPath(project.id, "repository"),
      });
      continue;
    }
    const analysis = getLatestAnalysis(project.id);
    if (!analysis) {
      actions.push({
        id: `index-${project.id}`,
        title: `Index ${project.name}`,
        detail: "A connected repository has not been synchronized yet.",
        href: projectPath(project.id, "repository"),
      });
      continue;
    }
    const scanned = health.scans.some((scan) => scan.projectId === project.id);
    if (!scanned) {
      actions.push({
        id: `scan-${project.id}`,
        title: `Scan ${project.name}`,
        detail: "Indexed source is available. Health findings appear after a stored scan.",
        href: projectPath(project.id, "health"),
      });
    }
    const requirements = listApprovedRequirements(project.id);
    const alignment = getLatestAlignmentRun(project.id);
    if (requirements.length > 0 && !alignment) {
      actions.push({
        id: `align-${project.id}`,
        title: `Run alignment for ${project.name}`,
        detail: "Approved requirements are waiting for a stored comparison against indexed code.",
        href: projectPath(project.id, "intelligence"),
      });
    }
  }

  return actions.slice(0, 4);
}
