import {
  analyzeRepository,
  classifyPath,
  createGithubAppClient,
  hashWebhookPayload,
  loadSampleServiceFiles,
  mergeRepositoryAnalysis,
  planCommitSync,
  readGithubAppEnv,
  SAMPLE_SERVICE_FULL_NAME,
  sampleServiceCommitSha,
  type EvidenceRecord,
  type FileAnalysis,
  type GithubAppClient,
  type RepositoryAnalysis,
  type SourceFile,
  type WebhookPlan,
} from "@devintel/github";
import { getWorkspace } from "@/lib/workspace";
import { logger } from "@/lib/logger";

export type StoredRepository = {
  id: string;
  projectId: string;
  organizationId: string;
  fullName: string;
  owner: string;
  name: string;
  externalId: string;
  installationId: string | null;
  defaultBranch: string;
  htmlUrl: string | null;
  description: string | null;
  language: string | null;
  isPrivate: boolean | null;
  status: "connected" | "disconnected" | "revoked";
  lastSyncedSha: string | null;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  lastSyncStatus: "idle" | "queued" | "running" | "succeeded" | "failed" | null;
  source: "github" | "fixture";
};

export type StoredInstallation = {
  id: string;
  organizationId: string;
  githubInstallationId: string;
  accountLogin: string;
  accountType: "User" | "Organization";
  repositorySelection: "all" | "selected";
  githubCreatedAt: string | null;
  connectedAt: string;
  disconnectedAt: string | null;
};

export type StoredAnalysisStage = {
  id: string;
  stageId: string;
  status: "pending" | "queued" | "running" | "completed" | "failed" | "skipped" | "not_configured";
  attempt: number;
  startedAt: string | null;
  completedAt: string | null;
  processedCount: number | null;
  findingCount: number | null;
  evidenceCount: number | null;
  error: string | null;
  stats: Record<string, unknown>;
};

export type StoredAnalysis = {
  id: string;
  repositoryId: string;
  projectId: string;
  commitSha: string;
  status: "queued" | "running" | "succeeded" | "failed" | "skipped_duplicate";
  trigger: "manual" | "webhook" | "schedule";
  languages: string[];
  frameworks: string[];
  buildSystems: string[];
  packageManagers: string[];
  dependencies: RepositoryAnalysis["dependencies"];
  stats: RepositoryAnalysis["stats"];
  files: FileAnalysis[];
  evidence: EvidenceRecord[];
  createdAt: string;
  error: string | null;
  mode: "full" | "incremental" | "skip" | null;
  stages: StoredAnalysisStage[];
};

export type StoredWebhookDelivery = {
  deliveryId: string;
  event: string;
  payloadHash: string;
  status: "processed" | "ignored" | "failed";
};

type GithubStoreState = {
  repositories: StoredRepository[];
  analyses: StoredAnalysis[];
  deliveries: StoredWebhookDelivery[];
  installations: StoredInstallation[];
};

type GlobalGithub = typeof globalThis & { __devintelGithubStore?: GithubStoreState };

function state(): GithubStoreState {
  const globalRef = globalThis as GlobalGithub;
  globalRef.__devintelGithubStore ??= {
    repositories: [],
    analyses: [],
    deliveries: [],
    installations: [],
  };
  return globalRef.__devintelGithubStore;
}

function now(): string {
  return new Date().toISOString();
}

