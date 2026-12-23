import { PageHeader } from "@/components/layout/page-header";
import { CreateProjectForm } from "@/components/projects/create-project-form";
import { ProjectCatalog } from "@/components/projects/project-catalog";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { loadWorkspace } from "@/lib/workspace-load";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Projects",
};

export default function ProjectsPage({
  searchParams,
}: PageProps<"/projects">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ProjectsBody searchParams={searchParams} />
    </Suspense>
  );
}

async function ProjectsBody({
  searchParams,
}: {
  searchParams: PageProps<"/projects">["searchParams"];
}) {
  await connection();
  const params = await searchParams;
  const queryParam = params.q;
  const initialQuery = typeof queryParam === "string" ? queryParam : "";
  const workspace = await loadWorkspace();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Catalog"
        title="Project dashboard"
        description="Create and inspect workspace projects. PRD processing, repository indexing, alignment, and Copilot live on each project."
        actions={<CapabilityBadge capability="catalog" />}
      />
      <CreateProjectForm />
      <ProjectCatalog projects={workspace.projects} initialQuery={initialQuery} />
    </div>
  );
}
