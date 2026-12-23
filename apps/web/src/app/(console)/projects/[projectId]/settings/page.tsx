import { ProjectSettings } from "@/components/projects/project-settings";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { requireProject } from "@/lib/project-page";
import { getProjectStaticParams } from "@/lib/workspace";
import type { Metadata } from "next";
import { Suspense } from "react";

export function generateStaticParams() {
  return getProjectStaticParams();
}

export const metadata: Metadata = {
  title: "Project settings",
};

export default function ProjectSettingsPage({
  params,
}: PageProps<"/projects/[projectId]/settings">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ProjectSettingsBody params={params} />
    </Suspense>
  );
}

async function ProjectSettingsBody({
  params,
}: {
  params: PageProps<"/projects/[projectId]/settings">["params"];
}) {
  const { projectId } = await params;
  const project = await requireProject(projectId);
  return <ProjectSettings project={project} />;
}
