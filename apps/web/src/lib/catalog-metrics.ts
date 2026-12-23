import { projectStatusLabel } from "@/lib/format";
import { PROJECT_STATUSES, type Project, type ProjectStatus } from "@devintel/types";

export type StatusCount = {
  status: ProjectStatus;
  name: string;
  count: number;
};

export function countProjectsByStatus(projects: Project[]): StatusCount[] {
  return PROJECT_STATUSES.map((status) => ({
    status,
    name: projectStatusLabel(status),
    count: projects.filter((project) => project.status === status).length,
  }));
}

export function countByStatus(projects: Project[], status: ProjectStatus): number {
  return projects.filter((project) => project.status === status).length;
}

export function filterProjects(
  projects: Project[],
  input: { query: string; status: "all" | ProjectStatus },
): Project[] {
  const query = input.query.trim().toLowerCase();
  return projects.filter((project) => {
    const haystack = `${project.name} ${project.slug} ${project.description ?? ""}`.toLowerCase();
    const matchesQuery = query.length === 0 || haystack.includes(query);
    const matchesStatus = input.status === "all" || project.status === input.status;
    return matchesQuery && matchesStatus;
  });
}
