import {
  createServiceClient,
  readServiceSupabaseEnv,
  type DevIntelServiceClient,
  type ExtractionItemRow,
  type ExtractionRunRow,
  type Json,
  type ProjectDocumentRow,
} from "@devintel/database";
import {
  PRD_STORAGE_BUCKET,
  extractText,
  hashFileBytes,
  processExtractedText,
  projectDocumentStoragePath,
  promoteApprovedItems,
  validateUpload,
  type ProjectBlueprint,
} from "@devintel/prd";
import { asOrganizationId, asProjectId, type PrdProcessPayload } from "@devintel/types";
import {
  type PromotedRequirement,
  type StoredDocument,
  type StoredExtractionItem,
  type StoredRun,
} from "@/lib/prd-store";
import { getWorkspace } from "@/lib/workspace";

function asJson(value: unknown): Json {
  return JSON.parse(JSON.stringify(value)) as Json;
}

function blueprintFromJson(value: Json): ProjectBlueprint {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {
      title: "Untitled",
      summary: "",
      explicitCount: 0,
      inferredCount: 0,
      sections: {
        objectives: [],
        requirements: [],
        businessRules: [],
        workflows: [],
        dependencies: [],
        ambiguities: [],
        contradictions: [],
      },
    };
  }
  const record = value as {
    title?: unknown;
    summary?: unknown;
    explicitCount?: unknown;
    inferredCount?: unknown;
    sections?: Partial<ProjectBlueprint["sections"]>;
  };
  return {
    title: typeof record.title === "string" ? record.title : "Untitled",
    summary: typeof record.summary === "string" ? record.summary : "",
    explicitCount: typeof record.explicitCount === "number" ? record.explicitCount : 0,
    inferredCount: typeof record.inferredCount === "number" ? record.inferredCount : 0,
    sections: {
      objectives: record.sections?.objectives ?? [],
      requirements: record.sections?.requirements ?? [],
      businessRules: record.sections?.businessRules ?? [],
      workflows: record.sections?.workflows ?? [],
      dependencies: record.sections?.dependencies ?? [],
      ambiguities: record.sections?.ambiguities ?? [],
      contradictions: record.sections?.contradictions ?? [],
    },
  };
}

function mapItem(row: ExtractionItemRow): StoredExtractionItem {
  return {
    id: row.id,
    stableKey: row.stable_key,
    kind: row.kind,
    provenance: row.provenance,
    title: row.title,
    statement: row.statement,
    sourceRef: row.source_ref,
    quote: row.quote,
    payload:
      typeof row.payload === "object" && row.payload !== null && !Array.isArray(row.payload)
        ? (row.payload as Record<string, unknown>)
        : {},
    sortOrder: row.sort_order,
    status: row.status,
  };
}

function mapDocument(row: ProjectDocumentRow): StoredDocument {
  return {
    id: row.id,
    projectId: row.project_id,
    organizationId: row.organization_id,
    title: row.title,
    kind: "prd",
    currentVersionId: row.current_version_id,
    createdAt: row.created_at,
  };
}

function mapRun(row: ExtractionRunRow, items: StoredExtractionItem[]): StoredRun {
  return {
    id: row.id,
    documentId: row.document_id,
    documentVersionId: row.document_version_id,
    projectId: row.project_id,
    organizationId: row.organization_id,
    status: row.status,
    checksum: row.checksum,
    error: row.error,
    blueprint: blueprintFromJson(row.blueprint),
    duplicate: row.status === "skipped_duplicate",
    createdAt: row.created_at,
    approvedAt: row.approved_at,
    items,
  };
}

export function supabasePrdEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.DEVINTEL_LOCAL_ACCESS?.trim().toLowerCase() === "1" || env.DEVINTEL_LOCAL_ACCESS?.trim().toLowerCase() === "true") {
    return false;
  }
  return readServiceSupabaseEnv(env).configured;
}

async function serviceClient(env: NodeJS.ProcessEnv = process.env): Promise<DevIntelServiceClient> {
  return createServiceClient(env);
}

export async function listSupabaseDocuments(projectId: string): Promise<StoredDocument[]> {
  const client = await serviceClient();
  const result = await client
    .from("project_documents")
    .select("*")
    .eq("project_id", projectId)
    .eq("kind", "prd")
    .order("created_at", { ascending: false });
  if (result.error) {
    throw new Error(result.error.message);
  }
  return (result.data ?? []).map(mapDocument);
}

