"use server";

import {
  createGithubAppClient,
  createInstallState,
  githubAppInstallUrl,
  readGithubAppEnv,
  type GithubRepository,
} from "@devintel/github";
import { getWorkspace } from "@/lib/workspace";
import {
  associateGithubRepository,
  disconnectGithubRepository,
  disconnectLocalInstallation,
  getLatestAnalysis,
  ingestFixtureRepository,
  indexStoredGithubRepository,
  listOrganizationInstallations,
  listProjectAnalyses,
  listProjectRepositories,
  type StoredAnalysis,
  type StoredInstallation,
  type StoredRepository,
} from "@/lib/github-store";
import {
  associateSupabaseRepositories,
  disconnectSupabaseInstallation,
  disconnectSupabaseRepository,
  enqueueRepoSyncJobs,
  getSupabaseLatestAnalysis,
  listSupabaseInstallations,
  listSupabaseProjectRepositories,
  supabaseGithubEnabled,
} from "@/lib/github-supabase";

export type DiscoverableRepository = GithubRepository & {
  installationId: string;
  connected: boolean;
};

export async function loadRepositoryWorkspaceAction(projectId: string): Promise<{
  repositories: StoredRepository[];
  analyses: StoredAnalysis[];
  latest: StoredAnalysis | null;
  installations: StoredInstallation[];
  githubConfigured: boolean;
}> {
  const env = readGithubAppEnv();
  const workspace = getWorkspace();
  const memoryRepositories = listProjectRepositories(projectId);
  const memoryAnalyses = listProjectAnalyses(projectId);
  const memoryLatest = getLatestAnalysis(projectId);
  const memoryInstallations = listOrganizationInstallations(workspace.organization.id);

  if (!supabaseGithubEnabled()) {
    return {
      repositories: memoryRepositories,
      analyses: memoryAnalyses,
      latest: memoryLatest,
      installations: memoryInstallations,
      githubConfigured: env.configured,
    };
  }

  const supabaseRepositories = await listSupabaseProjectRepositories(projectId);
  const seen = new Set(supabaseRepositories.map((row) => `${row.source}:${row.externalId}`));
  const repositories = [
    ...supabaseRepositories,
    ...memoryRepositories.filter((row) => !seen.has(`${row.source}:${row.externalId}`)),
  ];
  const supabaseLatest = await getSupabaseLatestAnalysis(projectId);
  const latest = newerAnalysis(memoryLatest, supabaseLatest);
  const supabaseInstallations = await listSupabaseInstallations(workspace.organization.id);
  const installSeen = new Set(supabaseInstallations.map((row) => row.githubInstallationId));
  const installations = [
    ...supabaseInstallations,
    ...memoryInstallations.filter((row) => !installSeen.has(row.githubInstallationId)),
  ];

  return {
    repositories,
    analyses: latest ? [latest, ...memoryAnalyses.filter((row) => row.id !== latest.id)] : memoryAnalyses,
    latest,
    installations,
    githubConfigured: env.configured,
  };
}

export async function startGithubInstallAction(
  projectId: string,
): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  const env = readGithubAppEnv();
  if (!env.configured) {
    return {
      ok: false,
      message: env.reason,
    };
  }
  const workspace = getWorkspace();
  const project = workspace.projects.find((item) => item.id === projectId);
  if (!project) {
    return { ok: false, message: "Unknown project." };
  }
  const state = createInstallState(
    {
      organizationId: workspace.organization.id,
      projectId: project.id,
    },
    env.value.clientSecret,
  );
  return { ok: true, url: githubAppInstallUrl(env.value.appSlug, state) };
}

export async function startGithubInstallForWorkspaceAction(
  projectId?: string,
): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  const workspace = getWorkspace();
  const target =
    (projectId ? workspace.projects.find((item) => item.id === projectId) : undefined) ??
    workspace.projects[0];
  if (!target) {
    return { ok: false, message: "Create a project first, then connect GitHub." };
  }
  return startGithubInstallAction(target.id);
}

export async function listAvailableGithubRepositoriesAction(
  projectId: string,
): Promise<
  { ok: true; repositories: DiscoverableRepository[] } | { ok: false; message: string }
> {
  const env = readGithubAppEnv();
  if (!env.configured) {
    return { ok: false, message: env.reason };
  }
  const workspace = getWorkspace();
  const project = workspace.projects.find((item) => item.id === projectId);
  if (!project) {
    return { ok: false, message: "Unknown project." };
  }
  const snapshot = await loadRepositoryWorkspaceAction(projectId);
  if (snapshot.installations.length === 0) {
    return { ok: true, repositories: [] };
  }
  const connected = new Set(
    snapshot.repositories
      .filter((row) => row.source === "github" && row.status === "connected")
      .map((row) => row.externalId),
  );
  const client = createGithubAppClient(env.value);
  const discovered: DiscoverableRepository[] = [];
  const seen = new Set<string>();
  for (const installation of snapshot.installations) {
    const repos = await client.listInstallationRepositories(installation.githubInstallationId);
    for (const repo of repos) {
      const key = String(repo.id);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      discovered.push({
        ...repo,
        installationId: installation.githubInstallationId,
        connected: connected.has(key),
      });
    }
  }
  return { ok: true, repositories: discovered };
}

