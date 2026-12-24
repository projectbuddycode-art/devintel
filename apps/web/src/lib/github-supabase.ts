import {
  createServiceClient,
  readServiceSupabaseEnv,
  type DevIntelServiceClient,
  type Json,
  type RepositoryEndpointRow,
  type RepositoryEvidenceRow,
  type RepositoryImportRow,
  type RepositoryRow,
  type RepositorySchemaObjectRow,
  type RepositorySymbolRow,
} from "@devintel/database";
import type { GithubRepository, WebhookPlan } from "@devintel/github";
import { asOrganizationId, asProjectId, type RepoSyncPayload } from "@devintel/types";
import type { StoredAnalysis, StoredInstallation, StoredRepository } from "@/lib/github-store";
import { splitRepositoryName } from "@/lib/github-store";

function asJson(value: unknown): Json {
  return JSON.parse(JSON.stringify(value)) as Json;
}

export function supabaseGithubEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.DEVINTEL_LOCAL_ACCESS?.trim().toLowerCase() === "1" || env.DEVINTEL_LOCAL_ACCESS?.trim().toLowerCase() === "true") {
    return false;
  }
  return readServiceSupabaseEnv(env).configured;
}

function serviceClient(env: NodeJS.ProcessEnv = process.env): DevIntelServiceClient {
  return createServiceClient(env);
}

export async function recordSupabaseWebhookDelivery(input: {
  deliveryId: string;
  event: string;
  payloadHash: string;
  action?: string;
  installationId?: string;
}): Promise<{ duplicate: boolean; retry: boolean }> {
  const client = serviceClient();
  const inserted = await client.from("github_webhook_deliveries").insert({
    delivery_id: input.deliveryId,
    event: input.event,
    payload_hash: input.payloadHash,
    status: "received",
    ...(input.action ? { action: input.action } : {}),
    ...(input.installationId ? { installation_id: input.installationId } : {}),
  });
  if (!inserted.error) {
    return { duplicate: false, retry: false };
  }
  if (inserted.error.code !== "23505") {
    throw new Error(inserted.error.message);
  }
  const existing = await client
    .from("github_webhook_deliveries")
    .select("status")
    .eq("delivery_id", input.deliveryId)
    .maybeSingle();
  if (existing.error) {
    throw new Error(existing.error.message);
  }
  const status = existing.data?.status;
  if (status === "processed" || status === "ignored") {
    return { duplicate: true, retry: false };
  }
  return { duplicate: true, retry: true };
}

export async function markSupabaseWebhookDelivery(
  deliveryId: string,
  status: "processed" | "ignored" | "failed",
  error?: string,
): Promise<void> {
  const client = serviceClient();
  const updated = await client
    .from("github_webhook_deliveries")
    .update({
      status,
      processed_at: new Date().toISOString(),
      ...(error ? { error } : { error: null }),
    })
    .eq("delivery_id", deliveryId);
  if (updated.error) {
    throw new Error(updated.error.message);
  }
}

export async function persistGithubInstallation(input: {
  organizationId: string;
  installationId: string;
  accountLogin: string;
  accountType: "User" | "Organization";
  repositorySelection: "all" | "selected";
  githubCreatedAt?: string | null;
}): Promise<void> {
  const client = serviceClient();
  const existing = await client
    .from("github_installations")
    .select("organization_id")
    .eq("github_installation_id", input.installationId)
    .maybeSingle();
  if (existing.error) {
    throw new Error(existing.error.message);
  }
  if (existing.data && existing.data.organization_id !== input.organizationId) {
    throw new Error("Installation is already associated with another organization.");
  }
  const row = {
    organization_id: input.organizationId,
    github_installation_id: input.installationId,
    account_login: input.accountLogin,
    account_type: input.accountType,
    repository_selection: input.repositorySelection,
    disconnected_at: null,
    ...(input.githubCreatedAt ? { github_created_at: input.githubCreatedAt } : {}),
  };
  if (existing.data) {
    const updated = await client
      .from("github_installations")
      .update(row)
      .eq("github_installation_id", input.installationId);
    if (updated.error) {
      throw new Error(updated.error.message);
    }
    return;
  }
  const inserted = await client.from("github_installations").insert(row);
  if (inserted.error) {
    throw new Error(inserted.error.message);
  }
}

