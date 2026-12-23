import { PrdWorkspace } from "@/components/prd/prd-workspace";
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
  title: "PRD",
};

export default function ProjectPrdPage({
  params,
}: PageProps<"/projects/[projectId]/prd">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ProjectPrdBody params={params} />
    </Suspense>
  );
}

async function ProjectPrdBody({
  params,
}: {
  params: PageProps<"/projects/[projectId]/prd">["params"];
}) {
  const { projectId } = await params;
  const project = await requireProject(projectId);
  const snapshot = await loadPrdWorkspaceAction(project.id);

  return (
    <PrdWorkspace
      projectId={project.id}
      projectName={project.name}
      initialDocuments={snapshot.documents}
      initialRuns={snapshot.runs}
    />
  );
}
