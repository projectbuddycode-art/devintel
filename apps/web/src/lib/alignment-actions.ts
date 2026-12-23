"use server";

import {
  getLatestAlignmentRun,
  listAlignmentRuns,
  runFixtureAlignment,
  runProjectAlignment,
  type StoredAlignmentRun,
} from "@/lib/alignment-store";
import { persistAlignmentRun, supabaseAlignmentEnabled } from "@/lib/alignment-supabase";

export async function loadAlignmentWorkspaceAction(projectId: string): Promise<{
  latest: StoredAlignmentRun | null;
  runs: StoredAlignmentRun[];
}> {
  if (supabaseAlignmentEnabled()) {
    const latest = await persistAlignmentRun.loadLatest(projectId);
    return { latest, runs: latest ? [latest] : [] };
  }
  return {
    latest: getLatestAlignmentRun(projectId),
    runs: listAlignmentRuns(projectId),
  };
}

export async function runAlignmentAction(
  projectId: string,
  mode: "project" | "fixture",
): Promise<{ ok: true; runId: string } | { ok: false; message: string }> {
  const result = mode === "fixture" ? runFixtureAlignment(projectId) : runProjectAlignment(projectId);
  if (!result.ok) {
    return result;
  }
  if (supabaseAlignmentEnabled() && mode === "project") {
    const persisted = await persistAlignmentRun.save(projectId, result.run);
    if (!persisted.ok) {
      return persisted;
    }
  }
  return { ok: true, runId: result.run.id };
}
