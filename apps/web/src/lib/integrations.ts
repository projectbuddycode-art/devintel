import { isGithubConfigured, readPublicSupabaseEnv } from "@devintel/database";
import { readGithubAppEnv } from "@devintel/github";
import { readAiGatewayEnv } from "@devintel/prd";
import { integrationStatus, type IntegrationState } from "@devintel/types";

export function isRedisConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.REDIS_URL?.trim());
}

export function getIntegrationState(
  env: NodeJS.ProcessEnv = process.env,
): IntegrationState {
  return {
    supabase: integrationStatus(readPublicSupabaseEnv(env).configured),
    github: integrationStatus(readGithubAppEnv(env).configured || isGithubConfigured(env)),
    redis: integrationStatus(isRedisConfigured(env)),
    aiGateway: integrationStatus(readAiGatewayEnv(env).configured),
  };
}
