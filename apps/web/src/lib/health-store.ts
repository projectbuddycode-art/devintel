import {
  applyPatchToFiles,
  buildApprovalReport,
  generateDeterministicPatch,
  priorityScore,
  scanRepositoryHealth,
  verifyPatchStatically,
  approvalIsStale,
  canApplyToGithub,
  canApproveRemediation,
  canGenerateFix,
  canRejectRemediation,
  canRunVerification,
  type ApprovalReportBody,
  type HealthCategory,
  type HealthFindingDraft,
  type HealthScanInput,
  type HealthSeverity,
  type HealthStatus,
  type ProposedPatch,
  type SourceFileInput,
  type VerificationOutcome,
} from "@devintel/health";
import {
  createGithubAppClient,
  createGithubRemediationClient,
  loadSampleServiceFiles,
  readGithubAppEnv,
} from "@devintel/github";
import type { OrganizationRole } from "@devintel/types";
import { getLatestAnalysis, listProjectRepositories, type StoredAnalysis } from "@/lib/github-store";
import { getWorkspace } from "@/lib/workspace";

export type HealthActor = {
  role: OrganizationRole;
  actorId: string | null;
};

export const LOCAL_HEALTH_ACTOR: HealthActor = { role: "owner", actorId: null };

export type StoredHealthFinding = HealthFindingDraft & {
  id: string;
  organizationId: string;
  projectId: string;
  repositoryId: string;
  analysisRunId: string;
  commitSha: string;
  status: HealthStatus;
  priority: number;
  firstDetectedAt: string;
  lastVerifiedAt: string;
  createdAt: string;
  updatedAt: string;
};

export type StoredHealthScan = {
  id: string;
  projectId: string;
  repositoryId: string;
  analysisRunId: string;
  commitSha: string;
  createdAt: string;
  findingCount: number;
  limitations: string[];
  bySeverity: Record<HealthSeverity, number>;
  byCategory: Record<HealthCategory, number>;
};

export type StoredHealthPatch = ProposedPatch & {
  id: string;
  organizationId: string;
  projectId: string;
  findingId: string;
  baseCommitSha: string;
  createdAt: string;
};

export type StoredVerification = VerificationOutcome & {
  id: string;
  organizationId: string;
  projectId: string;
  findingId: string;
  patchId: string;
  createdAt: string;
};

export type StoredApprovalReport = {
  id: string;
  organizationId: string;
  projectId: string;
  findingId: string;
  patchId: string;
  verificationId: string;
  patchHash: string;
  body: ApprovalReportBody;
  createdAt: string;
};

export type StoredApproval = {
  id: string;
  organizationId: string;
  projectId: string;
  findingId: string;
  reportId: string;
  patchHash: string;
  decision: "approved" | "rejected" | "changes_requested";
  comment: string | null;
  actorId: string | null;
  createdAt: string;
};

export type StoredHealthDelivery = {
  id: string;
  organizationId: string;
  projectId: string;
  findingId: string;
  patchHash: string;
  branch: string | null;
  pullRequestNumber: number | null;
  pullRequestUrl: string | null;
  status: "pending" | "pushed" | "conflict" | "failed" | "unconfigured";
  error: string | null;
  createdAt: string;
};

export type StoredNotification = {
  id: string;
  organizationId: string;
  projectId: string;
  kind: string;
  title: string;
  body: string;
  dedupeKey: string;
  readAt: string | null;
  createdAt: string;
};

export type StoredAuditEvent = {
  id: string;
  organizationId: string;
  projectId: string;
  actorId: string | null;
  action: string;
  payload: Record<string, string>;
  createdAt: string;
};

export type HealthWorkspaceSnapshot = {
  scans: StoredHealthScan[];
  findings: StoredHealthFinding[];
  patches: StoredHealthPatch[];
  verifications: StoredVerification[];
  reports: StoredApprovalReport[];
  approvals: StoredApproval[];
  deliveries: StoredHealthDelivery[];
  notifications: StoredNotification[];
  latestScan: StoredHealthScan | null;
};