function id(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function resetGithubStoreForTests(): void {
  const globalRef = globalThis as GlobalGithub;
  globalRef.__devintelGithubStore = {
    repositories: [],
    analyses: [],
    deliveries: [],
    installations: [],
  };
}

export function seedGithubInstallationForTests(installation: StoredInstallation): void {
  state().installations.push(installation);
}

export function splitRepositoryName(fullName: string): { owner: string; name: string } {
  const slash = fullName.indexOf("/");
  if (slash <= 0) {
    return { owner: "", name: fullName };
  }
  return { owner: fullName.slice(0, slash), name: fullName.slice(slash + 1) };
}

export function listProjectRepositories(projectId: string): StoredRepository[] {
  return state().repositories.filter((row) => row.projectId === projectId);
}

export function listProjectAnalyses(projectId: string): StoredAnalysis[] {
  return state()
    .analyses.filter((row) => row.projectId === projectId)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export function getLatestAnalysis(projectId: string): StoredAnalysis | null {
  return listProjectAnalyses(projectId)[0] ?? null;
}

export function getRepositoryAnalysis(repositoryId: string): StoredAnalysis | null {
  return (
    state()
      .analyses.filter((row) => row.repositoryId === repositoryId)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0] ?? null
  );
}

export function listOrganizationInstallations(organizationId: string): StoredInstallation[] {
  return state().installations.filter(
    (row) => row.organizationId === organizationId && row.disconnectedAt === null,
  );
}

export function recordWebhookDelivery(input: {
  deliveryId: string;
  event: string;
  rawBody: string;
}): { duplicate: boolean } {
  const payloadHash = hashWebhookPayload(input.rawBody);
  if (state().deliveries.some((row) => row.deliveryId === input.deliveryId)) {
    return { duplicate: true };
  }
  state().deliveries.push({
    deliveryId: input.deliveryId,
    event: input.event,
    payloadHash,
    status: "processed",
  });
  return { duplicate: false };
}

export function persistLocalInstallation(input: {
  organizationId: string;
  installationId: string;
  accountLogin: string;
  accountType: "User" | "Organization";
  repositorySelection: "all" | "selected";
  githubCreatedAt?: string | null;
}): { ok: true; installation: StoredInstallation } | { ok: false; message: string } {
  const workspace = getWorkspace();
  if (workspace.organization.id !== input.organizationId) {
    return { ok: false, message: "Installation does not belong to this organization." };
  }
  const existing = state().installations.find(
    (row) => row.githubInstallationId === input.installationId,
  );
  if (existing && existing.organizationId !== input.organizationId) {
    return { ok: false, message: "Installation is already associated with another organization." };
  }
  if (existing) {
    existing.accountLogin = input.accountLogin;
    existing.accountType = input.accountType;
    existing.repositorySelection = input.repositorySelection;
    existing.githubCreatedAt = input.githubCreatedAt ?? existing.githubCreatedAt;
    existing.disconnectedAt = null;
    logger.info("github.installation_updated", {
      organizationId: input.organizationId,
      installationId: input.installationId,
    });
    return { ok: true, installation: existing };
  }
  const installation: StoredInstallation = {
    id: id("install"),
    organizationId: input.organizationId,
    githubInstallationId: input.installationId,
    accountLogin: input.accountLogin,
    accountType: input.accountType,
    repositorySelection: input.repositorySelection,
    githubCreatedAt: input.githubCreatedAt ?? null,
    connectedAt: now(),
    disconnectedAt: null,
  };
  state().installations.push(installation);
  logger.info("github.installation_associated", {
    organizationId: input.organizationId,
    installationId: input.installationId,
    accountLogin: input.accountLogin,
  });
  return { ok: true, installation };
}

export function assertProjectOrganizationAccess(
  projectId: string,
  organizationId: string,
): { ok: true } | { ok: false; message: string } {
  const workspace = getWorkspace();
  if (workspace.organization.id !== organizationId) {
    return { ok: false, message: "Not a member of this organization." };
  }
  const project = workspace.projects.find((item) => item.id === projectId);
  if (!project || project.organizationId !== organizationId) {
    return { ok: false, message: "Project is not in this organization." };
  }
  return { ok: true };
}

export async function ingestFixtureRepository(projectId: string): Promise<
  { ok: true; repository: StoredRepository; analysis: StoredAnalysis } | { ok: false; message: string }
> {
  const workspace = getWorkspace();
  const project = workspace.projects.find((item) => item.id === projectId);
  if (!project) {
    return { ok: false, message: "Unknown project." };
  }

  const files = await loadSampleServiceFiles();
  const commitSha = sampleServiceCommitSha(files);
  const existing = state().repositories.find(
    (row) => row.projectId === projectId && row.fullName === SAMPLE_SERVICE_FULL_NAME,
  );
  if (existing?.lastSyncedSha === commitSha) {
    const analysis = state().analyses.find((row) => row.repositoryId === existing.id);
    if (analysis) {
      return { ok: true, repository: existing, analysis };
    }
  }

  const analyzed = analyzeRepository({
    commitSha,
    files,
    ...(existing?.lastSyncedSha ? { previousCommitSha: existing.lastSyncedSha } : {}),
  });

  const names = splitRepositoryName(SAMPLE_SERVICE_FULL_NAME);
  const repository: StoredRepository = existing ?? {
    id: id("repo"),
    projectId,
    organizationId: workspace.organization.id,
    fullName: SAMPLE_SERVICE_FULL_NAME,
    owner: names.owner,
    name: names.name,
    externalId: "fixture-checkout-edge",
    installationId: null,
    defaultBranch: "main",
    htmlUrl: null,
    description: "Bundled checkout fixture. Code is parsed, never executed.",
    language: "TypeScript",
    isPrivate: null,
    status: "connected",
    lastSyncedSha: null,
    lastSyncedAt: null,
    lastSyncError: null,
    lastSyncStatus: "idle",
    source: "fixture",
  };
  if (!existing) {
    state().repositories.push(repository);
  }
  const analysis = persistAnalysisRecord(repository, analyzed, "manual", "full");
  return { ok: true, repository, analysis };
}

export function associateGithubRepository(input: {
  projectId: string;
  organizationId: string;
  fullName: string;
  externalId: string;
  installationId: string;
  defaultBranch: string;
  htmlUrl: string;
  owner?: string;
  name?: string;
  description?: string | null;
  language?: string | null;
  isPrivate?: boolean | null;
}): { ok: true; repository: StoredRepository; duplicate: boolean } | { ok: false; message: string } {
  const access = assertProjectOrganizationAccess(input.projectId, input.organizationId);
  if (!access.ok) {
    return access;
  }
  const installation = state().installations.find(
    (row) =>
      row.githubInstallationId === input.installationId &&
      row.organizationId === input.organizationId &&
      row.disconnectedAt === null,
  );
  if (!installation) {
    return { ok: false, message: "GitHub installation is not associated with this organization." };
  }
  const names = splitRepositoryName(input.fullName);
  const existing = state().repositories.find(
    (row) =>
      row.projectId === input.projectId &&
      row.externalId === input.externalId &&
      row.source === "github",
  );
  if (existing) {
    existing.installationId = input.installationId;
    existing.fullName = input.fullName;
    existing.owner = input.owner ?? names.owner;
    existing.name = input.name ?? names.name;
    existing.defaultBranch = input.defaultBranch;
    existing.htmlUrl = input.htmlUrl;
    existing.description = input.description ?? existing.description;
    existing.language = input.language ?? existing.language;
    existing.isPrivate = input.isPrivate ?? existing.isPrivate;
    existing.status = "connected";
    existing.source = "github";
    return { ok: true, repository: existing, duplicate: true };
  }
  const crossProject = state().repositories.find(
    (row) =>
      row.organizationId !== input.organizationId &&
      row.externalId === input.externalId &&
      row.source === "github",
  );
  if (crossProject) {
    return { ok: false, message: "Repository belongs to another organization." };
  }
  const repository: StoredRepository = {
    id: id("repo"),
    projectId: input.projectId,
    organizationId: input.organizationId,
    fullName: input.fullName,
    owner: input.owner ?? names.owner,
    name: input.name ?? names.name,
    externalId: input.externalId,
    installationId: input.installationId,
    defaultBranch: input.defaultBranch,
    htmlUrl: input.htmlUrl,
    description: input.description ?? null,
    language: input.language ?? null,
    isPrivate: input.isPrivate ?? null,
    status: "connected",
    lastSyncedSha: null,
    lastSyncedAt: null,
    lastSyncError: null,
    lastSyncStatus: "idle",
    source: "github",
  };
  state().repositories.push(repository);
  logger.info("github.repository_associated", {
    organizationId: input.organizationId,
    projectId: input.projectId,
    externalId: input.externalId,
  });
  return { ok: true, repository, duplicate: false };
}

export function disconnectGithubRepository(
  projectId: string,
  repositoryId: string,
): { ok: true } | { ok: false; message: string } {
  const repository = state().repositories.find((row) => row.id === repositoryId && row.projectId === projectId);
  if (!repository) {
    return { ok: false, message: "Repository is not connected to this project." };
  }
  const access = assertProjectOrganizationAccess(projectId, repository.organizationId);
  if (!access.ok) {
    return access;
  }
  repository.status = "disconnected";
  logger.info("github.repository_disconnected", {
    organizationId: repository.organizationId,
    projectId,
    repositoryId,
  });
  return { ok: true };
}

export function disconnectLocalInstallation(
  organizationId: string,
  installationId: string,
): { ok: true } | { ok: false; message: string } {
  const workspace = getWorkspace();
  if (workspace.organization.id !== organizationId) {
    return { ok: false, message: "Not a member of this organization." };
  }
  const installation = state().installations.find(
    (row) => row.githubInstallationId === installationId && row.organizationId === organizationId,
  );
  if (!installation) {
    return { ok: false, message: "Unknown GitHub installation." };
  }
  installation.disconnectedAt = now();
  for (const repository of state().repositories) {
    if (repository.installationId === installationId && repository.organizationId === organizationId) {
      repository.status = "disconnected";
    }
  }
  logger.info("github.installation_disconnected", {
    organizationId,
    installationId,
  });
  return { ok: true };
}

export async function indexStoredGithubRepository(input: {
  repositoryId: string;
  trigger: StoredAnalysis["trigger"];
  commitSha?: string;
  client?: GithubAppClient;
}): Promise<{ ok: true; analysis: StoredAnalysis } | { ok: false; message: string }> {
  const repository = state().repositories.find((row) => row.id === input.repositoryId);
  if (!repository || repository.status !== "connected") {
    return { ok: false, message: "Repository is not connected." };
  }
  const access = assertProjectOrganizationAccess(repository.projectId, repository.organizationId);
  if (!access.ok) {
    return access;
  }
  if (!repository.installationId) {
    return { ok: false, message: "Repository is not associated with a GitHub App installation." };
  }
  const env = readGithubAppEnv();
  if (!env.configured && !input.client) {
    return { ok: false, message: env.reason };
  }
  const client = input.client ?? createGithubAppClient(env.configured ? env.value : unreachableGithubEnv());
  repository.lastSyncStatus = "running";
  repository.lastSyncError = null;
  try {
    const analysis = await runGithubIndex(repository, client, input.trigger, input.commitSha);
    return { ok: true, analysis };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Repository indexing failed.";
    repository.lastSyncStatus = "failed";
    repository.lastSyncError = message;
    state().analyses.push({
      id: id("analysis"),
      repositoryId: repository.id,
      projectId: repository.projectId,
      commitSha: input.commitSha ?? repository.lastSyncedSha ?? "",
      status: "failed",
      trigger: input.trigger,
      languages: [],
      frameworks: [],
      buildSystems: [],
      packageManagers: [],
      dependencies: [],
      stats: {
        fileCount: 0,
        skippedCount: 0,
        indexedCount: 0,
        symbolCount: 0,
        importCount: 0,
        endpointCount: 0,
        schemaCount: 0,
        evidenceCount: 0,
      },
      files: [],
      evidence: [],
      createdAt: now(),
      error: message,
      mode: null,
      stages: [{
        id: id("stage"),
        stageId: "repository_indexing",
        status: "failed",
        attempt: 1,
        startedAt: now(),
        completedAt: now(),
        processedCount: null,
        findingCount: null,
        evidenceCount: null,
        error: message,
        stats: {},
      }],
    });
    logger.error("github.index_failed", {
      organizationId: repository.organizationId,
      repositoryId: repository.id,
      error: message,
    });
    return { ok: false, message };
  }
}

export async function applyLocalWebhookPlan(plan: WebhookPlan): Promise<{ queued: number }> {
  if (plan.kind === "ignore") {
    return { queued: 0 };
  }

  if (plan.kind === "installation") {
    if (plan.action === "deleted") {
      for (const repository of state().repositories) {
        if (repository.installationId === plan.installationId) {
          repository.status = "revoked";
        }
      }
      const installation = state().installations.find(
        (row) => row.githubInstallationId === plan.installationId,
      );
      if (installation) {
        installation.disconnectedAt = now();
      }
      return { queued: 0 };
    }
    const known = state().installations.find((row) => row.githubInstallationId === plan.installationId);
    if (!known) {
      return { queued: 0 };
    }
    known.accountLogin = plan.accountLogin;
    known.accountType = plan.accountType;
    known.repositorySelection = plan.repositorySelection;
    return { queued: 0 };
  }

  for (const removed of plan.removedRepositories) {
    for (const repository of state().repositories) {
      if (
        repository.installationId === plan.installationId &&
        repository.externalId === removed.externalId
      ) {
        repository.status = "revoked";
      }
    }
  }

  const matched = state().repositories.filter(
    (row) =>
      row.installationId === plan.installationId &&
      row.status === "connected" &&
      plan.repositories.some((item) => item.externalId === row.externalId),
  );
  let queued = 0;
  for (const repository of matched) {
    await indexStoredGithubRepository({
      repositoryId: repository.id,
      trigger: "webhook",
      ...(plan.commitSha ? { commitSha: plan.commitSha } : {}),
    });
    queued += 1;
  }
  return { queued };
}

function unreachableGithubEnv(): never {
  throw new Error("GitHub App client is required.");
}

async function runGithubIndex(
  repository: StoredRepository,
  client: GithubAppClient,
  trigger: StoredAnalysis["trigger"],
  commitSha: string | undefined,
): Promise<StoredAnalysis> {
  const installationId = repository.installationId;
  if (!installationId) {
    throw new Error("Repository is not associated with a GitHub App installation.");
  }
  const metadata = await client.getRepository(installationId, repository.fullName);
  repository.fullName = metadata.fullName;
  repository.owner = metadata.owner;
  repository.name = metadata.name;
  repository.defaultBranch = metadata.defaultBranch;
  repository.htmlUrl = metadata.htmlUrl;
  repository.description = metadata.description;
  repository.language = metadata.language;
  repository.isPrivate = metadata.private;

  const branch = repository.defaultBranch;
  const headSha = commitSha ?? (await client.getCommitSha(installationId, repository.fullName, branch));
  if (repository.lastSyncedSha && repository.lastSyncedSha === headSha) {
    const previous = getRepositoryAnalysis(repository.id);
    if (previous) {
      repository.lastSyncStatus = "succeeded";
      repository.lastSyncedAt = now();
      const duplicate = persistAnalysisRecord(
        repository,
        {
          commitSha: headSha,
          duplicate: true,
          languages: previous.languages,
          frameworks: previous.frameworks,
          buildSystems: previous.buildSystems,
          packageManagers: previous.packageManagers,
          dependencies: previous.dependencies,
          files: previous.files,
          evidence: previous.evidence,
          stats: previous.stats,
        },
        trigger,
        "skip",
      );
      duplicate.status = "skipped_duplicate";
      return duplicate;
    }
  }

  const tree = await client.getTree(installationId, repository.fullName, headSha);
  const changed = repository.lastSyncedSha
    ? await client.compare(installationId, repository.fullName, repository.lastSyncedSha, headSha)
    : undefined;
  const plan = planCommitSync({
    currentSha: headSha,
    previousSha: repository.lastSyncedSha,
    tree,
    ...(changed ? { changed } : {}),
  });

  const files: SourceFile[] = [];
  for (const path of plan.pathsToFetch) {
    const content = await client.getFileContent(installationId, repository.fullName, path, headSha);
    if (content !== null) {
      files.push({ path, content });
    }
  }

  const previous = getRepositoryAnalysis(repository.id);
  const previousHashes = previous
    ? new Map(previous.files.map((row) => [row.file.path, row.file.contentHash]))
    : undefined;
  const analyzed = analyzeRepository({
    commitSha: headSha,
    files,
    ...(repository.lastSyncedSha ? { previousCommitSha: repository.lastSyncedSha } : {}),
    ...(previousHashes ? { previousHashes } : {}),
  });
  const merged =
    plan.mode === "incremental" && previous
      ? mergeRepositoryAnalysis(analysisFromStored(previous), analyzed, plan.pathsToDelete)
      : analyzed;

  const skippedBlobs = tree.filter((item) => {
    if (item.type !== "blob") {
      return false;
    }
    return classifyPath(item.path, item.size ?? 0).skip;
  });
  for (const blob of skippedBlobs) {
    if (merged.files.some((row) => row.file.path === blob.path)) {
      continue;
    }
    const classified = classifyPath(blob.path, blob.size ?? 0);
    merged.files.push({
      file: {
        path: blob.path,
        language: null,
        classification: classified.classification,
        contentHash: blob.sha,
        byteSize: blob.size ?? 0,
        indexed: false,
        skipReason: classified.reason,
      },
      symbols: [],
      imports: [],
      endpoints: [],
      schemaObjects: [],
    });
  }
  merged.stats.fileCount = merged.files.length;
  merged.stats.skippedCount = merged.files.filter((row) => !row.file.indexed).length;

  return persistAnalysisRecord(repository, merged, trigger, plan.mode);
}

function analysisFromStored(stored: StoredAnalysis): RepositoryAnalysis {
  return {
    commitSha: stored.commitSha,
    duplicate: stored.status === "skipped_duplicate",
    languages: stored.languages,
    frameworks: stored.frameworks,
    buildSystems: stored.buildSystems,
    packageManagers: stored.packageManagers,
    dependencies: stored.dependencies,
    files: stored.files,
    evidence: stored.evidence,
    stats: stored.stats,
  };
}

function persistAnalysisRecord(
  repository: StoredRepository,
  analyzed: RepositoryAnalysis,
  trigger: StoredAnalysis["trigger"],
  mode: StoredAnalysis["mode"],
): StoredAnalysis {
  repository.lastSyncedSha = analyzed.commitSha;
  repository.lastSyncedAt = now();
  repository.status = "connected";
  repository.lastSyncError = null;
  repository.lastSyncStatus = analyzed.duplicate ? "succeeded" : "succeeded";
  const analysis: StoredAnalysis = {
    id: id("analysis"),
    repositoryId: repository.id,
    projectId: repository.projectId,
    commitSha: analyzed.commitSha,
    status: analyzed.duplicate ? "skipped_duplicate" : "succeeded",
    trigger,
    languages: analyzed.languages,
    frameworks: analyzed.frameworks,
    buildSystems: analyzed.buildSystems,
    packageManagers: analyzed.packageManagers,
    dependencies: analyzed.dependencies,
    stats: analyzed.stats,
    files: analyzed.files,
    evidence: analyzed.evidence,
    createdAt: now(),
    error: null,
    mode,
    stages: [
      { id: id("stage"), stageId: "repository_discovery", status: "completed", attempt: 1, startedAt: now(), completedAt: now(), processedCount: 1, findingCount: null, evidenceCount: null, error: null, stats: { commitSha: analyzed.commitSha } },
      { id: id("stage"), stageId: "repository_indexing", status: "completed", attempt: 1, startedAt: now(), completedAt: now(), processedCount: analyzed.stats.indexedCount, findingCount: null, evidenceCount: null, error: null, stats: {} },
      { id: id("stage"), stageId: "repository_analysis", status: "completed", attempt: 1, startedAt: now(), completedAt: now(), processedCount: analyzed.stats.indexedCount, findingCount: analyzed.stats.evidenceCount, evidenceCount: analyzed.stats.evidenceCount, error: null, stats: {} },
      { id: id("stage"), stageId: "evidence_persistence", status: "completed", attempt: 1, startedAt: now(), completedAt: now(), processedCount: analyzed.stats.indexedCount, findingCount: analyzed.stats.evidenceCount, evidenceCount: analyzed.stats.evidenceCount, error: null, stats: {} },
    ],
  };
  state().analyses.push(analysis);
  return analysis;
}
