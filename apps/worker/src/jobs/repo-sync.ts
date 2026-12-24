import {
  analyzeRepository,
  createGithubAppClient,
  planCommitSync,
  readGithubAppEnv,
  type SourceFile,
} from "@devintel/github";
import { createServiceClient, readServiceSupabaseEnv, type Json } from "@devintel/database";
import type { RepoSyncPayload, RepoSyncResult } from "@devintel/types";
import { asJson } from "./json";

export async function runRepoSync(
  payload: RepoSyncPayload,
  env: NodeJS.ProcessEnv = process.env,
): Promise<RepoSyncResult> {
  const supabase = readServiceSupabaseEnv(env);
  if (!supabase.configured) {
    return {
      analysisRunId: payload.analysisRunId,
      status: "failed",
      fileCount: 0,
      evidenceCount: 0,
      duplicate: false,
      commitSha: null,
    };
  }

  const github = readGithubAppEnv(env);
  if (!github.configured) {
    return {
      analysisRunId: payload.analysisRunId,
      status: "failed",
      fileCount: 0,
      evidenceCount: 0,
      duplicate: false,
      commitSha: null,
    };
  }

  const client = createServiceClient(env);
  const repository = await client
    .from("repositories")
    .select("id, full_name, installation_id, default_branch, last_synced_sha")
    .eq("id", payload.repositoryId)
    .maybeSingle();
  if (repository.error || !repository.data) {
    throw new Error(repository.error?.message ?? "Repository not found.");
  }
  if (!repository.data.installation_id) {
    throw new Error("Repository is not associated with a GitHub App installation.");
  }

  const githubClient = createGithubAppClient(github.value);
  const installationId = repository.data.installation_id;
  await client
    .from("repositories")
    .update({ last_sync_status: "running", last_sync_error: null })
    .eq("id", payload.repositoryId);
  await client
    .from("analysis_runs")
    .update({
      status: "running",
      repository_id: payload.repositoryId,
      branch: repository.data.default_branch ?? "main",
      started_at: new Date().toISOString(),
      completed_at: null,
      error: null,
    })
    .eq("id", payload.analysisRunId);

  try {
    return await executeRepoSync(client, githubClient, payload, {
      installationId,
      fullName: repository.data.full_name,
      branch: repository.data.default_branch ?? "main",
      lastSyncedSha: repository.data.last_synced_sha,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Repository indexing failed.";
    const timestamp = new Date().toISOString();
    await client
      .from("analysis_run_stages")
      .update({ status: "failed", error: message, completed_at: timestamp })
      .eq("analysis_run_id", payload.analysisRunId)
      .eq("status", "running");
    await client
      .from("repositories")
      .update({ last_sync_status: "failed", last_sync_error: message })
      .eq("id", payload.repositoryId);
    await client
      .from("analysis_runs")
      .update({
        status: "failed",
        error: message,
        completed_at: new Date().toISOString(),
      })
      .eq("id", payload.analysisRunId);
    throw error;
  }
}

async function executeRepoSync(
  client: ReturnType<typeof createServiceClient>,
  githubClient: ReturnType<typeof createGithubAppClient>,
  payload: RepoSyncPayload,
  repository: {
    installationId: string;
    fullName: string;
    branch: string;
    lastSyncedSha: string | null;
  },
): Promise<RepoSyncResult> {
  const { installationId, fullName, branch } = repository;
  await upsertRepoStage(client, payload, "repository_discovery", "running", { branch });
  const headSha =
    payload.commitSha ?? (await githubClient.getCommitSha(installationId, fullName, branch));
  await upsertRepoStage(client, payload, "repository_discovery", "completed", {
    branch,
    commitSha: headSha,
  });

  if (repository.lastSyncedSha && repository.lastSyncedSha === headSha) {
    await upsertRepoStage(client, payload, "repository_indexing", "skipped", { reason: "commit_sha_unchanged" });
    await upsertRepoStage(client, payload, "repository_analysis", "skipped", { reason: "commit_sha_unchanged" });
    await upsertRepoStage(client, payload, "evidence_persistence", "skipped", { reason: "commit_sha_unchanged" });
    await client
      .from("analysis_runs")
      .update({
        status: "succeeded",
        stats: asJson({ duplicate: true, commitSha: headSha }),
        completed_at: new Date().toISOString(),
      })
      .eq("id", payload.analysisRunId);
    await client
      .from("repositories")
      .update({
        last_sync_status: "succeeded",
        last_sync_error: null,
        last_synced_at: new Date().toISOString(),
      })
      .eq("id", payload.repositoryId);
    return {
      analysisRunId: payload.analysisRunId,
      status: "skipped_duplicate",
      fileCount: 0,
      evidenceCount: 0,
      duplicate: true,
      commitSha: headSha,
    };
  }

  await upsertRepoStage(client, payload, "repository_indexing", "running", { commitSha: headSha });
  const tree = await githubClient.getTree(installationId, fullName, headSha);
  const changed = repository.lastSyncedSha
    ? await githubClient.compare(installationId, fullName, repository.lastSyncedSha, headSha)
    : undefined;
  const plan = planCommitSync({
    currentSha: headSha,
    previousSha: repository.lastSyncedSha,
    tree,
    ...(changed ? { changed } : {}),
  });

  const files: SourceFile[] = [];
  for (const path of plan.pathsToFetch) {
    const content = await githubClient.getFileContent(installationId, fullName, path, headSha);
    if (content !== null) {
      files.push({ path, content });
    }
  }

  await upsertRepoStage(client, payload, "repository_indexing", "completed", {
    commitSha: headSha,
    processedCount: files.length,
  });
  await upsertRepoStage(client, payload, "repository_analysis", "running", { commitSha: headSha });
  const analyzed = analyzeRepository({
    commitSha: headSha,
    files,
    ...(repository.lastSyncedSha ? { previousCommitSha: repository.lastSyncedSha } : {}),
  });

  await upsertRepoStage(client, payload, "repository_analysis", "completed", {
    commitSha: headSha,
    findingCount: analyzed.stats.evidenceCount,
    evidenceCount: analyzed.stats.evidenceCount,
  });
  await upsertRepoStage(client, payload, "evidence_persistence", "running", { commitSha: headSha });
  await persistAnalysis(client, payload, analyzed, headSha, {
    mode: plan.mode,
    previousSha: repository.lastSyncedSha,
    changedPaths: plan.pathsToFetch,
    pathsToDelete: plan.pathsToDelete,
  });

  await upsertRepoStage(client, payload, "evidence_persistence", "completed", {
    commitSha: headSha,
    evidenceCount: analyzed.stats.evidenceCount,
  });
  return {
    analysisRunId: payload.analysisRunId,
    status: "succeeded",
    fileCount: analyzed.stats.indexedCount,
    evidenceCount: analyzed.stats.evidenceCount,
    duplicate: false,
    commitSha: headSha,
  };
}

async function upsertRepoStage(
  client: ReturnType<typeof createServiceClient>,
  payload: RepoSyncPayload,
  stageId: string,
  status: "running" | "completed" | "failed" | "skipped",
  values: {
    branch?: string;
    commitSha?: string;
    reason?: string;
    processedCount?: number;
    findingCount?: number;
    evidenceCount?: number;
  } = {},
): Promise<void> {
  const timestamp = new Date().toISOString();
  const existing = await client
    .from("analysis_run_stages")
    .select("started_at")
    .eq("analysis_run_id", payload.analysisRunId)
    .eq("stage_id", stageId)
    .eq("attempt", 1)
    .maybeSingle();
  if (existing.error) {
    throw new Error(existing.error.message);
  }
  const startedAt = status === "running"
    ? timestamp
    : existing.data?.started_at ?? timestamp;
  const completedAt = status === "running" ? null : timestamp;
  const stats = asJson({
    ...(values.branch ? { branch: values.branch } : {}),
    ...(values.commitSha ? { commitSha: values.commitSha } : {}),
    ...(values.reason ? { reason: values.reason } : {}),
  });
  const upserted = await client
    .from("analysis_run_stages")
    .upsert(
      {
        organization_id: payload.organizationId,
        project_id: payload.projectId,
        analysis_run_id: payload.analysisRunId,
        stage_id: stageId,
        status,
        attempt: 1,
        started_at: startedAt,
        completed_at: completedAt,
        processed_count: values.processedCount ?? null,
        finding_count: values.findingCount ?? null,
        evidence_count: values.evidenceCount ?? null,
        error: null,
        stats,
      },
      { onConflict: "analysis_run_id,stage_id,attempt" },
    );
  if (upserted.error) {
    throw new Error(upserted.error.message);
  }
}

async function persistAnalysis(
  client: ReturnType<typeof createServiceClient>,
  payload: RepoSyncPayload,
  analyzed: ReturnType<typeof analyzeRepository>,
  commitSha: string,
  sync: {
    mode: "full" | "incremental" | "skip";
    previousSha: string | null;
    changedPaths: string[];
    pathsToDelete: string[];
  },
): Promise<void> {
  await client
    .from("repository_evidence")
    .delete()
    .eq("repository_id", payload.repositoryId)
    .eq("commit_sha", commitSha);
  await client.from("repository_files").delete().eq("repository_id", payload.repositoryId).eq("commit_sha", commitSha);

  for (const file of analyzed.files) {
    const inserted = await client
      .from("repository_files")
      .insert({
        organization_id: payload.organizationId,
        project_id: payload.projectId,
        repository_id: payload.repositoryId,
        path: file.file.path,
        language: file.file.language,
        classification: file.file.classification,
        content_hash: file.file.contentHash,
        commit_sha: commitSha,
        byte_size: file.file.byteSize,
        indexed: file.file.indexed,
        skip_reason: file.file.skipReason,
      })
      .select("id")
      .single();
    if (inserted.error || !inserted.data) {
      throw new Error(inserted.error?.message ?? "Could not store repository file.");
    }
    if (!file.file.indexed) {
      continue;
    }
    if (file.symbols.length > 0) {
      await client.from("repository_symbols").insert(
        file.symbols.map((symbol) => ({
          organization_id: payload.organizationId,
          project_id: payload.projectId,
          repository_id: payload.repositoryId,
          file_id: inserted.data.id,
          kind: symbol.kind,
          name: symbol.name,
          start_line: symbol.startLine,
          signature: symbol.signature,
        })),
      );
    }
    if (file.imports.length > 0) {
      await client.from("repository_imports").insert(
        file.imports.map((item) => ({
          organization_id: payload.organizationId,
          project_id: payload.projectId,
          repository_id: payload.repositoryId,
          file_id: inserted.data.id,
          specifier: item.specifier,
          kind: item.kind,
        })),
      );
    }
    if (file.endpoints.length > 0) {
      await client.from("repository_endpoints").insert(
        file.endpoints.map((endpoint) => ({
          organization_id: payload.organizationId,
          project_id: payload.projectId,
          repository_id: payload.repositoryId,
          file_id: inserted.data.id,
          method: endpoint.method,
          path: endpoint.path,
          framework: endpoint.framework,
        })),
      );
    }
    if (file.schemaObjects.length > 0) {
      await client.from("repository_schema_objects").insert(
        file.schemaObjects.map((object) => ({
          organization_id: payload.organizationId,
          project_id: payload.projectId,
          repository_id: payload.repositoryId,
          file_id: inserted.data.id,
          kind: object.kind,
          name: object.name,
          excerpt: object.excerpt,
        })),
      );
    }
  }

  if (analyzed.evidence.length > 0) {
    await client.from("repository_evidence").insert(
      analyzed.evidence.map((item) => ({
        organization_id: payload.organizationId,
        project_id: payload.projectId,
        repository_id: payload.repositoryId,
        file_path: item.filePath,
        symbol: item.symbol,
        content_hash: item.contentHash,
        commit_sha: item.commitSha,
        kind: item.kind,
      })),
    );
  }

  if (sync.mode === "incremental" && sync.previousSha && sync.previousSha !== commitSha) {
    await copyUnchangedIndex(client, payload, commitSha, {
      previousSha: sync.previousSha,
      changedPaths: sync.changedPaths,
      pathsToDelete: sync.pathsToDelete,
    });
  }

  await client
    .from("repositories")
    .update({
      last_synced_sha: commitSha,
      last_synced_at: new Date().toISOString(),
      status: "connected",
      last_sync_status: "succeeded",
      last_sync_error: null,
    })
    .eq("id", payload.repositoryId);

  await client
    .from("analysis_runs")
    .update({
      status: "succeeded",
      stats: asJson({
        ...analyzed.stats,
        languages: analyzed.languages,
        frameworks: analyzed.frameworks,
        buildSystems: analyzed.buildSystems,
        packageManagers: analyzed.packageManagers,
      }) as Json,
      completed_at: new Date().toISOString(),
    })
    .eq("id", payload.analysisRunId);
}

async function copyUnchangedIndex(
  client: ReturnType<typeof createServiceClient>,
  payload: RepoSyncPayload,
  commitSha: string,
  sync: { previousSha: string; changedPaths: string[]; pathsToDelete: string[] },
): Promise<void> {
  const skip = new Set([...sync.changedPaths, ...sync.pathsToDelete]);
  const previousFiles = await client
    .from("repository_files")
    .select("*")
    .eq("repository_id", payload.repositoryId)
    .eq("commit_sha", sync.previousSha);
  if (previousFiles.error) {
    throw new Error(previousFiles.error.message);
  }
  const unchanged = (previousFiles.data ?? []).filter((row) => !skip.has(row.path));
  for (const row of unchanged) {
    const inserted = await client
      .from("repository_files")
      .insert({
        organization_id: payload.organizationId,
        project_id: payload.projectId,
        repository_id: payload.repositoryId,
        path: row.path,
        language: row.language,
        classification: row.classification,
        content_hash: row.content_hash,
        commit_sha: commitSha,
        byte_size: row.byte_size,
        indexed: row.indexed,
        skip_reason: row.skip_reason,
      })
      .select("id")
      .single();
    if (inserted.error || !inserted.data) {
      throw new Error(inserted.error?.message ?? "Could not copy unchanged repository file.");
    }
    await copyChildRows(client, row.id, inserted.data.id, payload);
  }

  const previousEvidence = await client
    .from("repository_evidence")
    .select("*")
    .eq("repository_id", payload.repositoryId)
    .eq("commit_sha", sync.previousSha);
  if (previousEvidence.error) {
    throw new Error(previousEvidence.error.message);
  }
  const evidenceRows = (previousEvidence.data ?? []).filter((row) => !skip.has(row.file_path));
  if (evidenceRows.length === 0) {
    return;
  }
  const copied = await client.from("repository_evidence").insert(
    evidenceRows.map((row) => ({
      organization_id: payload.organizationId,
      project_id: payload.projectId,
      repository_id: payload.repositoryId,
      file_path: row.file_path,
      symbol: row.symbol,
      content_hash: row.content_hash,
      commit_sha: commitSha,
      kind: row.kind,
    })),
  );
  if (copied.error) {
    throw new Error(copied.error.message);
  }
}

async function copyChildRows(
  client: ReturnType<typeof createServiceClient>,
  previousFileId: string,
  nextFileId: string,
  payload: RepoSyncPayload,
): Promise<void> {
  const [symbols, imports, endpoints, schemas] = await Promise.all([
    client.from("repository_symbols").select("*").eq("file_id", previousFileId),
    client.from("repository_imports").select("*").eq("file_id", previousFileId),
    client.from("repository_endpoints").select("*").eq("file_id", previousFileId),
    client.from("repository_schema_objects").select("*").eq("file_id", previousFileId),
  ]);
  for (const result of [symbols, imports, endpoints, schemas]) {
    if (result.error) {
      throw new Error(result.error.message);
    }
  }
  if ((symbols.data ?? []).length > 0) {
    await client.from("repository_symbols").insert(
      (symbols.data ?? []).map((row) => ({
        organization_id: payload.organizationId,
        project_id: payload.projectId,
        repository_id: payload.repositoryId,
        file_id: nextFileId,
        kind: row.kind,
        name: row.name,
        start_line: row.start_line,
        signature: row.signature,
      })),
    );
  }
  if ((imports.data ?? []).length > 0) {
    await client.from("repository_imports").insert(
      (imports.data ?? []).map((row) => ({
        organization_id: payload.organizationId,
        project_id: payload.projectId,
        repository_id: payload.repositoryId,
        file_id: nextFileId,
        specifier: row.specifier,
        kind: row.kind,
      })),
    );
  }
  if ((endpoints.data ?? []).length > 0) {
    await client.from("repository_endpoints").insert(
      (endpoints.data ?? []).map((row) => ({
        organization_id: payload.organizationId,
        project_id: payload.projectId,
        repository_id: payload.repositoryId,
        file_id: nextFileId,
        method: row.method,
        path: row.path,
        framework: row.framework,
      })),
    );
  }
  if ((schemas.data ?? []).length > 0) {
    await client.from("repository_schema_objects").insert(
      (schemas.data ?? []).map((row) => ({
        organization_id: payload.organizationId,
        project_id: payload.projectId,
        repository_id: payload.repositoryId,
        file_id: nextFileId,
        kind: row.kind,
        name: row.name,
        excerpt: row.excerpt,
      })),
    );
  }
}

export function toRepoSyncJson(result: RepoSyncResult): Json {
  return asJson(result);
}
