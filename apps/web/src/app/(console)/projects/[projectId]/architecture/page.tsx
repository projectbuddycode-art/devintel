import { ArchitectureCanvas } from "@/components/architecture/architecture-canvas";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { architectureGraphFromAnalysis } from "@/lib/architecture-graph";
import { loadRepositoryWorkspaceAction } from "@/lib/github-actions";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { requireProject } from "@/lib/project-page";
import { getProjectStaticParams } from "@/lib/workspace";
import type { Metadata } from "next";
import { Suspense } from "react";

export function generateStaticParams() {
  return getProjectStaticParams();
}

export const metadata: Metadata = {
  title: "Architecture",
};

export default function ProjectArchitecturePage({
  params,
}: PageProps<"/projects/[projectId]/architecture">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ProjectArchitectureBody params={params} />
    </Suspense>
  );
}

async function ProjectArchitectureBody({
  params,
}: {
  params: PageProps<"/projects/[projectId]/architecture">["params"];
}) {
  const { projectId } = await params;
  const project = await requireProject(projectId);
  const snapshot = await loadRepositoryWorkspaceAction(project.id);
  const graph = architectureGraphFromAnalysis(snapshot.latest);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-heading text-lg font-semibold tracking-tight">Architecture</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Indexed files and HTTP endpoints for {project.name}. Relative imports become edges.
            Empty projects stay empty.
          </p>
        </div>
        <CapabilityBadge capability="architecture" />
      </div>
      <ArchitectureCanvas projectName={project.name} graph={graph} />
    </div>
  );
}
