import {
  createGithubAppClient,
  parseInstallState,
  type GithubAppClient,
  type GithubAppEnv,
} from "@devintel/github";
import { persistGithubInstallation, supabaseGithubEnabled } from "@/lib/github-supabase";
import {
  assertProjectOrganizationAccess,
  persistLocalInstallation,
} from "@/lib/github-store";
import { logger } from "@/lib/logger";
import { projectPath } from "@/lib/routes";
import type { WorkspaceSnapshot } from "@/lib/workspace";

export type GithubSetupResult =
  | { kind: "redirect"; location: string }
  | { kind: "error"; location: string };

export function githubSetupRedirect(origin: string, path: string, code: string): string {
  const url = new URL(path, origin);
  url.searchParams.set("github", code);
  return url.toString();
}

function callbackForState(
  origin: string,
  stateValue: string | null,
  env: GithubAppEnv,
  code: string,
): string {
  if (stateValue) {
    const parsed = parseInstallState(stateValue, env.clientSecret);
    if (parsed.ok) {
      return githubSetupRedirect(
        origin,
        projectPath(parsed.state.projectId, "repository"),
        code,
      );
    }
  }
  return githubSetupRedirect(origin, "/settings", code);
}

export async function completeGithubAppSetup(input: {
  origin: string;
  stateValue: string | null;
  installationId: string | null;
  setupAction: string | null;
  env: GithubAppEnv;
  workspace: WorkspaceSnapshot;
  client?: GithubAppClient;
}): Promise<GithubSetupResult> {
  if (!input.installationId && input.setupAction) {
    return {
      kind: "redirect",
      location: callbackForState(input.origin, input.stateValue, input.env, "cancelled"),
    };
  }
  if (!input.stateValue && !input.installationId) {
    return {
      kind: "redirect",
      location: callbackForState(input.origin, input.stateValue, input.env, "invalid-callback"),
    };
  }

  if (!input.stateValue) {
    const installationId = input.installationId;
    if (!installationId) {
      return {
        kind: "redirect",
        location: callbackForState(input.origin, input.stateValue, input.env, "invalid-callback"),
      };
    }
    const workspaceOrgId = input.workspace.organization.id;
    const client = input.client ?? createGithubAppClient(input.env);
    try {
      const installation = await client.getInstallation(installationId);
      if (String(installation.id) !== installationId) {
        return {
          kind: "redirect",
          location: githubSetupRedirect(input.origin, "/settings", "invalid-installation"),
        };
      }
      const persisted = persistLocalInstallation({
        organizationId: workspaceOrgId,
        installationId,
        accountLogin: installation.accountLogin,
        accountType: installation.accountType,
        repositorySelection: installation.repositorySelection,
        githubCreatedAt: installation.createdAt,
      });
      if (!persisted.ok) {
        return {
          kind: "redirect",
          location: githubSetupRedirect(input.origin, "/settings", "conflict"),
        };
      }
      if (supabaseGithubEnabled()) {
        await persistGithubInstallation({
          organizationId: workspaceOrgId,
          installationId,
          accountLogin: installation.accountLogin,
          accountType: installation.accountType,
          repositorySelection: installation.repositorySelection,
          githubCreatedAt: installation.createdAt,
        });
      }
      return {
        kind: "redirect",
        location: githubSetupRedirect(input.origin, "/settings", "installed"),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "GitHub installation lookup failed.";
      logger.error("github.install_lookup_failed", { error: message });
      return {
        kind: "redirect",
        location: githubSetupRedirect(input.origin, "/settings", "install-error"),
      };
    }
  }

  if (!input.installationId) {
    return {
      kind: "redirect",
      location: callbackForState(input.origin, input.stateValue, input.env, "invalid-callback"),
    };
  }

  const parsed = parseInstallState(input.stateValue, input.env.clientSecret);
  if (!parsed.ok) {
    return {
      kind: "redirect",
      location: githubSetupRedirect(input.origin, "/settings", "invalid-state"),
    };
  }

  const project = input.workspace.projects.find((item) => item.id === parsed.state.projectId);
  const access = project
    ? assertProjectOrganizationAccess(parsed.state.projectId, parsed.state.organizationId)
    : { ok: true as const };
  if (!access.ok) {
    logger.warn("github.install_membership_denied", {
      organizationId: parsed.state.organizationId,
      projectId: parsed.state.projectId,
    });
    return {
      kind: "redirect",
      location: githubSetupRedirect(
        input.origin,
        projectPath(parsed.state.projectId, "repository"),
        "unauthorized",
      ),
    };
  }
  if (input.workspace.organization.id !== parsed.state.organizationId) {
    return {
      kind: "redirect",
      location: githubSetupRedirect(
        input.origin,
        projectPath(parsed.state.projectId, "repository"),
        "unauthorized",
      ),
    };
  }

  const client = input.client ?? createGithubAppClient(input.env);
  try {
    const installation = await client.getInstallation(input.installationId);
    if (String(installation.id) !== input.installationId) {
      return {
        kind: "redirect",
        location: githubSetupRedirect(
          input.origin,
          projectPath(parsed.state.projectId, "repository"),
          "invalid-installation",
        ),
      };
    }

    const persisted = persistLocalInstallation({
      organizationId: parsed.state.organizationId,
      installationId: input.installationId,
      accountLogin: installation.accountLogin,
      accountType: installation.accountType,
      repositorySelection: installation.repositorySelection,
      githubCreatedAt: installation.createdAt,
    });
    if (!persisted.ok) {
      return {
        kind: "redirect",
        location: githubSetupRedirect(input.origin, projectPath(parsed.state.projectId, "repository"), "conflict"),
      };
    }

    if (supabaseGithubEnabled()) {
      await persistGithubInstallation({
        organizationId: parsed.state.organizationId,
        installationId: input.installationId,
        accountLogin: installation.accountLogin,
        accountType: installation.accountType,
        repositorySelection: installation.repositorySelection,
        githubCreatedAt: installation.createdAt,
      });
    }

    logger.info("github.install_completed", {
      organizationId: parsed.state.organizationId,
      projectId: parsed.state.projectId,
      installationId: input.installationId,
    });
    return {
      kind: "redirect",
      location: githubSetupRedirect(
        input.origin,
        projectPath(parsed.state.projectId, "repository"),
        "installed",
      ),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "GitHub installation lookup failed.";
    logger.error("github.install_lookup_failed", { error: message });
    return {
      kind: "error",
      location: callbackForState(input.origin, input.stateValue, input.env, "install-error"),
    };
  }
}
