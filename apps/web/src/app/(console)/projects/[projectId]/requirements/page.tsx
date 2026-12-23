import { ApprovedRequirementsTable } from "@/components/prd/prd-workspace";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { Card, CardContent } from "@/components/ui/card";
import { loadPrdWorkspaceAction } from "@/lib/prd-actions";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { requireProject } from "@/lib/project-page";
import { getProjectStaticParams } from "@/lib/workspace";
import type { Metadata } from "next";
import { Suspense } from "react";

export function generateStaticParams() {
  return getProjectStaticParams();
}

export const metadata: Metadata = {
  title: "Requirements",
};

export default function ProjectRequirementsPage({
  params,
}: PageProps<"/projects/[projectId]/requirements">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ProjectRequirementsBody params={params} />
    </Suspense>
  );
}

async function ProjectRequirementsBody({
  params,
}: {
  params: PageProps<"/projects/[projectId]/requirements">["params"];
}) {
  const { projectId } = await params;
  const project = await requireProject(projectId);
  const snapshot = await loadPrdWorkspaceAction(project.id);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-heading text-lg font-semibold tracking-tight">Requirements</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Approved requirements for {project.name}. Proposed extraction items do not appear here
            until a reviewer promotes them.
          </p>
        </div>
        <CapabilityBadge capability="prd" />
      </div>
      <Card>
        <CardContent className="p-0">
          <ApprovedRequirementsTable requirements={snapshot.requirements} />
        </CardContent>
      </Card>
    </div>
  );
}
