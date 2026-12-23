import { getCatalogSnapshot, type WorkspaceSnapshot } from "@/lib/catalog-store";
import type { Project } from "@devintel/types";

export type { WorkspaceSnapshot } from "@/lib/catalog-store";
export { slugifyWorkspaceName } from "@/lib/workspace-slug";
export {
  createLocalProject,
  resetCatalogStoreForTests,
  seedTestCatalog,
  updateLocalOrganization,
} from "@/lib/catalog-store";

export function getWorkspace(): WorkspaceSnapshot {
  return getCatalogSnapshot();
}

export function listProjects(): Project[] {
  return getWorkspace().projects;
}

export function getProjectById(projectId: string): Project | null {
  return listProjects().find((project) => project.id === projectId) ?? null;
}

export const BUILD_PROJECT_PARAM = "00000000-0000-4000-8000-000000000000";

export function getProjectStaticParams(): { projectId: string }[] {
  // Cache Components requires at least one param at build time. Live catalog
  // ids must not be included: changing generateStaticParams during `next dev`
  // after creating a project crashes Turbopack. requireProject() 404s this
  // placeholder; real project ids render on demand via connection().
  return [{ projectId: BUILD_PROJECT_PARAM }];
}
