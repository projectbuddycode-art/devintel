import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { listOrganizationHealth } from "@/lib/health-store";
import { projectPath } from "@/lib/routes";
import { loadWorkspace } from "@/lib/workspace-load";
import { BadgeCheckIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Approvals",
};

export default function ApprovalsPage() {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ApprovalsBody />
    </Suspense>
  );
}

async function ApprovalsBody() {
  await connection();
  const workspace = await loadWorkspace();
  const names = new Map(workspace.projects.map((project) => [project.id.toString(), project.name]));
  const health = listOrganizationHealth(workspace.projects.map((project) => project.id));
  const awaiting = health.findings.filter((finding) => finding.status === "awaiting_approval");
  const decided = health.approvals;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={workspace.organization.name}
        title="Approvals"
        description="Verified patches waiting for an owner or admin. Approvals bind to the exact patch hash reviewed."
      />
      {awaiting.length === 0 ? (
        <EmptyState
          icon={<BadgeCheckIcon className="size-4" />}
          title="Nothing awaiting approval"
          description="A finding appears here after a stored verification produces an approval report."
          className="min-h-48"
        />
      ) : (
        <ul className="divide-y rounded-xl border bg-card" data-testid="org-approvals">
          {awaiting.map((finding) => (
            <li key={finding.id}>
              <Link
                href={`${projectPath(finding.projectId, "health")}/${finding.id}`}
                className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-muted/40"
              >
                <div>
                  <p className="font-medium">{finding.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {names.get(finding.projectId) ?? "Project"} · {finding.impactKind} impact
                  </p>
                </div>
                <Badge>awaiting approval</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {decided.length > 0 ? (
        <section>
          <h2 className="mb-3 font-heading text-lg font-semibold tracking-tight">Recorded decisions</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {decided.map((approval) => (
              <li key={approval.id} className="px-4 py-3 text-sm">
                <span className="font-medium">{approval.decision}</span>
                <span className="text-muted-foreground">
                  {" "}
                  · patch {approval.patchHash.slice(0, 12)} · {names.get(approval.projectId)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
