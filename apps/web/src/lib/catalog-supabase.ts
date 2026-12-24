import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { WorkspaceSnapshot } from "@/lib/catalog-store";
import {
  mapOrganization,
  mapProject,
  readPublicSupabaseEnv,
  type OrganizationRow,
  type ProjectRow,
} from "@devintel/database";
import type { Organization, Project } from "@devintel/types";
import { isLocalDevelopmentAccessEnabled } from "@/lib/local-auth";

export function supabaseCatalogEnabled(): boolean {
  return !isLocalDevelopmentAccessEnabled() && readPublicSupabaseEnv().configured;
}

export async function loadCatalogFromSupabase(): Promise<WorkspaceSnapshot | null> {
  const client = await createSupabaseServerClient();
  if (!client) {
    return null;
  }
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) {
    return null;
  }

  const memberships = await client
    .from("memberships")
    .select("organization_id")
    .eq("profile_id", user.id)
    .limit(1);
  if (memberships.error) {
    return null;
  }
  const organizationId = memberships.data?.[0]?.organization_id;
  if (!organizationId) {
    return null;
  }

  const organization = await client
    .from("organizations")
    .select("*")
    .eq("id", organizationId)
    .maybeSingle();
  if (organization.error || !organization.data) {
    return null;
  }

  const projects = await client
    .from("projects")
    .select("*")
    .eq("organization_id", organizationId)
    .order("updated_at", { ascending: false });
  if (projects.error) {
    return null;
  }

  return {
    organization: mapOrganization(organization.data as OrganizationRow),
    projects: ((projects.data ?? []) as ProjectRow[]).map(mapProject),
  };
}

export async function persistOrganization(input: {
  name: string;
  slug: string;
}): Promise<{ ok: true; organization: Organization } | { ok: false; message: string }> {
  const client = await createSupabaseServerClient();
  if (!client) {
    return { ok: false, message: "Authentication is not configured." };
  }
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) {
    return { ok: false, message: "Sign in to create an organization." };
  }

  const existing = await loadCatalogFromSupabase();
  if (existing) {
    const updated = await client
      .from("organizations")
      .update({ name: input.name, slug: input.slug })
      .eq("id", existing.organization.id)
      .select("*")
      .maybeSingle();
    if (updated.error || !updated.data) {
      return { ok: false, message: updated.error?.message ?? "Could not update the organization." };
    }
    return { ok: true, organization: mapOrganization(updated.data as OrganizationRow) };
  }

  const inserted = await client
    .from("organizations")
    .insert({
      name: input.name,
      slug: input.slug,
      created_by: user.id,
    })
    .select("*")
    .maybeSingle();
  if (inserted.error || !inserted.data) {
    return { ok: false, message: inserted.error?.message ?? "Could not create the organization." };
  }
  return { ok: true, organization: mapOrganization(inserted.data as OrganizationRow) };
}

export async function persistProject(input: {
  name: string;
  slug: string;
  description: string | null;
}): Promise<{ ok: true; project: Project } | { ok: false; message: string }> {
  const client = await createSupabaseServerClient();
  if (!client) {
    return { ok: false, message: "Authentication is not configured." };
  }
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) {
    return { ok: false, message: "Sign in to create a project." };
  }

  const catalog = await loadCatalogFromSupabase();
  if (!catalog) {
    return { ok: false, message: "Create an organization before adding a project." };
  }

  const inserted = await client
    .from("projects")
    .insert({
      organization_id: catalog.organization.id,
      name: input.name,
      slug: input.slug,
      description: input.description,
      status: "provisioning",
      created_by: user.id,
    })
    .select("*")
    .maybeSingle();
  if (inserted.error || !inserted.data) {
    return { ok: false, message: inserted.error?.message ?? "Could not create the project." };
  }
  return { ok: true, project: mapProject(inserted.data as ProjectRow) };
}

export async function persistProjectUpdate(input: {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  status?: Project["status"];
}): Promise<{ ok: true; project: Project } | { ok: false; message: string }> {
  const client = await createSupabaseServerClient();
  if (!client) {
    return { ok: false, message: "Authentication is not configured." };
  }

  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) {
    return { ok: false, message: "Sign in to update a project." };
  }

  const catalog = await loadCatalogFromSupabase();
  if (!catalog) {
    return { ok: false, message: "Create an organization before updating a project." };
  }

  const update = {
    name: input.name,
    slug: input.slug,
    description: input.description,
  } as {
    name: string;
    slug: string;
    description: string | null;
    status?: Project["status"];
  };
  if (input.status) {
    update.status = input.status;
  }

  const updated = await client
    .from("projects")
    .update(update)
    .eq("id", input.id)
    .eq("organization_id", catalog.organization.id)
    .select("*")
    .maybeSingle();
  if (updated.error) {
    return { ok: false, message: updated.error.message };
  }
  if (!updated.data) {
    return { ok: false, message: "Unknown project or insufficient permission." };
  }
  return { ok: true, project: mapProject(updated.data as ProjectRow) };
}