type SourceSnapshot = {
  projectId: string;
  commitSha: string;
  files: SourceFileInput[];
  scanInput: HealthScanInput;
};

type HealthStoreState = {
  scans: StoredHealthScan[];
  findings: StoredHealthFinding[];
  patches: StoredHealthPatch[];
  verifications: StoredVerification[];
  reports: StoredApprovalReport[];
  approvals: StoredApproval[];
  deliveries: StoredHealthDelivery[];
  notifications: StoredNotification[];
  audits: StoredAuditEvent[];
  snapshots: SourceSnapshot[];
};

type GlobalHealth = typeof globalThis & { __devintelHealthStore?: HealthStoreState };

function emptyState(): HealthStoreState {
  return {
    scans: [],
    findings: [],
    patches: [],
    verifications: [],
    reports: [],
    approvals: [],
    deliveries: [],
    notifications: [],
    audits: [],
    snapshots: [],
  };
}

function state(): HealthStoreState {
  const globalRef = globalThis as GlobalHealth;
  globalRef.__devintelHealthStore ??= emptyState();
  return globalRef.__devintelHealthStore;
}

function now(): string {
  return new Date().toISOString();
}

function id(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function resetHealthStoreForTests(): void {
  const globalRef = globalThis as GlobalHealth;
  globalRef.__devintelHealthStore = emptyState();
}

export function listHealthWorkspace(projectId: string): HealthWorkspaceSnapshot {
  return collectHealthWorkspace((row) => row.projectId === projectId);
}

export function listOrganizationHealth(projectIds: readonly string[]): HealthWorkspaceSnapshot {
  const allowed = new Set(projectIds);
  return collectHealthWorkspace((row) => allowed.has(row.projectId));
}

function collectHealthWorkspace(
  matches: (row: { projectId: string }) => boolean,
): HealthWorkspaceSnapshot {
  const scans = state()
    .scans.filter(matches)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  const findings = state()
    .findings.filter(matches)
    .sort((left, right) => right.priority - left.priority || right.createdAt.localeCompare(left.createdAt));
  return {
    scans,
    findings,
    patches: state().patches.filter(matches),
    verifications: state().verifications.filter(matches),
    reports: state().reports.filter(matches),
    approvals: state().approvals.filter(matches),
    deliveries: state().deliveries.filter(matches),
    notifications: state()
      .notifications.filter(matches)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
    latestScan: scans[0] ?? null,
  };
}

export function getHealthFinding(projectId: string, findingId: string): StoredHealthFinding | null {
  return state().findings.find((row) => row.projectId === projectId && row.id === findingId) ?? null;
}

export function listProjectNotifications(projectId: string): StoredNotification[] {
  return listHealthWorkspace(projectId).notifications;
}

export function listOrganizationNotifications(projectIds: readonly string[]): StoredNotification[] {
  const allowed = new Set(projectIds);
  return state()
    .notifications.filter((row) => allowed.has(row.projectId))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export function markNotificationRead(notificationId: string, projectIds: readonly string[]): StoredNotification | null {
  const allowed = new Set(projectIds);
  const notification = state().notifications.find(
    (row) => row.id === notificationId && allowed.has(row.projectId),
  );
  if (!notification) {
    return null;
  }
  notification.readAt = notification.readAt ?? now();
  return notification;
}

export function markAllNotificationsRead(projectIds: readonly string[]): number {
  const allowed = new Set(projectIds);
  let count = 0;
  for (const notification of state().notifications) {
    if (allowed.has(notification.projectId) && notification.readAt === null) {
      notification.readAt = now();
      count += 1;
    }
  }
  return count;
}

export async function scanProjectHealth(projectId: string): Promise<
  { ok: true; scan: StoredHealthScan } | { ok: false; message: string }
> {
  const workspace = getWorkspace();
  const project = workspace.projects.find((item) => item.id === projectId);
  if (!project) {
    return { ok: false, message: "Unknown project." };
  }
  const repository = listProjectRepositories(projectId).find((row) => row.status === "connected");
  if (!repository) {
    return { ok: false, message: "Connect a repository before scanning health." };
  }
  const analysis = getLatestAnalysis(projectId);
  if (!analysis || analysis.status === "failed") {
    return { ok: false, message: "Index the repository before scanning health." };
  }

  const loaded = await loadScanFiles(repository.source, analysis);
  if (!loaded.ok) {
    return loaded;
  }

  const scanInput = buildScanInput(analysis, loaded.files);
  const scanned = scanRepositoryHealth(scanInput);
  const timestamp = now();
  persistSnapshot({
    projectId,
    commitSha: analysis.commitSha,
    files: loaded.files,
    scanInput,
  });

  let created = 0;
  for (const draft of scanned.findings) {
    const existing = state().findings.find(
      (row) => row.projectId === projectId && row.fingerprint === draft.fingerprint,
    );
    if (existing) {
      existing.lastVerifiedAt = timestamp;
      existing.updatedAt = timestamp;
      existing.commitSha = analysis.commitSha;
      existing.analysisRunId = analysis.id;
      if (existing.status === "resolved" || existing.status === "implemented") {
        existing.status = "reopened";
        notify({
          organizationId: workspace.organization.id,
          projectId,
          kind: "finding.reopened",
          title: `Reopened: ${existing.title}`,
          body: existing.businessExplanation,
          dedupeKey: `reopened:${existing.fingerprint}:${analysis.commitSha}`,
        });
      }
      continue;
    }
    const finding: StoredHealthFinding = {
      ...draft,
      id: id("finding"),
      organizationId: workspace.organization.id,
      projectId,
      repositoryId: repository.id,
      analysisRunId: analysis.id,
      commitSha: analysis.commitSha,
      status: "new",
      priority: priorityScore(draft),
      firstDetectedAt: timestamp,
      lastVerifiedAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    state().findings.push(finding);
    created += 1;
    if (finding.severity === "critical" || finding.severity === "high") {
      notify({
        organizationId: workspace.organization.id,
        projectId,
        kind: "finding.high",
        title: finding.title,
        body: finding.businessExplanation,
        dedupeKey: `high:${finding.fingerprint}`,
      });
    }
  }

  const scan: StoredHealthScan = {
    id: id("hscan"),
    projectId,
    repositoryId: repository.id,
    analysisRunId: analysis.id,
    commitSha: analysis.commitSha,
    createdAt: timestamp,
    findingCount: scanned.findings.length,
    limitations: scanned.limitations,
    bySeverity: scanned.stats.bySeverity,
    byCategory: scanned.stats.byCategory,
  };
  state().scans.push(scan);
  audit({
    organizationId: workspace.organization.id,
    projectId,
    actorId: null,
    action: "health.scan",
    payload: { scanId: scan.id, created: String(created), findings: String(scanned.findings.length) },
  });
  return { ok: true, scan };
}

export function generateHealthFix(
  projectId: string,
  findingId: string,
  actor: HealthActor = LOCAL_HEALTH_ACTOR,
): { ok: true; patch: StoredHealthPatch } | { ok: false; message: string } {
  if (!canGenerateFix(actor.role)) {
    return { ok: false, message: "Developers and above can generate fixes. Viewers cannot." };
  }
  const finding = getHealthFinding(projectId, findingId);
  if (!finding) {
    return { ok: false, message: "Unknown finding for this project." };
  }
  const snapshot = snapshotFor(projectId, finding.commitSha);
  if (!snapshot) {
    return { ok: false, message: "Scan evidence for this commit is no longer in memory. Re-scan first." };
  }
  const patch = generateDeterministicPatch(finding, snapshot.files);
  if (!patch) {
    return {
      ok: false,
      message: "No deterministic patch is available for this rule. The finding stays open for human investigation.",
    };
  }
  const stored: StoredHealthPatch = {
    ...patch,
    id: id("patch"),
    organizationId: finding.organizationId,
    projectId,
    findingId,
    baseCommitSha: finding.commitSha,
    createdAt: now(),
  };
  state().patches.push(stored);
  finding.status = "fix_generated";
  finding.updatedAt = stored.createdAt;
  audit({
    organizationId: finding.organizationId,
    projectId,
    actorId: actor.actorId,
    action: "health.remediate",
    payload: { findingId, patchId: stored.id, hash: stored.hash },
  });
  return { ok: true, patch: stored };
}

export function verifyHealthFix(
  projectId: string,
  findingId: string,
  actor: HealthActor = LOCAL_HEALTH_ACTOR,
): { ok: true; verification: StoredVerification; report: StoredApprovalReport | null } | { ok: false; message: string } {
  if (!canRunVerification(actor.role)) {
    return { ok: false, message: "You cannot run verification with this role." };
  }
  const finding = getHealthFinding(projectId, findingId);
  if (!finding) {
    return { ok: false, message: "Unknown finding for this project." };
  }
  const patch = latestPatch(projectId, findingId);
  if (!patch) {
    return { ok: false, message: "Generate a fix before verification." };
  }
  const snapshot = snapshotFor(projectId, finding.commitSha);
  if (!snapshot) {
    return { ok: false, message: "Scan evidence for this commit is no longer in memory. Re-scan first." };
  }
  finding.status = "verification_running";
  finding.updatedAt = now();
  const outcome = verifyPatchStatically({
    scan: snapshot.scanInput,
    patch,
    fingerprint: finding.fingerprint,
  });
  const verification: StoredVerification = {
    ...outcome,
    id: id("verify"),
    organizationId: finding.organizationId,
    projectId,
    findingId,
    patchId: patch.id,
    createdAt: now(),
  };
  state().verifications.push(verification);
  if (outcome.status !== "passed") {
    finding.status = "verification_failed";
    finding.updatedAt = verification.createdAt;
    notify({
      organizationId: finding.organizationId,
      projectId,
      kind: "verification.failed",
      title: `Verification failed: ${finding.title}`,
      body: outcome.checks.find((check) => check.status === "failed")?.detail ?? "Static re-scan did not clear the finding.",
      dedupeKey: `verify-fail:${patch.hash}`,
    });
    return { ok: true, verification, report: null };
  }

  const report: StoredApprovalReport = {
    id: id("report"),
    organizationId: finding.organizationId,
    projectId,
    findingId,
    patchId: patch.id,
    verificationId: verification.id,
    patchHash: patch.hash,
    body: buildApprovalReport({
      finding,
      patch,
      verification: outcome,
      commitSha: finding.commitSha,
      approvalStatus: "awaiting_approval",
    }),
    createdAt: now(),
  };
  state().reports.push(report);
  finding.status = "awaiting_approval";
  finding.updatedAt = report.createdAt;
  notify({
    organizationId: finding.organizationId,
    projectId,
    kind: "approval.ready",
    title: `Fix ready for approval: ${finding.title}`,
    body: finding.businessExplanation,
    dedupeKey: `approval:${patch.hash}`,
  });
  return { ok: true, verification, report };
}

export function decideHealthFinding(
  projectId: string,
  findingId: string,
  decision: "approved" | "rejected" | "changes_requested",
  comment: string | null,
  actor: HealthActor = LOCAL_HEALTH_ACTOR,
): { ok: true; approval: StoredApproval } | { ok: false; message: string } {
  const finding = getHealthFinding(projectId, findingId);
  if (!finding) {
    return { ok: false, message: "Unknown finding for this project." };
  }
  if (decision === "approved" && !canApproveRemediation(actor.role, finding.sensitive)) {
    return {
      ok: false,
      message: finding.sensitive
        ? "Sensitive authentication, payment, secret, cryptography, or migration fixes require an organization owner."
        : "Only an organization owner or admin can approve remediations.",
    };
  }
  if (decision !== "approved" && !canRejectRemediation(actor.role)) {
    return { ok: false, message: "Only an organization owner or admin can reject or request changes." };
  }
  const patch = latestPatch(projectId, findingId);
  const report = latestReport(projectId, findingId);
  const verification = latestVerification(projectId, findingId);
  if (!patch || !report || !verification) {
    return { ok: false, message: "An approval report from a passing verification is required before a decision." };
  }
  if (verification.status !== "passed" || verification.patchHash !== patch.hash) {
    return { ok: false, message: "The current patch is not verified. Re-run verification." };
  }
  if (report.patchHash !== patch.hash) {
    return { ok: false, message: "The approval report does not match the current patch hash." };
  }
  if (
    approvalIsStale({
      approvedPatchHash: patch.hash,
      currentPatchHash: patch.hash,
      approvedBaseSha: patch.baseCommitSha,
      currentCommitSha: finding.commitSha,
    })
  ) {
    return { ok: false, message: "The patch is stale against the current commit. Re-scan and verify again." };
  }
  if (decision !== "approved" && !comment?.trim()) {
    return { ok: false, message: "Rejection and change requests need a comment." };
  }

  const approval: StoredApproval = {
    id: id("approval"),
    organizationId: finding.organizationId,
    projectId,
    findingId,
    reportId: report.id,
    patchHash: patch.hash,
    decision,
    comment,
    actorId: actor.actorId,
    createdAt: now(),
  };
  state().approvals.push(approval);
  finding.status =
    decision === "approved" ? "approved" : decision === "rejected" ? "investigating" : "fix_proposed";
  finding.updatedAt = approval.createdAt;
  report.body = { ...report.body, approvalStatus: decision };
  audit({
    organizationId: finding.organizationId,
    projectId,
    actorId: actor.actorId,
    action: `health.${decision}`,
    payload: { findingId, patchHash: patch.hash, approvalId: approval.id },
  });
  return { ok: true, approval };
}

export async function applyApprovedHealthFix(
  projectId: string,
  findingId: string,
  actor: HealthActor = LOCAL_HEALTH_ACTOR,
): Promise<{ ok: true; delivery: StoredHealthDelivery } | { ok: false; message: string }> {
  if (!canApplyToGithub(actor.role)) {
    return { ok: false, message: "Only an organization owner or admin can push an approved fix." };
  }
  const finding = getHealthFinding(projectId, findingId);
  if (!finding) {
    return { ok: false, message: "Unknown finding for this project." };
  }
  const patch = latestPatch(projectId, findingId);
  const report = latestReport(projectId, findingId);
  const verification = latestVerification(projectId, findingId);
  const approval = latestApproval(projectId, findingId);
  if (!patch || !report || !verification || !approval) {
    return { ok: false, message: "Approval, report, and verification are required before GitHub implementation." };
  }
  if (approval.decision !== "approved" || approval.patchHash !== patch.hash) {
    return { ok: false, message: "There is no approval for the current patch hash." };
  }
  if (verification.status !== "passed" || verification.patchHash !== patch.hash) {
    return { ok: false, message: "Verification is not valid for this patch." };
  }
  if (finding.commitSha !== patch.baseCommitSha) {
    return { ok: false, message: "The repository commit changed after approval. Re-verify before pushing." };
  }

  const repository = listProjectRepositories(projectId).find((row) => row.id === finding.repositoryId);
  const timestamp = now();
  if (!repository || repository.source !== "github" || !repository.installationId) {
    const delivery = recordDelivery({
      organizationId: finding.organizationId,
      projectId,
      findingId,
      patchHash: patch.hash,
      status: "unconfigured",
      error:
        "GitHub write is not available for this repository. The bundled fixture is never pushed. A connected GitHub App with contents:write and pull_requests:write is required.",
      createdAt: timestamp,
    });
    return { ok: true, delivery };
  }

  const env = readGithubAppEnv();
  if (!env.configured) {
    const delivery = recordDelivery({
      organizationId: finding.organizationId,
      projectId,
      findingId,
      patchHash: patch.hash,
      status: "unconfigured",
      error: env.reason,
      createdAt: timestamp,
    });
    return { ok: true, delivery };
  }

  const branch = `devintel/health/${finding.id.slice(0, 8)}`;
  try {
    const client = createGithubRemediationClient(env.value);
    await client.createBranch(
      repository.installationId,
      repository.fullName,
      branch,
      patch.baseCommitSha,
    );
    for (const file of patch.files) {
      await client.putFile({
        installationId: repository.installationId,
        fullName: repository.fullName,
        path: file.path,
        content: file.next,
        branch,
        message: `devintel: ${finding.title}`,
      });
    }
    const pr = await client.createPullRequest({
      installationId: repository.installationId,
      fullName: repository.fullName,
      title: `DevIntel: ${finding.title}`,
      body: renderPullRequestBody(report.body),
      head: branch,
      base: repository.defaultBranch,
    });
    const delivery = recordDelivery({
      organizationId: finding.organizationId,
      projectId,
      findingId,
      patchHash: patch.hash,
      status: "pushed",
      branch,
      pullRequestNumber: pr.number,
      pullRequestUrl: pr.htmlUrl,
      createdAt: timestamp,
    });
    finding.status = "implemented";
    finding.updatedAt = timestamp;
    notify({
      organizationId: finding.organizationId,
      projectId,
      kind: "github.pushed",
      title: `Approved fix pushed: ${finding.title}`,
      body: pr.htmlUrl,
      dedupeKey: `pushed:${patch.hash}`,
    });
    return { ok: true, delivery };
  } catch (error) {
    const message = error instanceof Error ? error.message : "GitHub remediation failed.";
    const delivery = recordDelivery({
      organizationId: finding.organizationId,
      projectId,
      findingId,
      patchHash: patch.hash,
      status: "failed",
      branch,
      error: message,
      createdAt: timestamp,
    });
    return { ok: true, delivery };
  }
}

export function latestPatch(projectId: string, findingId: string): StoredHealthPatch | null {
  return (
    state()
      .patches.filter((row) => row.projectId === projectId && row.findingId === findingId)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0] ?? null
  );
}

export function latestVerification(projectId: string, findingId: string): StoredVerification | null {
  return (
    state()
      .verifications.filter((row) => row.projectId === projectId && row.findingId === findingId)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0] ?? null
  );
}

export function latestReport(projectId: string, findingId: string): StoredApprovalReport | null {
  return (
    state()
      .reports.filter((row) => row.projectId === projectId && row.findingId === findingId)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0] ?? null
  );
}

