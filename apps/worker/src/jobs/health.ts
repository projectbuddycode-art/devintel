import {
  generateDeterministicPatch,
  scanRepositoryHealth,
  verifyPatchStatically,
  type HealthFindingDraft,
  type PatchFile,
  type SourceFileInput,
} from "@devintel/health";
import {
  createGithubAppClient,
  createGithubRemediationClient,
  readGithubAppEnv,
} from "@devintel/github";
import { createServiceClient, readServiceSupabaseEnv, type Json } from "@devintel/database";
import type {
  HealthApplyPayload,
  HealthRemediatePayload,
  HealthScanPayload,
  HealthScanResult,
  HealthVerifyPayload,
} from "@devintel/types";
import { asJson } from "./json";

export async function runHealthScanJob(
  payload: HealthScanPayload,
  env: NodeJS.ProcessEnv = process.env,
): Promise<HealthScanResult> {
  const supabase = readServiceSupabaseEnv(env);
  const github = readGithubAppEnv(env);
  if (!supabase.configured || !github.configured) {
    return {
      analysisRunId: payload.analysisRunId,
      status: "failed",
      findingCount: 0,
      commitSha: null,
    };
  }
  const client = createServiceClient(env);
  const repository = await client
    .from("repositories")
    .select("id, full_name, installation_id, last_synced_sha")
    .eq("id", payload.repositoryId)
    .maybeSingle();
  if (repository.error || !repository.data?.installation_id || !repository.data.last_synced_sha) {
    return {
      analysisRunId: payload.analysisRunId,
      status: "failed",
      findingCount: 0,
      commitSha: null,
    };
  }
  const githubClient = createGithubAppClient(github.value);
  const files = await loadIndexedFiles(
    githubClient,
    repository.data.installation_id,
    repository.data.full_name,
    repository.data.last_synced_sha,
    payload.repositoryId,
    client,
  );
  const endpoints = await client
    .from("repository_endpoints")
    .select("method, path, framework, file_id")
    .eq("repository_id", payload.repositoryId);
  const fileRows = await client
    .from("repository_files")
    .select("id, path")
    .eq("repository_id", payload.repositoryId)
    .eq("commit_sha", repository.data.last_synced_sha);
  const fileById = new Map((fileRows.data ?? []).map((row) => [row.id, row.path]));
  const scanned = scanRepositoryHealth({
    commitSha: repository.data.last_synced_sha,
    files,
    endpoints: (endpoints.data ?? []).flatMap((row) => {
      const filePath = fileById.get(row.file_id);
      if (!filePath) {
        return [];
      }
      return [{ method: row.method, path: row.path, filePath, framework: row.framework }];
    }),
    schemaObjects: [],
    dependencies: [],
    languages: [],
    frameworks: [],
  });

  const timestamp = new Date().toISOString();
  for (const finding of scanned.findings) {
    const existing = await client
      .from("findings")
      .select("id, status")
      .eq("project_id", payload.projectId)
      .eq("fingerprint", finding.fingerprint)
      .maybeSingle();
    if (existing.data) {
      await client
        .from("findings")
        .update({
          last_verified_at: timestamp,
          commit_sha: scanned.commitSha,
          status: existing.data.status === "resolved" ? "reopened" : existing.data.status,
        })
        .eq("id", existing.data.id);
      continue;
    }
    await client.from("findings").insert({
      organization_id: payload.organizationId,
      project_id: payload.projectId,
      analysis_run_id: payload.analysisRunId,
      repository_id: payload.repositoryId,
      commit_sha: scanned.commitSha,
      fingerprint: finding.fingerprint,
      rule_id: finding.ruleId,
      severity: finding.severity,
      category: finding.category,
      title: finding.title,
      detail: finding.technicalExplanation,
      business_explanation: finding.businessExplanation,
      technical_explanation: finding.technicalExplanation,
      confidence: finding.confidence,
      evidence_type: finding.evidenceType,
      file_path: finding.filePath,
      start_line: finding.startLine,
      end_line: finding.endLine,
      symbol: finding.symbol,
      root_cause: finding.rootCause,
      business_impact: finding.businessImpact,
      operational_impact: finding.operationalImpact,
      recommended_correction: finding.recommendedCorrection,
      detection_source: finding.detectionSource,
      first_detected_at: timestamp,
      last_verified_at: timestamp,
      exploitability: finding.exploitability,
      exposure: finding.exposure,
      sensitive: finding.sensitive,
      impact_kind: finding.impactKind,
      evidence_excerpt: finding.evidenceExcerpt,
      status: "new",
    });
  }
  await client
    .from("analysis_runs")
    .update({
      status: "succeeded",
      stats: asJson({ findingCount: scanned.findings.length, limitations: scanned.limitations }),
      completed_at: timestamp,
    })
    .eq("id", payload.analysisRunId);

  return {
    analysisRunId: payload.analysisRunId,
    status: "succeeded",
    findingCount: scanned.findings.length,
    commitSha: scanned.commitSha,
  };
}