export async function listSupabaseRuns(projectId: string): Promise<StoredRun[]> {
  const client = await serviceClient();
  const runs = await client
    .from("extraction_runs")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });
  if (runs.error) {
    throw new Error(runs.error.message);
  }
  const items = await client.from("extraction_items").select("*").eq("project_id", projectId);
  if (items.error) {
    throw new Error(items.error.message);
  }
  const grouped = new Map<string, StoredExtractionItem[]>();
  for (const item of items.data ?? []) {
    const current = grouped.get(item.extraction_run_id) ?? [];
    current.push(mapItem(item));
    grouped.set(item.extraction_run_id, current);
  }
  return (runs.data ?? []).map((run) => mapRun(run, grouped.get(run.id) ?? []));
}

export async function getSupabaseRun(runId: string): Promise<StoredRun | null> {
  const client = await serviceClient();
  const run = await client.from("extraction_runs").select("*").eq("id", runId).maybeSingle();
  if (run.error) {
    throw new Error(run.error.message);
  }
  if (!run.data) {
    return null;
  }
  const items = await client.from("extraction_items").select("*").eq("extraction_run_id", runId);
  if (items.error) {
    throw new Error(items.error.message);
  }
  return mapRun(run.data, (items.data ?? []).map(mapItem));
}

export async function listSupabaseApprovedRequirements(
  projectId: string,
): Promise<PromotedRequirement[]> {
  const client = await serviceClient();
  const requirements = await client
    .from("requirements")
    .select("*")
    .eq("project_id", projectId)
    .eq("status", "active")
    .order("created_at", { ascending: false });
  if (requirements.error) {
    throw new Error(requirements.error.message);
  }
  const criteria = await client.from("acceptance_criteria").select("*").eq("project_id", projectId);
  if (criteria.error) {
    throw new Error(criteria.error.message);
  }
  const items = await client
    .from("extraction_items")
    .select("promoted_requirement_id, provenance, source_ref")
    .eq("project_id", projectId)
    .eq("kind", "requirement")
    .eq("status", "approved");
  if (items.error) {
    throw new Error(items.error.message);
  }

  return (requirements.data ?? []).map((row) => {
    const item = (items.data ?? []).find((entry) => entry.promoted_requirement_id === row.id);
    return {
      id: row.id,
      projectId: row.project_id,
      documentId: row.document_id ?? "",
      title: row.title,
      statement: row.statement,
      provenance: item?.provenance === "inferred" ? "inferred" : "explicit",
      sourceRef: item?.source_ref ?? "Approved requirement",
      status: "active" as const,
      acceptanceCriteria: (criteria.data ?? [])
        .filter((criterion) => criterion.requirement_id === row.id)
        .sort((left, right) => left.sort_order - right.sort_order)
        .map((criterion) => criterion.statement),
      createdAt: row.created_at,
    };
  });
}