export function latestApproval(projectId: string, findingId: string): StoredApproval | null {
  return (
    state()
      .approvals.filter((row) => row.projectId === projectId && row.findingId === findingId)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0] ?? null
  );
}

function persistSnapshot(snapshot: SourceSnapshot): void {
  const store = state();
  store.snapshots = store.snapshots.filter(
    (row) => !(row.projectId === snapshot.projectId && row.commitSha === snapshot.commitSha),
  );
  store.snapshots.push(snapshot);
}

function snapshotFor(projectId: string, commitSha: string): SourceSnapshot | null {
  return (
    state().snapshots.find((row) => row.projectId === projectId && row.commitSha === commitSha) ?? null
  );
}

function buildScanInput(analysis: StoredAnalysis, files: SourceFileInput[]): HealthScanInput {
  const endpoints = analysis.files.flatMap((row) =>
    row.endpoints.map((endpoint) => ({
      method: endpoint.method,
      path: endpoint.path,
      filePath: row.file.path,
      framework: endpoint.framework,
    })),
  );
  const schemaObjects = analysis.files.flatMap((row) =>
    row.schemaObjects.map((object) => ({
      kind: object.kind,
      name: object.name,
      filePath: row.file.path,
      excerpt: object.excerpt,
    })),
  );
  const dependencies = analysis.dependencies.map((dependency) => ({
    name: dependency.name,
    version: null,
    sourcePath: dependency.sourcePath,
  }));
  return {
    commitSha: analysis.commitSha,
    files,
    endpoints,
    schemaObjects,
    dependencies,
    languages: analysis.languages,
    frameworks: analysis.frameworks,
  };
}

