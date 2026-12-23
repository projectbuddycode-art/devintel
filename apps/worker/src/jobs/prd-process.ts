import {
  processExtractedText,
  type ProcessDocumentSuccess,
  type SourceFormat,
} from "@devintel/prd";
import type { PrdProcessPayload, PrdProcessResult } from "@devintel/types";
import { createServiceClient, readServiceSupabaseEnv, type Json } from "@devintel/database";
import { asJson } from "./json";

const SOURCE_FORMATS: readonly SourceFormat[] = ["pdf", "docx", "txt", "md", "csv"];

export async function runPrdProcess(
  payload: PrdProcessPayload,
  env: NodeJS.ProcessEnv = process.env,
): Promise<PrdProcessResult> {
  const supabase = readServiceSupabaseEnv(env);
  if (!supabase.configured) {
    return {
      extractionRunId: payload.extractionRunId,
      status: "failed",
      itemCount: 0,
      duplicate: false,
    };
  }

  const client = createServiceClient(env);
  const version = await client
    .from("document_versions")
    .select("id, content, checksum, original_filename, mime_type, byte_size, source_format")
    .eq("id", payload.documentVersionId)
    .maybeSingle();

  if (version.error || !version.data) {
    throw new Error(version.error?.message ?? "Document version not found.");
  }

  const run = await client
    .from("extraction_runs")
    .select("id, checksum, status")
    .eq("id", payload.extractionRunId)
    .maybeSingle();

  if (run.error || !run.data) {
    throw new Error(run.error?.message ?? "Extraction run not found.");
  }

  if (run.data.status === "awaiting_review" || run.data.status === "approved") {
    return {
      extractionRunId: payload.extractionRunId,
      status: "awaiting_review",
      itemCount: 0,
      duplicate: false,
    };
  }

  if (run.data.status === "skipped_duplicate") {
    return {
      extractionRunId: payload.extractionRunId,
      status: "skipped_duplicate",
      itemCount: 0,
      duplicate: true,
    };
  }

  const duplicate = await client
    .from("extraction_runs")
    .select("id")
    .eq("project_id", payload.projectId)
    .eq("checksum", version.data.checksum)
    .neq("id", payload.extractionRunId)
    .in("status", ["awaiting_review", "approved", "skipped_duplicate"])
    .limit(1)
    .maybeSingle();

  if (duplicate.error) {
    throw new Error(duplicate.error.message);
  }

  if (duplicate.data) {
    await client
      .from("extraction_runs")
      .update({ status: "skipped_duplicate", error: "Identical content was already processed." })
      .eq("id", payload.extractionRunId);
    return {
      extractionRunId: payload.extractionRunId,
      status: "skipped_duplicate",
      itemCount: 0,
      duplicate: true,
    };
  }

  await client
    .from("extraction_runs")
    .update({ status: "running", error: null })
    .eq("id", payload.extractionRunId);

  const processed: ProcessDocumentSuccess = await processExtractedText({
    title: version.data.original_filename ?? "document",
    text: version.data.content,
    checksum: version.data.checksum,
    format: asSourceFormat(version.data.source_format),
    byteSize: version.data.byte_size ?? new TextEncoder().encode(version.data.content).byteLength,
  });

  const itemRows = processed.items.map((item, index) => ({
    organization_id: payload.organizationId,
    project_id: payload.projectId,
    extraction_run_id: payload.extractionRunId,
    document_version_id: payload.documentVersionId,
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
      throw new Error(inserted.error.message);
    }
  }

  const updated = await client
    .from("extraction_runs")
    .update({
      status: "awaiting_review",
      blueprint: asJson(processed.blueprint),
      stats: asJson(processed.stats),
      error: processed.aiError,
    })
    .eq("id", payload.extractionRunId);

  if (updated.error) {
    throw new Error(updated.error.message);
  }

  return {
    extractionRunId: payload.extractionRunId,
    status: "awaiting_review",
    itemCount: processed.items.length,
    duplicate: false,
  };
}

function asSourceFormat(value: string | null): SourceFormat {
  if (value && (SOURCE_FORMATS as readonly string[]).includes(value)) {
    return value as SourceFormat;
  }
  return "md";
}

export function toPrdProcessJson(result: PrdProcessResult): Json {
  return asJson(result);
}