export async function ingestSupabaseDocument(input: {
  projectId: string;
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
  title?: string;
}): Promise<{ ok: true; runId: string; duplicate: boolean } | { ok: false; message: string }> {
  const workspace = getWorkspace();
  const project = workspace.projects.find((item) => item.id === input.projectId);
  if (!project) {
    return { ok: false, message: "Unknown project." };
  }

  const validated = validateUpload({
    filename: input.filename,
    mimeType: input.mimeType,
    byteSize: input.bytes.byteLength,
  });
  if (!validated.ok) {
    return validated;
  }

  const checksum = hashFileBytes(input.bytes);
  const client = await serviceClient();

  const existingVersion = await client
    .from("document_versions")
    .select("id, document_id")
    .eq("project_id", input.projectId)
    .eq("checksum", checksum)
    .limit(1)
    .maybeSingle();
  if (existingVersion.error) {
    return { ok: false, message: existingVersion.error.message };
  }
  if (existingVersion.data) {
    const existingRun = await client
      .from("extraction_runs")
      .select("id")
      .eq("document_version_id", existingVersion.data.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existingRun.error) {
      return { ok: false, message: existingRun.error.message };
    }
    if (existingRun.data) {
      return { ok: true, runId: existingRun.data.id, duplicate: true };
    }
  }

  const extracted = await extractText(input.bytes, validated.format);
  if (!extracted.ok) {
    return extracted;
  }

  const title = input.title ?? input.filename.replace(/\.[^.]+$/, "");
  const storagePath = projectDocumentStoragePath({
    organizationId: project.organizationId,
    projectId: project.id,
    checksum,
    filename: input.filename,
  });

  const uploaded = await client.storage.from(PRD_STORAGE_BUCKET).upload(storagePath, Buffer.from(input.bytes), {
    contentType: validated.mimeType,
    upsert: false,
  });
  if (uploaded.error && !uploaded.error.message.toLowerCase().includes("exists")) {
    return { ok: false, message: uploaded.error.message };
  }

  let documentId: string;
  const existingDocument = await client
    .from("project_documents")
    .select("id")
    .eq("project_id", input.projectId)
    .eq("title", title)
    .maybeSingle();
  if (existingDocument.error) {
    return { ok: false, message: existingDocument.error.message };
  }
  if (existingDocument.data) {
    documentId = existingDocument.data.id;
  } else {
    const created = await client
      .from("project_documents")
      .insert({
        organization_id: project.organizationId,
        project_id: project.id,
        title,
        kind: "prd",
      })
      .select("id")
      .single();
    if (created.error || !created.data) {
      return { ok: false, message: created.error?.message ?? "Could not create the document." };
    }
    documentId = created.data.id;
  }

  const latest = await client
    .from("document_versions")
    .select("version_number")
    .eq("document_id", documentId)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest.error) {
    return { ok: false, message: latest.error.message };
  }
  const versionNumber = (latest.data?.version_number ?? 0) + 1;

  const version = await client
    .from("document_versions")
    .insert({
      organization_id: project.organizationId,
      project_id: project.id,
      document_id: documentId,
      version_number: versionNumber,
      content: extracted.text,
      checksum,
      original_filename: input.filename,
      mime_type: validated.mimeType,
      byte_size: input.bytes.byteLength,
      storage_path: storagePath,
      source_format: validated.format,
    })
    .select("id")
    .single();
  if (version.error || !version.data) {
    return { ok: false, message: version.error?.message ?? "Could not store the document version." };
  }

  await client
    .from("project_documents")
    .update({ current_version_id: version.data.id })
    .eq("id", documentId);

  const run = await client
    .from("extraction_runs")
    .insert({
      organization_id: project.organizationId,
      project_id: project.id,
      document_id: documentId,
      document_version_id: version.data.id,
      status: "queued",
      checksum,
      blueprint: asJson({}),
      stats: asJson({}),
    })
    .select("id")
    .single();
  if (run.error || !run.data) {
    return { ok: false, message: run.error?.message ?? "Could not create the extraction run." };
  }

  const jobPayload: PrdProcessPayload = {
    organizationId: asOrganizationId(project.organizationId),
    projectId: asProjectId(project.id),
    documentId,
    documentVersionId: version.data.id,
    extractionRunId: run.data.id,
  };

  const job = await client
    .from("jobs")
    .insert({
      organization_id: project.organizationId,
      project_id: project.id,
      kind: "prd.process",
      status: "queued",
      payload: asJson(jobPayload),
    })
    .select("id")
    .single();
  if (job.error || !job.data) {
    return { ok: false, message: job.error?.message ?? "Could not enqueue processing." };
  }

  await client.from("extraction_runs").update({ job_id: job.data.id }).eq("id", run.data.id);

  const redisUrl = process.env.REDIS_URL?.trim();
  if (!redisUrl) {
    const processed = await processExtractedText({
      title,
      text: extracted.text,
      checksum,
      format: validated.format,
      byteSize: input.bytes.byteLength,
    });
    const itemRows = processed.items.map((item, index) => ({
      organization_id: project.organizationId,
      project_id: project.id,
      extraction_run_id: run.data.id,
      document_version_id: version.data.id,
      kind: item.kind,
      provenance: item.provenance,
      status: "proposed" as const,
      stable_key: item.stableKey,
      title: item.title,
      statement: item.statement,
      source_ref: item.sourceRef,
      quote: item.quote,
      payload: asJson(item.payload),
      sort_order: item.sortOrder ?? index,
    }));
    if (itemRows.length > 0) {
      const inserted = await client.from("extraction_items").insert(itemRows);
      if (inserted.error) {
        return { ok: false, message: inserted.error.message };
      }
    }
    await client
      .from("extraction_runs")
      .update({
        status: "awaiting_review",
        blueprint: asJson(processed.blueprint),
        stats: asJson(processed.stats),
        error: processed.aiError,
      })
      .eq("id", run.data.id);
    await client
      .from("jobs")
      .update({
        status: "succeeded",
        result: asJson({
          extractionRunId: run.data.id,
          status: "awaiting_review",
          itemCount: processed.items.length,
          duplicate: false,
        }),
        completed_at: new Date().toISOString(),
      })
      .eq("id", job.data.id);
  }

  return { ok: true, runId: run.data.id, duplicate: false };
}

