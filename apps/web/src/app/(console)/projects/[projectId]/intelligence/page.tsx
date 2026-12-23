import { AlignmentWorkspace } from "@/components/intelligence/alignment-workspace";
import { loadAlignmentWorkspaceAction } from "@/lib/alignment-actions";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { requireProject } from "@/lib/project-page";
import { getProjectStaticParams } from "@/lib/workspace";
import type { Metadata } from "next";
import { Suspense } from "react";

export function generateStaticParams() {
  return getProjectStaticParams();
}

export const metadata: Metadata = {
  title: "Code intelligence",
};

export default function ProjectIntelligencePage({
  params,
}: PageProps<"/projects/[projectId]/intelligence">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ProjectIntelligenceBody params={params} />
    </Suspense>
  );
}

async function ProjectIntelligenceBody({
  params,
}: {
  params: PageProps<"/projects/[projectId]/intelligence">["params"];
}) {
  const { projectId } = await params;
  const project = await requireProject(projectId);
  const snapshot = await loadAlignmentWorkspaceAction(project.id);

  return (
    <AlignmentWorkspace
      projectId={project.id}
      projectName={project.name}
      initial={snapshot.latest}
    />
  );
}