export async function listSupabaseInstallations(organizationId: string): Promise<StoredInstallation[]> {
  const client = serviceClient();
  const result = await client
    .from("github_installations")
    .select("*")
    .eq("organization_id", organizationId)
    .is("disconnected_at", null)
    .order("created_at", { ascending: true });
  if (result.error) {
    throw new Error(result.error.message);
  }
  return (result.data ?? []).map((row) => ({
    id: row.id,
    organizationId: row.organization_id,
    githubInstallationId: row.github_installation_id,
    accountLogin: row.account_login,
    accountType: row.account_type,
    repositorySelection: row.repository_selection ?? "selected",
    githubCreatedAt: row.github_created_at,
    connectedAt: row.created_at,
    disconnectedAt: row.disconnected_at,
  }));
}

export async function disconnectSupabaseInstallation(
  organizationId: string,
  installationId: string,
): Promise<void> {
  const client = serviceClient();
  const updated = await client
    .from("github_installations")
    .update({ disconnected_at: new Date().toISOString() })
    .eq("organization_id", organizationId)
    .eq("github_installation_id", installationId);
  if (updated.error) {
    throw new Error(updated.error.message);
  }
  const repos = await client
    .from("repositories")
    .update({ status: "disconnected" })
    .eq("organization_id", organizationId)
    .eq("installation_id", installationId);
  if (repos.error) {
    throw new Error(repos.error.message);
  }
}

export async function disconnectSupabaseRepository(
  organizationId: string,
  projectId: string,
  repositoryId: string,
): Promise<void> {
  const client = serviceClient();
  const updated = await client
    .from("repositories")
    .update({ status: "disconnected" })
    .eq("id", repositoryId)
    .eq("project_id", projectId)
    .eq("organization_id", organizationId);
  if (updated.error) {
    throw new Error(updated.error.message);
  }
}

export async function associateSupabaseRepositories(input: {
  organizationId: string;
  projectId: string;
  installationId: string;
  repositories: GithubRepository[];
}): Promise<StoredRepository[]> {
  const client = serviceClient();
  const installation = await client
    .from("github_installations")
    .select("organization_id, disconnected_at")
    .eq("github_installation_id", input.installationId)
    .maybeSingle();
  if (installation.error) {
    throw new Error(installation.error.message);
  }
  if (
    !installation.data ||
    installation.data.organization_id !== input.organizationId ||
    installation.data.disconnected_at
  ) {
    throw new Error("GitHub installation is not associated with this organization.");
  }

  const stored: StoredRepository[] = [];
  for (const repo of input.repositories) {
    const existing = await client
      .from("repositories")
      .select("*")
      .eq("project_id", input.projectId)
      .eq("provider", "github")
      .eq("external_id", String(repo.id))
      .maybeSingle();
    if (existing.error) {
      throw new Error(existing.error.message);
    }
    if (existing.data) {
      const updated = await client
        .from("repositories")
        .update({
          installation_id: input.installationId,
          full_name: repo.fullName,
          owner: repo.owner,
          name: repo.name,
          default_branch: repo.defaultBranch,
          html_url: repo.htmlUrl,
          description: repo.description,
          language: repo.language,
          is_private: repo.private,
          status: "connected",
        })
        .eq("id", existing.data.id)
        .select("*")
        .single();
      if (updated.error || !updated.data) {
        throw new Error(updated.error?.message ?? "Could not update repository association.");
      }
      stored.push(mapRepository(updated.data));
      continue;
    }
    const inserted = await client
      .from("repositories")
      .insert({
        organization_id: input.organizationId,
        project_id: input.projectId,
        provider: "github",
        external_id: String(repo.id),
        full_name: repo.fullName,
        owner: repo.owner,
        name: repo.name,
        default_branch: repo.defaultBranch,
        installation_id: input.installationId,
        html_url: repo.htmlUrl,
        description: repo.description,
        language: repo.language,
        is_private: repo.private,
        status: "connected",
      })
      .select("*")
      .single();
    if (inserted.error || !inserted.data) {
      throw new Error(inserted.error?.message ?? "Could not associate repository.");
    }
    stored.push(mapRepository(inserted.data));
  }
  return stored;
}

