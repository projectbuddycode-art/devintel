"use client";

import { ProjectStatusBadge } from "@/components/projects/project-status-badge";
import { EmptyState } from "@/components/states/empty-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DataTable, type DataTableColumn } from "@/components/workspace/data-table";
import { FilterSelect } from "@/components/workspace/filter-select";
import { filterProjects } from "@/lib/catalog-metrics";
import { formatDate } from "@/lib/format";
import { PATHS } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { PROJECT_STATUSES, type Project, type ProjectStatus } from "@devintel/types";
import { FolderKanbanIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

type ViewMode = "cards" | "table";

type ProjectCatalogProps = {
  projects: Project[];
  initialQuery?: string;
};

export function ProjectCatalog({ projects, initialQuery = "" }: ProjectCatalogProps) {
  const [query, setQuery] = useState(initialQuery);
  const [status, setStatus] = useState<"all" | ProjectStatus>("all");
  const [view, setView] = useState<ViewMode>("cards");

  const rows = useMemo(
    () => filterProjects(projects, { query, status }),
    [projects, query, status],
  );

  const columns: DataTableColumn<Project>[] = [
    {
      id: "name",
      header: "Project",
      cell: (project) => (
        <Link href={`${PATHS.projects}/${project.id}`} className="font-medium hover:underline">
          {project.name}
        </Link>
      ),
    },
    {
      id: "slug",
      header: "Slug",
      className: "font-mono text-xs text-muted-foreground",
      cell: (project) => project.slug,
    },
    {
      id: "status",
      header: "Status",
      cell: (project) => <ProjectStatusBadge status={project.status} />,
    },
    {
      id: "updated",
      header: "Updated",
      className: "text-muted-foreground",
      cell: (project) => formatDate(project.updatedAt),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-end">
          <div className="grid min-w-0 flex-1 gap-1.5">
            <label htmlFor="project-query" className="text-xs font-medium text-muted-foreground">
              Search
            </label>
            <Input
              id="project-query"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter by name, slug, or description"
            />
          </div>
          <FilterSelect
            id="project-status"
            label="Status"
            value={status}
            onChange={(value) => setStatus(value === "all" ? "all" : (value as ProjectStatus))}
            options={[
              { value: "all", label: "All statuses" },
              ...PROJECT_STATUSES.map((item) => ({
                value: item,
                label: item.charAt(0).toUpperCase() + item.slice(1),
              })),
            ]}
          />
        </div>
        <div className="flex gap-1 rounded-lg border bg-muted/40 p-1">
          {(["cards", "table"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setView(mode)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium capitalize",
                view === mode ? "bg-background text-foreground shadow-sm" : "text-muted-foreground",
              )}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {view === "table" ? (
        <Card>
          <CardContent className="p-0">
            <DataTable
              columns={columns}
              rows={rows}
              rowKey={(project) => project.id}
              emptyTitle="No matching projects"
              emptyDescription="Try a different search or status filter. The catalog is not generating sample rows."
              emptyIcon={<FolderKanbanIcon className="size-4" />}
            />
          </CardContent>
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FolderKanbanIcon className="size-4" />}
            title="No matching projects"
            description="Try a different search or status filter. The catalog is not generating sample rows."
            className="min-h-64"
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((project) => (
            <Link key={project.id} href={`${PATHS.projects}/${project.id}`} className="block">
              <Card className="h-full transition-colors hover:bg-muted/30">
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <CardTitle>{project.name}</CardTitle>
                    <ProjectStatusBadge status={project.status} />
                  </div>
                  <CardDescription>{project.description ?? "No description"}</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="font-mono text-xs text-muted-foreground">{project.slug}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Updated {formatDate(project.updatedAt)}
                  </p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