export async function runHealthRemediateJob(
  payload: HealthRemediatePayload,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Json> {
  const supabase = readServiceSupabaseEnv(env);
  if (!supabase.configured) {
    return asJson({ status: "failed", reason: "Supabase is not configured." });
  }
  const client = createServiceClient(env);
  const finding = await client.from("findings").select("*").eq("id", payload.findingId).maybeSingle();
  if (finding.error || !finding.data) {
    return asJson({ status: "failed", reason: "Finding not found." });
  }
  const github = readGithubAppEnv(env);
  if (!github.configured || !finding.data.repository_id || !finding.data.commit_sha) {
    return asJson({ status: "failed", reason: "GitHub contents are required to generate a patch." });
  }
  const repository = await client
    .from("repositories")
    .select("full_name, installation_id")
    .eq("id", finding.data.repository_id)
    .maybeSingle();
  if (repository.error || !repository.data?.installation_id) {
    return asJson({ status: "failed", reason: "Repository installation is missing." });
  }
  const githubClient = createGithubAppClient(github.value);
  const files = await loadIndexedFiles(
    githubClient,
    repository.data.installation_id,
    repository.data.full_name,
    finding.data.commit_sha,
    finding.data.repository_id,
    client,
  );
  const draft = findingDraftFromRow({
    fingerprint: finding.data.fingerprint,
    ruleId: finding.data.rule_id,
    category: finding.data.category,
    title: finding.data.title,
    businessExplanation: finding.data.business_explanation,
    technicalExplanation: finding.data.technical_explanation ?? finding.data.detail,
    severity: finding.data.severity,
    confidence: finding.data.confidence,
    evidenceType: finding.data.evidence_type,
    filePath: finding.data.file_path,
    startLine: finding.data.start_line,
    endLine: finding.data.end_line,
    symbol: finding.data.symbol,
    rootCause: finding.data.root_cause,
    businessImpact: finding.data.business_impact,
    operationalImpact: finding.data.operational_impact,
    recommendedCorrection: finding.data.recommended_correction,
    detectionSource: finding.data.detection_source,
    exploitability: finding.data.exploitability,
    exposure: finding.data.exposure,
    sensitive: finding.data.sensitive,
    impactKind: finding.data.impact_kind,
    evidenceExcerpt: finding.data.evidence_excerpt,
  });
  if (!draft) {
    return asJson({ status: "failed", reason: "Finding record is incomplete." });
  }
  const patch = generateDeterministicPatch(draft, files);
  if (!patch) {
    return asJson({ status: "failed", reason: "No deterministic patch is available for this rule." });
  }
  const inserted = await client.from("health_patches").insert({
    organization_id: payload.organizationId,
    project_id: payload.projectId,
    finding_id: payload.findingId,
    patch_hash: patch.hash,
    base_commit_sha: finding.data.commit_sha,
    generator: patch.generator,
    summary: patch.summary,
    files: asJson(patch.files),
    side_effects: asJson(patch.sideEffects),
    sensitive: patch.sensitive,
  });
  if (inserted.error) {
    return asJson({ status: "failed", reason: inserted.error.message });
  }
  await client.from("findings").update({ status: "fix_generated" }).eq("id", payload.findingId);
  return asJson({ status: "succeeded", patchHash: patch.hash });
}

export async function runHealthVerifyJob(
  payload: HealthVerifyPayload,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Json> {
  const supabase = readServiceSupabaseEnv(env);
  if (!supabase.configured) {
    return asJson({ status: "failed", reason: "Supabase is not configured." });
  }
  const client = createServiceClient(env);
  const patch = await client.from("health_patches").select("*").eq("id", payload.patchId).maybeSingle();
  const finding = await client.from("findings").select("*").eq("id", payload.findingId).maybeSingle();
  if (patch.error || finding.error || !patch.data || !finding.data || !finding.data.commit_sha) {
    return asJson({ status: "failed", reason: "Patch or finding is missing." });
  }
  const github = readGithubAppEnv(env);
  if (!github.configured || !finding.data.repository_id) {
    return asJson({ status: "failed", reason: "GitHub contents are required to verify a patch." });
  }
  const repository = await client
    .from("repositories")
    .select("full_name, installation_id")
    .eq("id", finding.data.repository_id)
    .maybeSingle();
  if (repository.error || !repository.data?.installation_id) {
    return asJson({ status: "failed", reason: "Repository installation is missing." });
  }
  const githubClient = createGithubAppClient(github.value);
  const files = await loadIndexedFiles(
    githubClient,
    repository.data.installation_id,
    repository.data.full_name,
    finding.data.commit_sha,
    finding.data.repository_id,
    client,
  );
  const proposedFiles = patchFilesFromJson(patch.data.files);
  const proposed = {
    ruleId: finding.data.rule_id ?? "",
    summary: patch.data.summary,
    files: proposedFiles,
    hash: patch.data.patch_hash,
    generator: patch.data.generator,
    sensitive: patch.data.sensitive,
    sideEffects: [] as string[],
  };
  const outcome = verifyPatchStatically({
    scan: {
      commitSha: finding.data.commit_sha,
      files,
      endpoints: [],
      schemaObjects: [],
      dependencies: [],
      languages: [],
      frameworks: [],
    },
    patch: proposed,
    fingerprint: finding.data.fingerprint ?? "",
  });
  await client.from("health_verification_runs").insert({
    organization_id: payload.organizationId,
    project_id: payload.projectId,
    finding_id: payload.findingId,
    patch_id: payload.patchId,
    patch_hash: patch.data.patch_hash,
    status: outcome.status,
    environment: outcome.environment,
    checks: asJson(outcome.checks),
    limitations: asJson(outcome.limitations),
  });
  await client
    .from("findings")
    .update({ status: outcome.status === "passed" ? "awaiting_approval" : "verification_failed" })
    .eq("id", payload.findingId);
  return asJson({ status: outcome.status, patchHash: outcome.patchHash });
}

export async function runHealthApplyJob(
  payload: HealthApplyPayload,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Json> {
  const supabase = readServiceSupabaseEnv(env);
  const github = readGithubAppEnv(env);
  if (!supabase.configured || !github.configured) {
    return asJson({ status: "unconfigured" });
  }
  const client = createServiceClient(env);
  const approval = await client.from("health_approvals").select("*").eq("id", payload.approvalId).maybeSingle();
  const finding = await client.from("findings").select("*").eq("id", payload.findingId).maybeSingle();
  if (approval.error || finding.error || !approval.data || !finding.data) {
    return asJson({ status: "failed", reason: "Approval or finding is missing." });
  }
  if (approval.data.decision !== "approved") {
    return asJson({ status: "failed", reason: "Approval is not in the approved state." });
  }
  const patch = await client
    .from("health_patches")
    .select("*")
    .eq("finding_id", payload.findingId)
    .eq("patch_hash", approval.data.patch_hash)
    .maybeSingle();
  if (patch.error || !patch.data) {
    return asJson({ status: "failed", reason: "Approved patch was not found." });
  }
  if (!finding.data.repository_id || finding.data.commit_sha !== patch.data.base_commit_sha) {
    return asJson({ status: "failed", reason: "Base commit changed after approval." });
  }
  const repository = await client
    .from("repositories")
    .select("full_name, installation_id, default_branch")
    .eq("id", finding.data.repository_id)
    .maybeSingle();
  if (repository.error || !repository.data?.installation_id) {
    return asJson({ status: "failed", reason: "Repository installation is missing." });
  }
  const filesJson = patch.data.files;
  const files = Array.isArray(filesJson) ? filesJson : [];
  const branch = `devintel/health/${payload.findingId.slice(0, 8)}`;
  try {
    const write = createGithubRemediationClient(github.value);
    await write.createBranch(
      repository.data.installation_id,
      repository.data.full_name,
      branch,
      patch.data.base_commit_sha,
    );
    for (const file of files) {
      if (typeof file !== "object" || file === null) {
        continue;
      }
      const record = file as Record<string, unknown>;
      const path = typeof record["path"] === "string" ? record["path"] : null;
      const next = typeof record["next"] === "string" ? record["next"] : null;
      if (!path || next === null) {
        continue;
      }
      await write.putFile({
        installationId: repository.data.installation_id,
        fullName: repository.data.full_name,
        path,
        content: next,
        branch,
        message: `devintel: ${finding.data.title}`,
      });
    }
    const pr = await write.createPullRequest({
      installationId: repository.data.installation_id,
      fullName: repository.data.full_name,
      title: `DevIntel: ${finding.data.title}`,
      body: `Approved patch ${patch.data.patch_hash}. DevIntel does not merge this pull request.`,
      head: branch,
      base: repository.data.default_branch ?? "main",
    });
    await client.from("health_github_deliveries").insert({
      organization_id: payload.organizationId,
      project_id: payload.projectId,
      finding_id: payload.findingId,
      patch_hash: patch.data.patch_hash,
      branch,
      pull_request_number: pr.number,
      pull_request_url: pr.htmlUrl,
      status: "pushed",
    });
    await client.from("findings").update({ status: "implemented" }).eq("id", payload.findingId);
    return asJson({ status: "pushed", pullRequestUrl: pr.htmlUrl });
  } catch (error) {
    const message = error instanceof Error ? error.message : "GitHub apply failed.";
    await client.from("health_github_deliveries").insert({
      organization_id: payload.organizationId,
      project_id: payload.projectId,
      finding_id: payload.findingId,
      patch_hash: patch.data.patch_hash,
      branch,
      status: "failed",
      error: message,
    });
    return asJson({ status: "failed", reason: message });
  }
}

async function loadIndexedFiles(
  githubClient: ReturnType<typeof createGithubAppClient>,
  installationId: string,
  fullName: string,
  commitSha: string,
  repositoryId: string,
  client: ReturnType<typeof createServiceClient>,
): Promise<SourceFileInput[]> {
  const files = await client
    .from("repository_files")
    .select("path, indexed")
    .eq("repository_id", repositoryId)
    .eq("commit_sha", commitSha);
  const collected: SourceFileInput[] = [];
  for (const row of files.data ?? []) {
    if (!row.indexed) {
      continue;
    }
    const content = await githubClient.getFileContent(installationId, fullName, row.path, commitSha);
    if (content !== null) {
      collected.push({ path: row.path, content });
    }
  }
  return collected;
}

function findingDraftFromRow(row: {
  fingerprint: string | null;
  ruleId: string | null;
  category: string;
  title: string;
  businessExplanation: string | null;
  technicalExplanation: string | null;
  severity: HealthFindingDraft["severity"];
  confidence: number | null;
  evidenceType: string | null;
  filePath: string | null;
  startLine: number | null;
  endLine: number | null;
  symbol: string | null;
  rootCause: string | null;
  businessImpact: string | null;
  operationalImpact: string | null;
  recommendedCorrection: string | null;
  detectionSource: string | null;
  exploitability: string | null;
  exposure: string | null;
  sensitive: boolean;
  impactKind: string | null;
  evidenceExcerpt: string | null;
}): HealthFindingDraft | null {
  if (!row.fingerprint || !row.ruleId) {
    return null;
  }
  const category = asCategory(row.category);
  const evidenceType = asEvidenceType(row.evidenceType);
  const exploitability = asExploitability(row.exploitability);
  const exposure = asExposure(row.exposure);
  const impactKind = asImpactKind(row.impactKind);
  if (!category || !evidenceType || !exploitability || !exposure || !impactKind) {
    return null;
  }
  return {
    fingerprint: row.fingerprint,
    ruleId: row.ruleId,
    category,
    title: row.title,
    businessExplanation: row.businessExplanation ?? row.title,
    technicalExplanation: row.technicalExplanation ?? row.title,
    severity: row.severity,
    confidence: Number(row.confidence ?? 0),
    evidenceType,
    filePath: row.filePath,
    startLine: row.startLine,
    endLine: row.endLine,
    symbol: row.symbol,
    rootCause: row.rootCause ?? "",
    businessImpact: row.businessImpact ?? "",
    operationalImpact: row.operationalImpact ?? "",
    recommendedCorrection: row.recommendedCorrection ?? "",
    detectionSource: row.detectionSource ?? "devintel.static",
    exploitability,
    exposure,
    sensitive: row.sensitive,
    impactKind,
    evidenceExcerpt: row.evidenceExcerpt,
  };
}

function patchFilesFromJson(value: Json): PatchFile[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const files: PatchFile[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const record = item as Record<string, unknown>;
    const path = typeof record["path"] === "string" ? record["path"] : null;
    const previous = typeof record["previous"] === "string" ? record["previous"] : "";
    const next = typeof record["next"] === "string" ? record["next"] : null;
    if (path && next !== null) {
      files.push({ path, previous, next });
    }
  }
  return files;
}

function asCategory(value: string): HealthFindingDraft["category"] | null {
  switch (value) {
    case "security":
    case "dependency":
    case "secret":
    case "quality":
    case "performance":
    case "database":
    case "api":
    case "testing":
    case "reliability":
      return value;
    default:
      return null;
  }
}

function asEvidenceType(value: string | null): HealthFindingDraft["evidenceType"] | null {
  switch (value) {
    case "static_pattern":
    case "dependency_advisory":
    case "schema":
    case "test_inventory":
    case "scan_tool":
      return value;
    default:
      return "static_pattern";
  }
}

function asExploitability(value: string | null): HealthFindingDraft["exploitability"] | null {
  switch (value) {
    case "unknown":
    case "local":
    case "network":
    case "public_endpoint":
      return value;
    default:
      return "unknown";
  }
}

function asExposure(value: string | null): HealthFindingDraft["exposure"] | null {
  switch (value) {
    case "unknown":
    case "internal":
    case "authenticated":
    case "public":
      return value;
    default:
      return "unknown";
  }
}

function asImpactKind(value: string | null): HealthFindingDraft["impactKind"] | null {
  switch (value) {
    case "measured":
    case "plausible":
    case "estimated":
      return value;
    default:
      return "plausible";
  }
}