async function loadScanFiles(
  source: "github" | "fixture",
  analysis: StoredAnalysis,
): Promise<{ ok: true; files: SourceFileInput[] } | { ok: false; message: string }> {
  if (source === "fixture") {
    const files = await loadSampleServiceFiles();
    return { ok: true, files };
  }
  const repository = listProjectRepositories(analysis.projectId).find(
    (row) => row.id === analysis.repositoryId,
  );
  if (!repository?.installationId) {
    return { ok: false, message: "GitHub installation is required to re-fetch file contents for scanning." };
  }
  const env = readGithubAppEnv();
  if (!env.configured) {
    return { ok: false, message: env.reason };
  }
  const client = createGithubAppClient(env.value);
  const files: SourceFileInput[] = [];
  for (const row of analysis.files) {
    if (!row.file.indexed) {
      continue;
    }
    const content = await client.getFileContent(
      repository.installationId,
      repository.fullName,
      row.file.path,
      analysis.commitSha,
    );
    if (content !== null) {
      files.push({ path: row.file.path, content });
    }
  }
  return { ok: true, files };
}

function notify(input: {
  organizationId: string;
  projectId: string;
  kind: string;
  title: string;
  body: string;
  dedupeKey: string;
}): void {
  const existing = state().notifications.find(
    (row) => row.organizationId === input.organizationId && row.dedupeKey === input.dedupeKey,
  );
  if (existing) {
    return;
  }
  state().notifications.push({
    id: id("note"),
    organizationId: input.organizationId,
    projectId: input.projectId,
    kind: input.kind,
    title: input.title,
    body: input.body,
    dedupeKey: input.dedupeKey,
    readAt: null,
    createdAt: now(),
  });
}

