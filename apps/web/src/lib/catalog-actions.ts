"use server";

import {
  archiveLocalProject,
  createLocalProject,
  updateLocalOrganization,
  updateLocalProject,
} from "@/lib/catalog-store";
import {
  persistOrganization,
  persistProject,
  persistProjectUpdate,
  supabaseCatalogEnabled,
} from "@/lib/catalog-supabase";
import { briefHasContent, type ProjectBriefInput } from "@/lib/project-brief";
import { upsertProjectBrief } from "@/lib/project-brief-store";
import { getWorkspace } from "@/lib/workspace";
import { loadWorkspace } from "@/lib/workspace-load";
import { slugifyWorkspaceName } from "@/lib/workspace-slug";
import { revalidatePath } from "next/cache";

export type CatalogActionResult =
  | { ok: true; id: string }
  | { ok: false; message: string };

function revalidateProject(id: string): void {
  revalidatePath("/projects");
  revalidatePath("/dashboard");
  revalidatePath("/findings");
  revalidatePath("/approvals");
  revalidatePath("/activity");
  revalidatePath("/reports");
  revalidatePath(`/projects/${id}`);
}

function saveBrief(input: {
  projectId: string;
  projectName: string;
  projectDescription: string | null;
  brief?: ProjectBriefInput;
}): void {
  if (!input.brief || !briefHasContent(input.brief)) {
    return;
  }
  const workspace = getWorkspace();
  upsertProjectBrief({
    projectId: input.projectId,
    organizationName: workspace.organization.name,
    projectName: input.projectName,
    projectDescription: input.projectDescription,
    brief: input.brief,
  });
}

export async function completeOnboardingAction(input: {
  name: string;
  slug: string;
}): Promise<CatalogActionResult> {
  const name = input.name.trim();
  const slug = slugifyWorkspaceName(input.slug);
  if (name.length < 2) {
    return { ok: false, message: "Enter an organization name." };
  }
  if (slug.length < 2) {
    return { ok: false, message: "Enter a URL-safe slug." };
  }

  if (supabaseCatalogEnabled()) {
    const persisted = await persistOrganization({ name, slug });
    if (!persisted.ok) {
      return persisted;
    }
    await loadWorkspace();
    revalidatePath("/dashboard");
    revalidatePath("/settings");
    revalidatePath("/onboarding");
    return { ok: true, id: persisted.organization.id };
  }

  const local = updateLocalOrganization({ name, slug });
  if (!local.ok) {
    return local;
  }
  revalidatePath("/dashboard");
  revalidatePath("/settings");
  return { ok: true, id: local.organization.id };
}

export async function createProjectAction(input: {
  name: string;
  description?: string;
  brief?: ProjectBriefInput;
}): Promise<CatalogActionResult> {
  const name = input.name.trim();
  const description = input.description?.trim() ? input.description.trim() : null;
  if (name.length < 2) {
    return { ok: false, message: "Enter a project name." };
  }
  const slug = slugifyWorkspaceName(name);
  if (slug.length < 2) {
    return { ok: false, message: "Enter a URL-safe project name." };
  }

  if (supabaseCatalogEnabled()) {
    const persisted = await persistProject({ name, slug, description });
    if (!persisted.ok) {
      return persisted;
    }
    saveBrief({
      projectId: persisted.project.id,
      projectName: persisted.project.name,
      projectDescription: persisted.project.description,
      ...(input.brief ? { brief: input.brief } : {}),
    });
    await loadWorkspace();
    revalidateProject(persisted.project.id);
    return { ok: true, id: persisted.project.id };
  }

  const local = createLocalProject({
    name,
    ...(description ? { description } : {}),
  });
  if (!local.ok) {
    return local;
  }
  saveBrief({
    projectId: local.project.id,
    projectName: local.project.name,
    projectDescription: local.project.description,
    ...(input.brief ? { brief: input.brief } : {}),
  });
  revalidateProject(local.project.id);
  return { ok: true, id: local.project.id };
}

export async function updateProjectAction(input: {
  id: string;
  name: string;
  description?: string;
}): Promise<CatalogActionResult> {
  const name = input.name.trim();
  const description = input.description?.trim() ? input.description.trim() : null;

  if (supabaseCatalogEnabled()) {
    const persisted = await persistProjectUpdate({
      id: input.id,
      name,
      slug: slugifyWorkspaceName(name),
      description,
    });
    if (!persisted.ok) {
      return persisted;
    }
    await loadWorkspace();
    revalidateProject(persisted.project.id);
    return { ok: true, id: persisted.project.id };
  }

  const local = updateLocalProject({
    id: input.id,
    name,
    description,
  });
  if (!local.ok) {
    return local;
  }
  revalidateProject(local.project.id);
  return { ok: true, id: local.project.id };
}

export async function archiveProjectAction(id: string): Promise<CatalogActionResult> {
  if (supabaseCatalogEnabled()) {
    const workspace = await loadWorkspace();
    const project = workspace.projects.find((item) => item.id === id);
    if (!project) {
      return { ok: false, message: "Unknown project." };
    }
    const persisted = await persistProjectUpdate({
      id,
      name: project.name,
      slug: project.slug,
      description: project.description,
      status: "archived",
    });
    if (!persisted.ok) {
      return persisted;
    }
    await loadWorkspace();
    revalidateProject(persisted.project.id);
    return { ok: true, id: persisted.project.id };
  }

  const local = archiveLocalProject(id);
  if (!local.ok) {
    return local;
  }
  revalidateProject(local.project.id);
  return { ok: true, id: local.project.id };
}

export async function saveProjectBriefAction(input: {
  projectId: string;
  brief: ProjectBriefInput;
}): Promise<CatalogActionResult> {
  const workspace = getWorkspace();
  const project = workspace.projects.find((item) => item.id === input.projectId);
  if (!project) {
    return { ok: false, message: "Unknown project." };
  }
  upsertProjectBrief({
    projectId: project.id,
    organizationName: workspace.organization.name,
    projectName: project.name,
    projectDescription: project.description,
    brief: input.brief,
  });
  revalidateProject(project.id);
  return { ok: true, id: project.id };
}
