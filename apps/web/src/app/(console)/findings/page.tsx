import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { formatDate } from "@/lib/format";
import { listOrganizationHealth } from "@/lib/health-store";
import { projectPath } from "@/lib/routes";
import { loadWorkspace } from "@/lib/workspace-load";
import { ShieldAlertIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Findings",
};

export default function FindingsPage() {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <FindingsBody />
    </Suspense>
  );
}

async function FindingsBody() {
  await connection();
  const workspace = await loadWorkspace();
  const names = new Map(workspace.projects.map((project) => [project.id.toString(), project.name]));
  const health = listOrganizationHealth(workspace.projects.map((project) => project.id));
  const findings = [...health.findings].sort((left, right) =>
    right.updatedAt.localeCompare(left.updatedAt),
  );

  return (
    <div>
      <PageHeader
        eyebrow={workspace.organization.name}
        title="Findings"
        description="Stored static health findings across this workspace. Empty until a scan has run. There is no composite score."
      />
      {findings.length === 0 ? (
        <EmptyState
          icon={<ShieldAlertIcon className="size-4" />}
          title="No findings stored"
          description="Connect a repository, index it, then run a health scan. Findings are not invented."
          className="min-h-64"
        />
      ) : (
        <ul className="divide-y rounded-xl border bg-card" data-testid="org-findings">
          {findings.map((finding) => (
            <li key={finding.id}>
              <Link
                href={`${projectPath(finding.projectId, "health")}/${finding.id}`}
                className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{finding.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {names.get(finding.projectId) ?? "Project"} · {finding.ruleId} ·{" "}
                    {finding.filePath ?? "repository"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      finding.severity === "critical" || finding.severity === "high"
                        ? "destructive"
                        : "secondary"
                    }
                  >
                    {finding.severity}
                  </Badge>
                  <Badge variant="outline">{finding.status.replaceAll("_", " ")}</Badge>
                  <span className="text-xs text-muted-foreground">{formatDate(finding.updatedAt)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
