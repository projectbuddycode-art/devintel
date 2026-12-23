import { z } from "zod";

const githubAppEnvSchema = z.object({
  appId: z.string().trim().min(1),
  appSlug: z.string().trim().min(1),
  clientId: z.string().trim().min(1),
  clientSecret: z.string().trim().min(1),
  privateKey: z.string().trim().min(1),
  webhookSecret: z.string().trim().min(1),
});

export type GithubAppEnv = z.infer<typeof githubAppEnvSchema>;

export type GithubAppEnvRead =
  | { configured: true; value: GithubAppEnv }
  | { configured: false; reason: string };

function normalizePrivateKey(value: string): string {
  return value.replace(/\\n/g, "\n");
}

export function readGithubAppEnv(
  env: NodeJS.ProcessEnv = process.env,
): GithubAppEnvRead {
  const appId = env.GITHUB_APP_ID?.trim();
  const appSlug = env.GITHUB_APP_SLUG?.trim();
  const clientId = env.GITHUB_CLIENT_ID?.trim();
  const clientSecret = env.GITHUB_CLIENT_SECRET?.trim();
  const privateKey = env.GITHUB_APP_PRIVATE_KEY?.trim();
  const webhookSecret = env.GITHUB_WEBHOOK_SECRET?.trim();

  if (!appId && !privateKey && !webhookSecret && !appSlug) {
    return {
      configured: false,
      reason: "GitHub App environment variables are not set.",
    };
  }

  const parsed = githubAppEnvSchema.safeParse({
    appId,
    appSlug,
    clientId,
    clientSecret,
    privateKey: privateKey ? normalizePrivateKey(privateKey) : privateKey,
    webhookSecret,
  });

  if (!parsed.success) {
    return {
      configured: false,
      reason: "GitHub App environment variables are incomplete or invalid.",
    };
  }

  return { configured: true, value: parsed.data };
}

export const GITHUB_APP_PERMISSIONS = {
  contents: "read",
  metadata: "read",
} as const;

export const GITHUB_APP_REMEDIATION_PERMISSIONS = {
  contents: "write",
  pull_requests: "write",
  metadata: "read",
} as const;

export const GITHUB_APP_EVENTS = ["installation", "installation_repositories", "push"] as const;
