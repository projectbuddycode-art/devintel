import { ProjectNav } from "@/components/projects/project-nav";
import { Skeleton } from "@/components/ui/skeleton";
import { requireProject } from "@/lib/project-page";
import { getProjectStaticParams } from "@/lib/workspace";
import { Suspense } from "react";

export function generateStaticParams() {
  return getProjectStaticParams();
}

export default function ProjectLayout({
  children,
  params,
}: LayoutProps<"/projects/[projectId]">) {
  return (
    <div>
      <Suspense fallback={<ProjectNavFallback />}>
        <ProjectChrome params={params} />
      </Suspense>
      {children}
    </div>
  );
}

async function ProjectChrome({
  params,
}: {
  params: LayoutProps<"/projects/[projectId]">["params"];
}) {
  const { projectId } = await params;
  const project = await requireProject(projectId);
  return <ProjectNav project={project} />;
}

function ProjectNavFallback() {
  return (
    <div className="mb-8 space-y-4">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}
