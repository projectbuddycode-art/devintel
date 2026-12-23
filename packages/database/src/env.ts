import { z } from "zod";

const nonEmpty = z.string().trim().min(1);

export const publicSupabaseEnvSchema = z.object({
  url: z.string().url(),
  anonKey: nonEmpty,
});

export const serviceSupabaseEnvSchema = publicSupabaseEnvSchema.extend({
  serviceRoleKey: nonEmpty,
});

export type PublicSupabaseEnv = z.infer<typeof publicSupabaseEnvSchema>;
export type ServiceSupabaseEnv = z.infer<typeof serviceSupabaseEnvSchema>;

export type EnvReadResult<T> =
  | { configured: true; value: T }
  | { configured: false; reason: string };

function readProcessEnv(env: NodeJS.ProcessEnv): {
  url: string | undefined;
  anonKey: string | undefined;
  serviceRoleKey: string | undefined;
} {
  return {
    url: env.NEXT_PUBLIC_SUPABASE_URL ?? env.SUPABASE_URL,
    anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? env.SUPABASE_ANON_KEY,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

export function readPublicSupabaseEnv(
  env: NodeJS.ProcessEnv = process.env,
): EnvReadResult<PublicSupabaseEnv> {
  const values = readProcessEnv(env);
  if (!values.url && !values.anonKey) {
    return {
      configured: false,
      reason: "Supabase public environment variables are not set.",
    };
  }

  const parsed = publicSupabaseEnvSchema.safeParse({
    url: values.url,
    anonKey: values.anonKey,
  });

  if (!parsed.success) {
    return {
      configured: false,
      reason: "Supabase public environment variables are incomplete or invalid.",
    };
  }

  return { configured: true, value: parsed.data };
}

export function readServiceSupabaseEnv(
  env: NodeJS.ProcessEnv = process.env,
): EnvReadResult<ServiceSupabaseEnv> {
  const values = readProcessEnv(env);
  if (!values.url && !values.anonKey && !values.serviceRoleKey) {
    return {
      configured: false,
      reason: "Supabase service environment variables are not set.",
    };
  }

  const parsed = serviceSupabaseEnvSchema.safeParse({
    url: values.url,
    anonKey: values.anonKey,
    serviceRoleKey: values.serviceRoleKey,
  });

  if (!parsed.success) {
    return {
      configured: false,
      reason: "Supabase service environment variables are incomplete or invalid.",
    };
  }

  return { configured: true, value: parsed.data };
}

export function isGithubConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.GITHUB_CLIENT_ID?.trim() && env.GITHUB_CLIENT_SECRET?.trim());
}
