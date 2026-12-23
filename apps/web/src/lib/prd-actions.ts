"use server";

import {
  approveRunItems,
  ingestProjectDocument,
  listApprovedRequirements,
  listProjectDocuments,
  listProjectRuns,
  rejectRun,
  getRun,
  getVersion,
  type PromotedRequirement,
  type StoredDocument,
  type StoredRun,
} from "@/lib/prd-store";
import {
  approveSupabaseRun,
  getSupabaseRun,
  ingestSupabaseDocument,
  listSupabaseApprovedRequirements,
  listSupabaseDocuments,
  listSupabaseRuns,
  rejectSupabaseRun,
  supabasePrdEnabled,
} from "@/lib/prd-supabase";

export async function uploadPrdAction(input: {
  projectId: string;
  filename: string;
  mimeType: string;
  base64: string;
  title?: string;
}): Promise<{ ok: true; runId: string; duplicate: boolean } | { ok: false; message: string }> {
  const bytes = Uint8Array.from(Buffer.from(input.base64, "base64"));
  if (supabasePrdEnabled()) {
    return ingestSupabaseDocument({
      projectId: input.projectId,
      filename: input.filename,
      mimeType: input.mimeType,
      bytes,
      ...(input.title ? { title: input.title } : {}),
    });
  }
  const result = await ingestProjectDocument({
    projectId: input.projectId,
    filename: input.filename,
    mimeType: input.mimeType,
    bytes,
    ...(input.title ? { title: input.title } : {}),
  });
  if (!result.ok) {
    return result;
  }
  return { ok: true, runId: result.run.id, duplicate: result.duplicate };
}

export async function loadPrdWorkspaceAction(projectId: string): Promise<{
  documents: StoredDocument[];
  runs: StoredRun[];
  requirements: PromotedRequirement[];
}> {
  if (supabasePrdEnabled()) {
    return {
      documents: await listSupabaseDocuments(projectId),
      runs: await listSupabaseRuns(projectId),
      requirements: await listSupabaseApprovedRequirements(projectId),
    };
  }
  return {
    documents: listProjectDocuments(projectId),
    runs: listProjectRuns(projectId),
    requirements: listApprovedRequirements(projectId),
  };
}

export async function loadRunAction(runId: string): Promise<StoredRun | null> {
  if (supabasePrdEnabled()) {
    return getSupabaseRun(runId);
  }
  return getRun(runId);
}

export async function loadVersionAction(versionId: string) {
  return getVersion(versionId);
}

export async function approvePrdAction(input: {
  runId: string;
  itemKeys: string[];
}): Promise<{ ok: true } | { ok: false; message: string }> {
  if (supabasePrdEnabled()) {
    return approveSupabaseRun(input.runId, input.itemKeys);
  }
  const result = approveRunItems(input.runId, input.itemKeys);
  if (!result.ok) {
    return result;
  }
  return { ok: true };
}

export async function rejectPrdAction(
  runId: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (supabasePrdEnabled()) {
    return rejectSupabaseRun(runId);
  }
  const result = rejectRun(runId);
  if (!result.ok) {
    return result;
  }
  return { ok: true };
}
