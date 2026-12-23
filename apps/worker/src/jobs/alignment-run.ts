import {
  alignProject,
  slicesFromIndexedFiles,
  type AlignmentResult,
  type AlignmentSubject,
} from "@devintel/alignment";
import { createServiceClient, readServiceSupabaseEnv, type Json } from "@devintel/database";
import type { AlignmentRunPayload, AlignmentRunResult } from "@devintel/types";
import { asJson } from "./json";

export async function runAlignmentJob(
  payload: AlignmentRunPayload,
  env: NodeJS.ProcessEnv = process.env,
): Promise<AlignmentRunResult> {
  const supabase = readServiceSupabaseEnv(env);
  if (!supabase.configured) {
    return {
      analysisRunId: payload.analysisRunId,
      status: "failed",
      findingCount: 0,
      productAlignment: null,
      engineeringHealth: null,
    };
  }

  const client = createServiceClient(env);
  const input = await loadAlignmentInput(client, payload);
  const aligned = alignProject(input);
  await persist(client, payload, aligned);

  return {
    analysisRunId: payload.analysisRunId,
    status: "succeeded",
    findingCount: aligned.findings.length,
    productAlignment: aligned.scores.find((score) => score.kind === "product_alignment")?.score ?? null,
    engineeringHealth: aligned.scores.find((score) => score.kind === "engineering_health")?.score ?? null,
  };
}

async function loadAlignmentInput(
  client: ReturnType<typeof createServiceClient>,
  payload: AlignmentRunPayload,
): Promise<Parameters<typeof alignProject>[0]> {
  const [requirements, rules, criteria, components, files] = await Promise.all([
    client.from("requirements").select("*").eq("project_id", payload.projectId).eq("status", "active"),
    client.from("business_rules").select("*").eq("project_id", payload.projectId).eq("status", "active"),
    client.from("acceptance_criteria").select("*").eq("project_id", payload.projectId),
    client.from("architecture_components").select("*").eq("project_id", payload.projectId),
    client.from("repository_files").select("*").eq("project_id", payload.projectId).eq("indexed", true),
  ]);
  for (const result of [requirements, rules, criteria, components, files]) {
    if (result.error) {
      throw new Error(result.error.message);
    }
  }

  const fileRows = files.data ?? [];
  const fileIds = fileRows.map((row) => row.id);
  const [symbols, imports, endpoints, schemas, evidence] = await Promise.all([
    fileIds.length > 0 ? client.from("repository_symbols").select("*").in("file_id", fileIds) : Promise.resolve({ data: [], error: null }),
    fileIds.length > 0 ? client.from("repository_imports").select("*").in("file_id", fileIds) : Promise.resolve({ data: [], error: null }),
    fileIds.length > 0 ? client.from("repository_endpoints").select("*").in("file_id", fileIds) : Promise.resolve({ data: [], error: null }),
    fileIds.length > 0
      ? client.from("repository_schema_objects").select("*").in("file_id", fileIds)
      : Promise.resolve({ data: [], error: null }),
    client.from("repository_evidence").select("*").eq("project_id", payload.projectId),
  ]);
  for (const result of [symbols, imports, endpoints, schemas, evidence]) {
    if (result.error) {
      throw new Error(result.error.message);
    }
  }

  const subjects: AlignmentSubject[] = [
    ...(requirements.data ?? []).map((row) => ({
      id: row.id,
      ref: row.title.match(/REQ-\d+/i)?.[0] ?? row.id.slice(0, 8),
      title: row.title,
      statement: row.statement,
      kind: "requirement" as const,
      acceptanceCriteria: (criteria.data ?? [])
        .filter((item) => item.requirement_id === row.id)
        .map((item) => item.statement),
    })),
    ...(rules.data ?? []).map((row) => ({
      id: row.id,
      ref: row.title.match(/BR-\d+/i)?.[0] ?? row.id.slice(0, 8),
      title: row.title,
      statement: row.statement,
      kind: "business_rule" as const,
      acceptanceCriteria: [],
    })),
  ];

  const commitSha = (evidence.data ?? [])[0]?.commit_sha ?? null;
  return slicesFromIndexedFiles(
    fileRows.map((file) => ({
      file: { path: file.path, contentHash: file.content_hash, indexed: file.indexed },
      symbols: (symbols.data ?? [])
        .filter((row) => row.file_id === file.id)
        .map((row) => ({ name: row.name, kind: row.kind, signature: row.signature ?? "" })),
      imports: (imports.data ?? [])
        .filter((row) => row.file_id === file.id)
        .map((row) => ({ specifier: row.specifier })),
      endpoints: (endpoints.data ?? [])
        .filter((row) => row.file_id === file.id)
        .map((row) => ({ method: row.method, path: row.path, framework: row.framework })),
      schemaObjects: (schemas.data ?? [])
        .filter((row) => row.file_id === file.id)
        .map((row) => ({ kind: row.kind, name: row.name, excerpt: row.excerpt ?? "" })),
    })),
    (evidence.data ?? []).map((row) => ({
      filePath: row.file_path,
      symbol: row.symbol,
      contentHash: row.content_hash,
      commitSha: row.commit_sha,
      kind: row.kind,
    })),
    commitSha,
    {
      subjects,
      architecture: (components.data ?? []).map((row) => ({
        key: row.key,
        name: row.name,
        kind: row.kind,
      })),
      testResults: [],
    },
  );
}

async function persist(
  client: ReturnType<typeof createServiceClient>,
  payload: AlignmentRunPayload,
  aligned: AlignmentResult,
): Promise<void> {
  await client.from("alignment_findings").delete().eq("analysis_run_id", payload.analysisRunId);
  await client.from("alignment_scores").delete().eq("analysis_run_id", payload.analysisRunId);

  if (aligned.findings.length > 0) {
    const inserted = await client.from("alignment_findings").insert(
      aligned.findings.map((finding) => ({
        organization_id: payload.organizationId,
        project_id: payload.projectId,
        analysis_run_id: payload.analysisRunId,
        requirement_id: uuidOrNull(finding.requirementId),
        requirement_ref: finding.requirementRef,
        alignment_status: finding.status,
        source: finding.source,
        severity: finding.severity,
        title: finding.title,
        explanation: finding.explanation,
        file_path: finding.filePath,
        symbol: finding.symbol,
        content_hash: finding.contentHash,
        commit_sha: finding.commitSha,
        business_impact: finding.businessImpact,
        technical_impact: finding.technicalImpact,
        confidence: finding.confidence,
        recommended_correction: finding.recommendedCorrection,
        verification_steps: finding.verificationSteps,
        evidence: asJson(finding.evidence),
        ai_conclusion: finding.aiConclusion,
      })),
    );
    if (inserted.error) {
      throw new Error(inserted.error.message);
    }
  }

  const scores = await client.from("alignment_scores").insert(
    aligned.scores.map((score) => ({
      organization_id: payload.organizationId,
      project_id: payload.projectId,
      analysis_run_id: payload.analysisRunId,
      kind: score.kind,
      score: score.score,
      formula: score.formula,
      coverage: asJson(score.coverage),
    })),
  );
  if (scores.error) {
    throw new Error(scores.error.message);
  }

  await client
    .from("analysis_runs")
    .update({
      status: "succeeded",
      stats: asJson({ findingCount: aligned.findings.length }) as Json,
      completed_at: new Date().toISOString(),
    })
    .eq("id", payload.analysisRunId);
}

function uuidOrNull(value: string): string | null {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
    ? value
    : null;
}

export function toAlignmentJson(result: AlignmentRunResult): Json {
  return asJson(result);
}
