import {
  createServiceClient,
  readServiceSupabaseEnv,
  type Json,
} from "@devintel/database";
import { asOrganizationId, asProjectId, type AlignmentRunPayload } from "@devintel/types";
import type { StoredAlignmentRun } from "@/lib/alignment-store";
import { getWorkspace } from "@/lib/workspace";

function asJson(value: unknown): Json {
  return JSON.parse(JSON.stringify(value)) as Json;
}

export function supabaseAlignmentEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.DEVINTEL_LOCAL_ACCESS?.trim().toLowerCase() === "1" || env.DEVINTEL_LOCAL_ACCESS?.trim().toLowerCase() === "true") {
    return false;
  }
  return readServiceSupabaseEnv(env).configured;
}

export const persistAlignmentRun = {
  async save(
    projectId: string,
    run: StoredAlignmentRun,
  ): Promise<{ ok: true; runId: string } | { ok: false; message: string }> {
    const workspace = getWorkspace();
    const project = workspace.projects.find((item) => item.id === projectId);
    if (!project) {
      return { ok: false, message: "Unknown project." };
    }
    const client = createServiceClient();
    const inserted = await client
      .from("analysis_runs")
      .insert({
        organization_id: workspace.organization.id,
        project_id: projectId,
        kind: "alignment",
        status: "succeeded",
        trigger: "manual",
        stats: asJson({ findingCount: run.findings.length, source: run.source }),
        completed_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (inserted.error || !inserted.data) {
      return { ok: false, message: inserted.error?.message ?? "Could not store alignment run." };
    }
    if (run.findings.length > 0) {
      const findings = await client.from("alignment_findings").insert(
        run.findings.map((finding) => ({
          organization_id: workspace.organization.id,
          project_id: projectId,
          analysis_run_id: inserted.data.id,
          requirement_id: asUuid(finding.requirementId),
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
      if (findings.error) {
        return { ok: false, message: findings.error.message };
      }
    }
    const scores = await client.from("alignment_scores").insert(
      run.scores.map((score) => ({
        organization_id: workspace.organization.id,
        project_id: projectId,
        analysis_run_id: inserted.data.id,
        kind: score.kind,
        score: score.score,
        formula: score.formula,
        coverage: asJson(score.coverage),
      })),
    );
    if (scores.error) {
      return { ok: false, message: scores.error.message };
    }

    const payload: AlignmentRunPayload = {
      organizationId: asOrganizationId(workspace.organization.id),
      projectId: asProjectId(projectId),
      analysisRunId: inserted.data.id,
      trigger: "manual",
    };
    await client.from("jobs").insert({
      organization_id: workspace.organization.id,
      project_id: projectId,
      kind: "alignment.run",
      status: "succeeded",
      payload: asJson(payload),
      result: asJson({
        analysisRunId: inserted.data.id,
        status: "succeeded",
        findingCount: run.findings.length,
        productAlignment: run.scores.find((score) => score.kind === "product_alignment")?.score ?? null,
        engineeringHealth: run.scores.find((score) => score.kind === "engineering_health")?.score ?? null,
      }),
      completed_at: new Date().toISOString(),
    });
    return { ok: true, runId: inserted.data.id };
  },

  async loadLatest(projectId: string): Promise<StoredAlignmentRun | null> {
    const client = createServiceClient();
    const run = await client
      .from("analysis_runs")
      .select("*")
      .eq("project_id", projectId)
      .eq("kind", "alignment")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (run.error) {
      throw new Error(run.error.message);
    }
    if (!run.data) {
      return null;
    }
    const findings = await client
      .from("alignment_findings")
      .select("*")
      .eq("analysis_run_id", run.data.id);
    if (findings.error) {
      throw new Error(findings.error.message);
    }
    const scores = await client.from("alignment_scores").select("*").eq("analysis_run_id", run.data.id);
    if (scores.error) {
      throw new Error(scores.error.message);
    }
    return {
      id: run.data.id,
      projectId,
      commitSha: null,
      createdAt: run.data.created_at,
      source: "project",
      findings: (findings.data ?? []).map((row) => ({
        requirementId: row.requirement_id ?? row.requirement_ref,
        requirementRef: row.requirement_ref,
        status: row.alignment_status,
        source: "deterministic",
        severity: row.severity,
        title: row.title,
        explanation: row.explanation,
        filePath: row.file_path,
        symbol: row.symbol,
        contentHash: row.content_hash,
        commitSha: row.commit_sha,
        businessImpact: row.business_impact,
        technicalImpact: row.technical_impact,
        confidence: Number(row.confidence),
        recommendedCorrection: row.recommended_correction,
        verificationSteps: row.verification_steps,
        evidence: Array.isArray(row.evidence) ? (row.evidence as StoredAlignmentRun["findings"][number]["evidence"]) : [],
        aiConclusion: row.ai_conclusion,
      })),
      scores: (scores.data ?? []).map((row) => ({
        kind: row.kind,
        score: row.score === null ? null : Number(row.score),
        formula: row.formula,
        coverage: coverageFromJson(row.coverage),
      })),
    };
  },
};

function coverageFromJson(value: Json): StoredAlignmentRun["scores"][number]["coverage"] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {
      requirementCount: 0,
      businessRuleCount: 0,
      acceptanceCriterionCount: 0,
      architectureComponentCount: 0,
      indexedFileCount: 0,
      evidenceRecordCount: 0,
      testResultCount: 0,
      hasRepositoryIndex: false,
      hasTestResults: false,
      testsFabricated: false,
    };
  }
  const record = value as Record<string, Json | undefined>;
  return {
    requirementCount: numberField(record["requirementCount"]),
    businessRuleCount: numberField(record["businessRuleCount"]),
    acceptanceCriterionCount: numberField(record["acceptanceCriterionCount"]),
    architectureComponentCount: numberField(record["architectureComponentCount"]),
    indexedFileCount: numberField(record["indexedFileCount"]),
    evidenceRecordCount: numberField(record["evidenceRecordCount"]),
    testResultCount: numberField(record["testResultCount"]),
    hasRepositoryIndex: record["hasRepositoryIndex"] === true,
    hasTestResults: record["hasTestResults"] === true,
    testsFabricated: false,
  };
}

function numberField(value: Json | undefined): number {
  return typeof value === "number" ? value : 0;
}

function asUuid(value: string): string | null {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
    ? value
    : null;
}
