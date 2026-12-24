import { readPublicSupabaseEnv } from "@devintel/database";

export const LOCAL_TEST_EMAIL = "dev@devintel.local";
export const LOCAL_TEST_PASSWORD = "devintel-local";
export const LOCAL_AUTH_COOKIE = "devintel_local_auth";
export const LOCAL_AUTH_VALUE = "local-shell";

export function isLocalDevelopmentAccessEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const flag = env.DEVINTEL_LOCAL_ACCESS?.trim().toLowerCase();
  return flag === "1" || flag === "true";
}

export function isLocalTestAuthEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV === "production") {
    return false;
  }
  return !readPublicSupabaseEnv(env).configured;
}

export function matchesLocalTestLogin(
  email: string,
  password: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (!isLocalTestAuthEnabled(env)) {
    return false;
  }
  return email.trim().toLowerCase() === LOCAL_TEST_EMAIL && password === LOCAL_TEST_PASSWORD;
}

export function isLocalAuthCookie(value: string | undefined): boolean {
  return value === LOCAL_AUTH_VALUE;
}
