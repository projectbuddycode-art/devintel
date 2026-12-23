import { HealthWorkspace } from "@/components/health/health-workspace";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { loadHealthWorkspaceAction } from "@/lib/health-actions";
import { loadRepositoryWorkspaceAction } from "@/lib/github-actions";
import { requireProject } from "@/lib/project-page";
import { getProjectStaticParams } from "@/lib/workspace";
import type { Metadata } from "next";
import { Suspense } from "react";

export function generateStaticParams() {
  return getProjectStaticParams();
}

export const metadata: Metadata = {
  title: "Project health",
};

export default function ProjectHealthPage({
  params,
}: PageProps<"/projects/[projectId]/health">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ProjectHealthBody params={params} />
    </Suspense>
  );
}

async function ProjectHealthBody({
  params,
}: {
  params: PageProps<"/projects/[projectId]/health">["params"];
}) {
  const { projectId } = await params;
  const project = await requireProject(projectId);
  const [health, repository] = await Promise.all([
    loadHealthWorkspaceAction(project.id),
    loadRepositoryWorkspaceAction(project.id),
  ]);
  const latest = repository.latest;
  const sync = latest
    ? `Last index ${latest.status} at commit ${latest.commitSha.slice(0, 7)} (${latest.trigger}).`
    : null;

  return (
    <HealthWorkspace
      projectId={project.id}
      projectName={project.name}
      initial={health}
      repositorySync={sync}
    />
  );
}
