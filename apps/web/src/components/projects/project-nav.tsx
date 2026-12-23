"use client";

import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { PATHS, PROJECT_SURFACES, isProjectSurfaceActive, projectPath } from "@/lib/routes";
import { cn } from "@/lib/utils";
import type { Project } from "@devintel/types";
import Link from "next/link";
import { usePathname } from "next/navigation";

type ProjectNavProps = {
  project: Project;
};

export function ProjectNav({ project }: ProjectNavProps) {
  const pathname = usePathname();

  return (
    <div className="mb-8 space-y-5">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={PATHS.projects} />}>Projects</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{project.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-2xl font-semibold tracking-tight">
              {project.name}
            </h1>
            <ProjectStatusBadge status={project.status} />
          </div>
          {project.description ? (
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              {project.description}
            </p>
          ) : null}
        </div>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {PROJECT_SURFACES.map((surface) => {
          const href = projectPath(project.id, surface.id);
          const active = isProjectSurfaceActive(pathname, project.id, surface.id);
          return (
            <Link
              key={surface.id}
              href={href}
              data-testid={`project-nav-${surface.id}`}
              className={cn(
                "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                active
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {surface.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
