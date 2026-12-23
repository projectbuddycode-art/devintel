import { RepositoryWorkspace } from "@/components/repository/repository-workspace";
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
  title: "Repository",
};

export default function ProjectRepositoryPage({
  params,
  searchParams,
}: PageProps<"/projects/[projectId]/repository">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ProjectRepositoryBody params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ProjectRepositoryBody({
  params,
  searchParams,
}: {
  params: PageProps<"/projects/[projectId]/repository">["params"];
  searchParams: PageProps<"/projects/[projectId]/repository">["searchParams"];
}) {
  const { projectId } = await params;
  const query = await searchParams;
  const project = await requireProject(projectId);
  const snapshot = await loadRepositoryWorkspaceAction(project.id);
  const githubParam = query.github;
  const callbackStatus = typeof githubParam === "string" ? githubParam : null;

  return (
    <RepositoryWorkspace
      projectId={project.id}
      projectName={project.name}
      initialRepositories={snapshot.repositories}
      initialLatest={snapshot.latest}
      initialAnalyses={snapshot.analyses}
      initialInstallations={snapshot.installations}
      githubConfigured={snapshot.githubConfigured}
      callbackStatus={callbackStatus}
    />
  );
}