function audit(input: Omit<StoredAuditEvent, "id" | "createdAt">): void {
  state().audits.push({
    ...input,
    id: id("audit"),
    createdAt: now(),
  });
}

export function listAuditEvents(projectId: string): StoredAuditEvent[] {
  return state().audits.filter((row) => row.projectId === projectId);
}

export function listAuditEventsForProjects(projectIds: readonly string[]): StoredAuditEvent[] {
  const allowed = new Set(projectIds);
  return state()
    .audits.filter((row) => allowed.has(row.projectId))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

function recordDelivery(input: {
  organizationId: string;
  projectId: string;
  findingId: string;
  patchHash: string;
  status: StoredHealthDelivery["status"];
  createdAt: string;
  branch?: string;
  pullRequestNumber?: number;
  pullRequestUrl?: string;
  error?: string;
}): StoredHealthDelivery {
  const delivery: StoredHealthDelivery = {
    id: id("delivery"),
    organizationId: input.organizationId,
    projectId: input.projectId,
    findingId: input.findingId,
    patchHash: input.patchHash,
    branch: input.branch ?? null,
    pullRequestNumber: input.pullRequestNumber ?? null,
    pullRequestUrl: input.pullRequestUrl ?? null,
    status: input.status,
    error: input.error ?? null,
    createdAt: input.createdAt,
  };
  state().deliveries.push(delivery);
  return delivery;
}

function renderPullRequestBody(report: ApprovalReportBody): string {
  return [
    "## DevIntel approval report",
    "",
    report.findingSummary,
    "",
    report.businessProblem,
    "",
    `Patch hash: \`${report.patchHash}\``,
    `Base commit: \`${report.originalCommitSha}\``,
    "",
    "This pull request was opened after founder/admin approval. DevIntel does not merge it.",
    "",
    "### Verification",
    ...report.testsExecuted.map((check) => `- ${check.name}: ${check.status} — ${check.detail}`),
    "",
    "### Limitations",
    ...report.remainingLimitations.map((line) => `- ${line}`),
  ].join("\n");
}

export function patchedFilesPreview(projectId: string, findingId: string): SourceFileInput[] | null {
  const patch = latestPatch(projectId, findingId);
  const finding = getHealthFinding(projectId, findingId);
  if (!patch || !finding) {
    return null;
  }
  const snapshot = snapshotFor(projectId, finding.commitSha);
  if (!snapshot) {
    return null;
  }
  return applyPatchToFiles(snapshot.files, patch);
}