export async function approveSupabaseRun(
  runId: string,
  itemKeys: string[],
): Promise<{ ok: true } | { ok: false; message: string }> {
  const run = await getSupabaseRun(runId);
  if (!run) {
    return { ok: false, message: "Extraction run not found." };
  }
  if (run.status !== "awaiting_review") {
    return { ok: false, message: `Run cannot be approved from status ${run.status}.` };
  }
  if (itemKeys.length === 0) {
    return { ok: false, message: "Select at least one proposed item to promote." };
  }

  const promoted = promoteApprovedItems(run.items, itemKeys);
  const client = await serviceClient();
  const createdAt = new Date().toISOString();

  for (const requirement of promoted.requirements) {
    const inserted = await client
      .from("requirements")
      .insert({
        organization_id: run.organizationId,
        project_id: run.projectId,
        document_id: run.documentId,
        title: requirement.title,
        statement: requirement.statement,
        status: "active",
      })
      .select("id")
      .single();
    if (inserted.error || !inserted.data) {
      return { ok: false, message: inserted.error?.message ?? "Could not promote the requirement." };
    }
    if (requirement.acceptanceCriteria.length > 0) {
      const criteria = await client.from("acceptance_criteria").insert(
        requirement.acceptanceCriteria.map((statement, index) => ({
          organization_id: run.organizationId,
          project_id: run.projectId,
          requirement_id: inserted.data.id,
          statement,
          sort_order: index,
        })),
      );
      if (criteria.error) {
        return { ok: false, message: criteria.error.message };
      }
    }
    await client
      .from("extraction_items")
      .update({ status: "approved", promoted_requirement_id: inserted.data.id })
      .eq("extraction_run_id", runId)
      .eq("stable_key", requirement.key);
  }

  for (const rule of promoted.businessRules) {
    const inserted = await client.from("business_rules").insert({
      organization_id: run.organizationId,
      project_id: run.projectId,
      title: rule.title,
      statement: rule.statement,
      status: "active",
    });
    if (inserted.error) {
      return { ok: false, message: inserted.error.message };
    }
  }

  for (const workflow of promoted.workflows) {
    const inserted = await client.from("workflows").insert({
      organization_id: run.organizationId,
      project_id: run.projectId,
      name: workflow.title,
      description: workflow.statement,
      status: "active",
      definition: asJson({ sourceRef: workflow.sourceRef, quote: workflow.quote }),
    });
    if (inserted.error) {
      return { ok: false, message: inserted.error.message };
    }
  }

  await client
    .from("extraction_items")
    .update({ status: "approved" })
    .eq("extraction_run_id", runId)
    .in("stable_key", itemKeys);
  await client
    .from("extraction_items")
    .update({ status: "rejected" })
    .eq("extraction_run_id", runId)
    .eq("status", "proposed");
  await client
    .from("extraction_runs")
    .update({ status: "approved", approved_at: createdAt })
    .eq("id", runId);

  return { ok: true };
}

export async function rejectSupabaseRun(
  runId: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const run = await getSupabaseRun(runId);
  if (!run) {
    return { ok: false, message: "Extraction run not found." };
  }
  if (run.status !== "awaiting_review") {
    return { ok: false, message: `Run cannot be rejected from status ${run.status}.` };
  }
  const client = await serviceClient();
  await client.from("extraction_items").update({ status: "rejected" }).eq("extraction_run_id", runId);
  await client.from("extraction_runs").update({ status: "rejected" }).eq("id", runId);
  return { ok: true };
}