export async function enqueueRepoSyncJobs(input: {
  repositories: StoredRepository[];
  trigger: RepoSyncPayload["trigger"];
  commitSha?: string;
}): Promise<number> {
  const client = serviceClient();
  let queued = 0;
  for (const repository of input.repositories) {
    const run = await client
      .from("analysis_runs")
      .insert({
        organization_id: repository.organizationId,
        project_id: repository.projectId,
        kind: "repository",
        status: "queued",
        trigger: input.trigger,
        repository_id: repository.id,
        branch: repository.defaultBranch,
        commit_sha: input.commitSha ?? null,
        stats: asJson({ repositoryId: repository.id }),
      })
      .select("id")
      .single();
    if (run.error || !run.data) {
      throw new Error(run.error?.message ?? "Could not create analysis run.");
    }
    await client
      .from("analysis_run_stages")
      .upsert(
        [
          "repository_discovery",
          "repository_indexing",
          "repository_analysis",
          "evidence_persistence",
        ].map((stageId) => ({
          organization_id: repository.organizationId,
          project_id: repository.projectId,
          analysis_run_id: run.data.id,
          stage_id: stageId,
          status: "queued",
          attempt: 1,
          stats: asJson({ branch: repository.defaultBranch }),
        })),
        { onConflict: "analysis_run_id,stage_id,attempt" },
      );
    await client
      .from("repositories")
      .update({ last_sync_status: "queued", last_sync_error: null })
      .eq("id", repository.id);
    const payload: RepoSyncPayload = {
      organizationId: asOrganizationId(repository.organizationId),
      projectId: asProjectId(repository.projectId),
      repositoryId: repository.id,
      analysisRunId: run.data.id,
      trigger: input.trigger,
      ...(input.commitSha ? { commitSha: input.commitSha } : {}),
    };
    const job = await client.from("jobs").insert({
      organization_id: repository.organizationId,
      project_id: repository.projectId,
      kind: "repo.sync",
      status: "queued",
      payload: asJson(payload),
    });
    if (job.error) {
      throw new Error(job.error.message);
    }
    queued += 1;
  }
  return queued;
}

export async function applySupabaseWebhookPlan(plan: WebhookPlan): Promise<{ queued: number }> {
  if (plan.kind === "ignore") {
    return { queued: 0 };
  }

  const client = serviceClient();

  if (plan.kind === "installation") {
    if (plan.action === "deleted") {
      const revoked = await client
        .from("repositories")
        .update({ status: "revoked" })
        .eq("installation_id", plan.installationId);
      if (revoked.error) {
        throw new Error(revoked.error.message);
      }
      return { queued: 0 };
    }
    const existing = await client
      .from("github_installations")
      .select("organization_id")
      .eq("github_installation_id", plan.installationId)
      .maybeSingle();
    if (existing.error) {
      throw new Error(existing.error.message);
    }
    if (existing.data) {
      await persistGithubInstallation({
        organizationId: existing.data.organization_id,
        installationId: plan.installationId,
        accountLogin: plan.accountLogin,
        accountType: plan.accountType,
        repositorySelection: plan.repositorySelection,
      });
    }
    return { queued: 0 };
  }

  if (plan.removedRepositories.length > 0) {
    const removedIds = plan.removedRepositories.map((repo) => repo.externalId);
    const revoked = await client
      .from("repositories")
      .update({ status: "revoked" })
      .eq("installation_id", plan.installationId)
      .in("external_id", removedIds);
    if (revoked.error) {
      throw new Error(revoked.error.message);
    }
  }

  const associated = await client
    .from("repositories")
    .select("*")
    .eq("installation_id", plan.installationId)
    .eq("status", "connected");
  if (associated.error) {
    throw new Error(associated.error.message);
  }
  const wanted = new Set(plan.repositories.map((repo) => repo.externalId));
  const matched = (associated.data ?? []).filter((row) => wanted.has(row.external_id));
  if (matched.length === 0) {
    return { queued: 0 };
  }
  const queued = await enqueueRepoSyncJobs({
    repositories: matched.map(mapRepository),
    trigger: "webhook",
    ...(plan.commitSha ? { commitSha: plan.commitSha } : {}),
  });
  return { queued };
}