export async function connectGithubRepositoriesAction(
  projectId: string,
  selections: { installationId: string; externalId: string }[],
): Promise<{ ok: true; connected: number; duplicates: number; queued: number } | { ok: false; message: string }> {
  const env = readGithubAppEnv();
  if (!env.configured) {
    return { ok: false, message: env.reason };
  }
  const workspace = getWorkspace();
  const project = workspace.projects.find((item) => item.id === projectId);
  if (!project) {
    return { ok: false, message: "Unknown project." };
  }
  if (selections.length === 0) {
    return { ok: false, message: "Select at least one repository." };
  }
  const available = await listAvailableGithubRepositoriesAction(projectId);
  if (!available.ok) {
    return available;
  }
  const byId = new Map(available.repositories.map((row) => [`${row.installationId}:${row.id}`, row]));
  const chosen: DiscoverableRepository[] = [];
  for (const selection of selections) {
    const repo = byId.get(`${selection.installationId}:${selection.externalId}`);
    if (!repo) {
      return { ok: false, message: "Repository is not available to this GitHub installation." };
    }
    chosen.push(repo);
  }

  let connected = 0;
  let duplicates = 0;
  const newlyAssociatedExternalIds = new Set<string>();
  const grouped = new Map<string, GithubRepository[]>();
  for (const repo of chosen) {
    const associated = associateGithubRepository({
      projectId,
      organizationId: workspace.organization.id,
      fullName: repo.fullName,
      externalId: String(repo.id),
      installationId: repo.installationId,
      defaultBranch: repo.defaultBranch,
      htmlUrl: repo.htmlUrl,
      owner: repo.owner,
      name: repo.name,
      description: repo.description,
      language: repo.language,
      isPrivate: repo.private,
    });
    if (!associated.ok) {
      return associated;
    }
    if (associated.duplicate) {
      duplicates += 1;
    } else {
      connected += 1;
      newlyAssociatedExternalIds.add(String(repo.id));
    }
    const group = grouped.get(repo.installationId) ?? [];
    group.push(repo);
    grouped.set(repo.installationId, group);
  }

  let queued = 0;
  if (supabaseGithubEnabled()) {
    for (const [installationId, repositories] of grouped) {
      const stored = await associateSupabaseRepositories({
        organizationId: workspace.organization.id,
        projectId,
        installationId,
        repositories,
      });
      const initial = stored.filter((row) => newlyAssociatedExternalIds.has(row.externalId));
      if (initial.length > 0) {
        queued += await enqueueRepoSyncJobs({ repositories: initial, trigger: "manual" });
      }
    }
  } else {
    for (const externalId of newlyAssociatedExternalIds) {
      const repository = listProjectRepositories(projectId).find((row) => row.externalId === externalId);
      if (repository) {
        const indexed = await indexStoredGithubRepository({
          repositoryId: repository.id,
          trigger: "manual",
        });
        if (!indexed.ok) {
          return indexed;
        }
        queued += 1;
      }
    }
  }

  return { ok: true, connected, duplicates, queued };
}

export async function indexGithubRepositoryAction(
  projectId: string,
  repositoryId: string,
): Promise<{ ok: true; queued: boolean } | { ok: false; message: string }> {
  const snapshot = await loadRepositoryWorkspaceAction(projectId);
  const repository = snapshot.repositories.find((row) => row.id === repositoryId && row.projectId === projectId);
  if (!repository) {
    return { ok: false, message: "Repository is not connected to this project." };
  }
  if (repository.source === "fixture") {
    const result = await ingestFixtureRepository(projectId);
    return result.ok ? { ok: true, queued: false } : result;
  }
  if (supabaseGithubEnabled()) {
    await enqueueRepoSyncJobs({ repositories: [repository], trigger: "manual" });
    return { ok: true, queued: true };
  }
  const indexed = await indexStoredGithubRepository({
    repositoryId: repository.id,
    trigger: "manual",
  });
  return indexed.ok ? { ok: true, queued: false } : indexed;
}

export async function disconnectGithubRepositoryAction(
  projectId: string,
  repositoryId: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const local = disconnectGithubRepository(projectId, repositoryId);
  if (!local.ok) {
    return local;
  }
  if (supabaseGithubEnabled()) {
    const workspace = getWorkspace();
    await disconnectSupabaseRepository(workspace.organization.id, projectId, repositoryId);
  }
  return { ok: true };
}

export async function disconnectGithubInstallationAction(
  installationId: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const workspace = getWorkspace();
  const local = disconnectLocalInstallation(workspace.organization.id, installationId);
  if (!local.ok) {
    return local;
  }
  if (supabaseGithubEnabled()) {
    await disconnectSupabaseInstallation(workspace.organization.id, installationId);
  }
  return { ok: true };
}

export async function ingestFixtureRepositoryAction(
  projectId: string,
): Promise<{ ok: true; repositoryId: string } | { ok: false; message: string }> {
  const result = await ingestFixtureRepository(projectId);
  if (!result.ok) {
    return result;
  }
  return { ok: true, repositoryId: result.repository.id };
}

function newerAnalysis(
  left: StoredAnalysis | null,
  right: StoredAnalysis | null,
): StoredAnalysis | null {
  if (!left) {
    return right;
  }
  if (!right) {
    return left;
  }
  return left.createdAt >= right.createdAt ? left : right;
}
