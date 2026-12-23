import {
  asOrganizationId,
  asProjectId,
  type Organization,
  type Project,
  type ProjectStatus,
} from "@devintel/types";
import { slugifyWorkspaceName } from "@/lib/workspace-slug";

export const LOCAL_ORGANIZATION_ID = asOrganizationId("0e7a1d10-4c2b-4d8a-9f11-7d3c8b2a1e90");

export const TEST_PROJECT_A_ID = "11111111-1111-4111-8111-111111111111";
export const TEST_PROJECT_B_ID = "22222222-2222-4222-8222-222222222222";

export type WorkspaceSnapshot = {
  organization: Organization;
  projects: Project[];
};

type CatalogState = {
  organization: Organization;
  projects: Project[];
  demoSeeded: boolean;
};

type GlobalCatalog = typeof globalThis & { __devintelCatalogStore?: CatalogState };

function now(): string {
  return new Date().toISOString();
}

function emptyOrganization(): Organization {
  return {
    id: LOCAL_ORGANIZATION_ID,
    name: "Untitled workspace",
    slug: "local",
    createdBy: null,
    createdAt: now(),
    updatedAt: now(),
  };
}

function state(): CatalogState {
  const globalRef = globalThis as GlobalCatalog;
  globalRef.__devintelCatalogStore ??= {
    organization: emptyOrganization(),
    projects: [],
    demoSeeded: false,
  };
  return globalRef.__devintelCatalogStore;
}

export function isDemoCatalogEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV === "production") {
    return false;
  }
  const flag = env.DEVINTEL_DEMO_CATALOG?.trim().toLowerCase();
  return flag === "1" || flag === "true";
}

function demoOrganization(): Organization {
  return {
    id: LOCAL_ORGANIZATION_ID,
    name: "Northstar Labs",
    slug: "northstar-labs",
    createdBy: null,
    createdAt: "2026-01-12T09:00:00.000Z",
    updatedAt: "2026-12-01T09:00:00.000Z",
  };
}

function demoProjects(organizationId: Organization["id"]): Project[] {
  return [
    {
      id: asProjectId(TEST_PROJECT_A_ID),
      organizationId,
      name: "Platform API",
      slug: "platform-api",
      description: "Core service boundaries, releases, and delivery health.",
      status: "active",
      createdBy: null,
      createdAt: "2026-03-04T12:00:00.000Z",
      updatedAt: "2026-12-18T08:30:00.000Z",
    },
    {
      id: asProjectId(TEST_PROJECT_B_ID),
      organizationId,
      name: "Checkout Edge",
      slug: "checkout-edge",
      description: "Edge checkout experience currently being provisioned.",
      status: "provisioning",
      createdBy: null,
      createdAt: "2026-11-02T15:20:00.000Z",
      updatedAt: "2026-12-20T11:12:00.000Z",
    },
  ];
}

function maybeSeedDemoCatalog(): void {
  const current = state();
  if (current.demoSeeded || current.projects.length > 0) {
    return;
  }
  if (!isDemoCatalogEnabled()) {
    return;
  }
  const organization = demoOrganization();
  current.organization = organization;
  current.projects = demoProjects(organization.id);
  current.demoSeeded = true;
}

export function resetCatalogStoreForTests(): void {
  const globalRef = globalThis as GlobalCatalog;
  globalRef.__devintelCatalogStore = {
    organization: emptyOrganization(),
    projects: [],
    demoSeeded: false,
  };
}

export function replaceCatalog(snapshot: WorkspaceSnapshot): void {
  const current = state();
  current.organization = snapshot.organization;
  current.projects = [...snapshot.projects];
  current.demoSeeded = true;
}

export function getCatalogSnapshot(): WorkspaceSnapshot {
  maybeSeedDemoCatalog();
  const current = state();
  return {
    organization: current.organization,
    projects: [...current.projects],
  };
}

export function seedTestCatalog(): WorkspaceSnapshot {
  const organization = demoOrganization();
  replaceCatalog({
    organization,
    projects: demoProjects(organization.id),
  });
  return getCatalogSnapshot();
}

export function updateLocalOrganization(input: {
  name: string;
  slug: string;
}): { ok: true; organization: Organization } | { ok: false; message: string } {
  const name = input.name.trim();
  const slug = slugifyWorkspaceName(input.slug);
  if (name.length < 2) {
    return { ok: false, message: "Enter an organization name." };
  }
  if (slug.length < 2) {
    return { ok: false, message: "Enter a URL-safe slug." };
  }
  const current = state();
  current.organization = {
    ...current.organization,
    name,
    slug,
    updatedAt: now(),
  };
  return { ok: true, organization: current.organization };
}

export function createLocalProject(input: {
  name: string;
  description?: string;
  status?: ProjectStatus;
  id?: string;
}): { ok: true; project: Project } | { ok: false; message: string } {
  const name = input.name.trim();
  if (name.length < 2) {
    return { ok: false, message: "Enter a project name." };
  }
  const current = state();
  const baseSlug = slugifyWorkspaceName(name);
  if (baseSlug.length < 2) {
    return { ok: false, message: "Enter a URL-safe project name." };
  }
  let slug = baseSlug;
  let suffix = 2;
  while (current.projects.some((project) => project.slug === slug)) {
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }
  const createdAt = now();
  const project: Project = {
    id: asProjectId(input.id ?? crypto.randomUUID()),
    organizationId: current.organization.id,
    name,
    slug,
    description: input.description?.trim() ? input.description.trim() : null,
    status: input.status ?? "provisioning",
    createdBy: null,
    createdAt,
    updatedAt: createdAt,
  };
  current.projects = [project, ...current.projects];
  current.organization = { ...current.organization, updatedAt: createdAt };
  return { ok: true, project };
}

export function updateLocalProject(input: {
  id: string;
  name?: string;
  description?: string | null;
  status?: ProjectStatus;
}): { ok: true; project: Project } | { ok: false; message: string } {
  const current = state();
  const index = current.projects.findIndex((project) => project.id === input.id);
  const existing = index >= 0 ? current.projects[index] : undefined;
  if (index < 0 || !existing) {
    return { ok: false, message: "Unknown project." };
  }
  const name = input.name?.trim() ?? existing.name;
  if (name.length < 2) {
    return { ok: false, message: "Enter a project name." };
  }
  const next: Project = {
    ...existing,
    name,
    description:
      input.description === undefined
        ? existing.description
        : input.description?.trim()
          ? input.description.trim()
          : null,
    status: input.status ?? existing.status,
    updatedAt: now(),
  };
  current.projects = current.projects.map((project, projectIndex) =>
    projectIndex === index ? next : project,
  );
  current.organization = { ...current.organization, updatedAt: next.updatedAt };
  return { ok: true, project: next };
}

export function archiveLocalProject(
  id: string,
): { ok: true; project: Project } | { ok: false; message: string } {
  return updateLocalProject({ id, status: "archived" });
}