export async function listSupabaseProjectRepositories(projectId: string): Promise<StoredRepository[]> {
  const client = serviceClient();
  const result = await client
    .from("repositories")
    .select("*")
    .eq("project_id", projectId)
    .order("full_name", { ascending: true });
  if (result.error) {
    throw new Error(result.error.message);
  }
  return (result.data ?? []).map(mapRepository);
}

export async function getSupabaseLatestAnalysis(projectId: string): Promise<StoredAnalysis | null> {
  const client = serviceClient();
  const repos = await client
    .from("repositories")
    .select("*")
    .eq("project_id", projectId)
    .not("last_synced_sha", "is", null)
    .order("last_synced_at", { ascending: false })
    .limit(1);
  if (repos.error) {
    throw new Error(repos.error.message);
  }
  const repository = repos.data?.[0];
  if (!repository?.last_synced_sha) {
    return null;
  }

  const files = await client
    .from("repository_files")
    .select("*")
    .eq("repository_id", repository.id)
    .eq("commit_sha", repository.last_synced_sha);
  if (files.error) {
    throw new Error(files.error.message);
  }
  const fileRows = files.data ?? [];
  const fileIds = fileRows.map((row) => row.id);

  const [symbols, imports, endpoints, schemas, evidence, run] = await Promise.all([
    fileIds.length > 0
      ? client.from("repository_symbols").select("*").in("file_id", fileIds)
      : Promise.resolve({ data: [] as RepositorySymbolRow[], error: null }),
    fileIds.length > 0
      ? client.from("repository_imports").select("*").in("file_id", fileIds)
      : Promise.resolve({ data: [] as RepositoryImportRow[], error: null }),
    fileIds.length > 0
      ? client.from("repository_endpoints").select("*").in("file_id", fileIds)
      : Promise.resolve({ data: [] as RepositoryEndpointRow[], error: null }),
    fileIds.length > 0
      ? client.from("repository_schema_objects").select("*").in("file_id", fileIds)
      : Promise.resolve({ data: [] as RepositorySchemaObjectRow[], error: null }),
    client
      .from("repository_evidence")
      .select("*")
      .eq("repository_id", repository.id)
      .eq("commit_sha", repository.last_synced_sha),
    client
      .from("analysis_runs")
      .select("id, status, trigger, stats, error, started_at, completed_at")
      .eq("project_id", projectId)
      .eq("kind", "repository")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  for (const result of [symbols, imports, endpoints, schemas, evidence, run]) {
    if (result.error) {
      throw new Error(result.error.message);
    }
  }

  const symbolRows = symbols.data ?? [];
  const importRows = imports.data ?? [];
  const endpointRows = endpoints.data ?? [];
  const schemaRows = schemas.data ?? [];
  const evidenceRows = evidence.data ?? [];
  const languages = [
    ...new Set(fileRows.flatMap((row) => (row.language ? [row.language] : []))),
  ].sort();
  const latestRun = run.data;
  const stageRows = latestRun
    ? await client
        .from("analysis_run_stages")
        .select("id, stage_id, status, attempt, started_at, completed_at, processed_count, finding_count, evidence_count, error, stats")
        .eq("analysis_run_id", latestRun.id)
        .order("created_at", { ascending: true })
    : { data: [], error: null };
  if (stageRows.error) {
    throw new Error(stageRows.error.message);
  }

  return {
    id: latestRun?.id ?? `analysis-${repository.id}`,
    repositoryId: repository.id,
    projectId,
    commitSha: repository.last_synced_sha,
    status: mapRunStatus(latestRun?.status, latestRun?.stats),
    trigger: latestRun?.trigger ?? "webhook",
    languages: stringListFromStats(latestRun?.stats, "languages") ?? languages,
    frameworks: stringListFromStats(latestRun?.stats, "frameworks") ?? [],
    buildSystems: stringListFromStats(latestRun?.stats, "buildSystems") ?? [],
    packageManagers: stringListFromStats(latestRun?.stats, "packageManagers") ?? [],
    dependencies: [],
    stats: {
      fileCount: fileRows.length,
      skippedCount: fileRows.filter((row) => !row.indexed).length,
      indexedCount: fileRows.filter((row) => row.indexed).length,
      symbolCount: symbolRows.length,
      importCount: importRows.length,
      endpointCount: endpointRows.length,
      schemaCount: schemaRows.length,
      evidenceCount: evidenceRows.length,
    },
    files: fileRows.map((file) => ({
      file: {
        path: file.path,
        language: file.language,
        classification: file.classification,
        contentHash: file.content_hash,
        byteSize: file.byte_size,
        indexed: file.indexed,
        skipReason: file.indexed ? null : (file.skip_reason ?? "not indexed"),
      },
      symbols: symbolRows
        .filter((row) => row.file_id === file.id)
        .map((row) => ({
          kind: row.kind,
          name: row.name,
          startLine: row.start_line ?? 0,
          signature: row.signature ?? "",
        })),
      imports: importRows
        .filter((row) => row.file_id === file.id)
        .map((row) => ({ specifier: row.specifier, kind: row.kind })),
      endpoints: endpointRows
        .filter((row) => row.file_id === file.id)
        .map((row) => ({ method: row.method, path: row.path, framework: row.framework })),
      schemaObjects: schemaRows
        .filter((row) => row.file_id === file.id)
        .map((row) => ({
          kind: row.kind,
          name: row.name,
          excerpt: row.excerpt ?? "",
        })),
    })),
    evidence: evidenceRows.map(mapEvidence),
    createdAt: repository.last_synced_at ?? repository.updated_at,
    error: latestRun?.error ?? repository.last_sync_error,
    mode: null,
    stages: (stageRows.data ?? []).map((stage) => ({
      id: stage.id,
      stageId: stage.stage_id,
      status: stage.status,
      attempt: stage.attempt,
      startedAt: stage.started_at,
      completedAt: stage.completed_at,
      processedCount: stage.processed_count,
      findingCount: stage.finding_count,
      evidenceCount: stage.evidence_count,
      error: stage.error,
      stats: typeof stage.stats === "object" && stage.stats !== null
        ? stage.stats as Record<string, unknown>
        : {},
    })),
  };
}

function mapRepository(row: RepositoryRow): StoredRepository {
  const names = splitRepositoryName(row.full_name);
  return {
    id: row.id,
    projectId: row.project_id,
    organizationId: row.organization_id,
    fullName: row.full_name,
    owner: row.owner ?? names.owner,
    name: row.name ?? names.name,
    externalId: row.external_id,
    installationId: row.installation_id,
    defaultBranch: row.default_branch ?? "main",
    htmlUrl: row.html_url,
    description: row.description,
    language: row.language,
    isPrivate: row.is_private,
    status: row.status,
    lastSyncedSha: row.last_synced_sha,
    lastSyncedAt: row.last_synced_at,
    lastSyncError: row.last_sync_error,
    lastSyncStatus: row.last_sync_status,
    source: "github",
  };
}

function mapEvidence(row: RepositoryEvidenceRow): StoredAnalysis["evidence"][number] {
  return {
    filePath: row.file_path,
    symbol: row.symbol,
    contentHash: row.content_hash,
    commitSha: row.commit_sha,
    kind: row.kind,
  };
}

function stringListFromStats(stats: Json | undefined, key: string): string[] | null {
  if (!stats || typeof stats !== "object" || Array.isArray(stats)) {
    return null;
  }
  const value = stats[key];
  if (!Array.isArray(value)) {
    return null;
  }
  const items: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      return null;
    }
    items.push(item);
  }
  return items;
}

function mapRunStatus(
  status: string | undefined,
  stats: Json | undefined,
): StoredAnalysis["status"] {
  if (status === "failed") {
    return "failed";
  }
  if (status === "queued") {
    return "queued";
  }
  if (status === "running") {
    return "running";
  }
  if (stats && typeof stats === "object" && !Array.isArray(stats) && stats["duplicate"] === true) {
    return "skipped_duplicate";
  }
  return "succeeded";
}
