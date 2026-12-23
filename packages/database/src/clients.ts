import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readPublicSupabaseEnv, readServiceSupabaseEnv } from "./env";
import type { Database } from "./schema";

export type DevIntelBrowserClient = SupabaseClient<Database>;
export type DevIntelServiceClient = SupabaseClient<Database>;

export function createBrowserClient(
  env: NodeJS.ProcessEnv = process.env,
): DevIntelBrowserClient {
  const result = readPublicSupabaseEnv(env);
  if (!result.configured) {
    throw new Error(result.reason);
  }

  return createClient<Database>(result.value.url, result.value.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}

export function createServiceClient(
  env: NodeJS.ProcessEnv = process.env,
): DevIntelServiceClient {
  const result = readServiceSupabaseEnv(env);
  if (!result.configured) {
    throw new Error(result.reason);
  }

  return createClient<Database>(result.value.url, result.value.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
