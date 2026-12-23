import { createServiceClient, readServiceSupabaseEnv, type Json } from "@devintel/database";

export async function markJobSucceeded(
  jobId: string,
  result: Json,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  const supabase = readServiceSupabaseEnv(env);
  if (!supabase.configured) {
    return;
  }
  const client = createServiceClient(env);
  const complete = await client
    .from("jobs")
    .update({
      status: "succeeded",
      result,
      completed_at: new Date().toISOString(),
      error: null,
    })
    .eq("id", jobId);
  if (complete.error) {
    throw new Error(complete.error.message);
  }
}

export async function markJobFailed(
  jobId: string,
  error: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  const supabase = readServiceSupabaseEnv(env);
  if (!supabase.configured) {
    return;
  }
  const client = createServiceClient(env);
  const failed = await client
    .from("jobs")
    .update({
      status: "failed",
      error,
      completed_at: new Date().toISOString(),
    })
    .eq("id", jobId);
  if (failed.error) {
    throw new Error(failed.error.message);
  }
}
