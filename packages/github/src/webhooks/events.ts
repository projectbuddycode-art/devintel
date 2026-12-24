import { z } from "zod";

const repositoryRefSchema = z.object({
  id: z.number().int(),
  full_name: z.string().min(1),
  default_branch: z.string().optional(),
  html_url: z.string().optional(),
  private: z.boolean().optional(),
});

const installationSchema = z.object({
  id: z.number().int(),
  account: z
    .object({
      login: z.string(),
      type: z.string().optional(),
    })
    .optional(),
  repository_selection: z.enum(["all", "selected"]).optional(),
});

const pushSchema = z.object({
  after: z.string().min(1),
  ref: z.string().optional(),
  repository: repositoryRefSchema,
  installation: z.object({ id: z.number().int() }).optional(),
});

const installationEventSchema = z.object({
  action: z.string(),
  installation: installationSchema,
  repositories: z.array(repositoryRefSchema).optional(),
});

const pullRequestSchema = z.object({
  action: z.string(),
  installation: z.object({ id: z.number().int() }).optional(),
  repository: repositoryRefSchema,
  pull_request: z.object({
    head: z.object({ sha: z.string().min(1) }),
  }),
});

const installationRepositoriesSchema = z.object({
  action: z.string(),
  installation: installationSchema,
  repositories_added: z.array(repositoryRefSchema).optional(),
  repositories_removed: z.array(repositoryRefSchema).optional(),
});

export type WebhookPlan =
  | {
      kind: "sync";
      installationId: string;
      repositories: { externalId: string; fullName: string }[];
      removedRepositories: { externalId: string; fullName: string }[];
      commitSha?: string;
    }
  | {
      kind: "installation";
      action: string;
      installationId: string;
      accountLogin: string;
      accountType: "User" | "Organization";
      repositorySelection: "all" | "selected";
      repositories: { externalId: string; fullName: string }[];
    }
  | { kind: "ignore"; reason: string };

export function planWebhookEvent(event: string, payload: unknown): WebhookPlan {
  if (event === "ping") {
    return { kind: "ignore", reason: "ping" };
  }

  if (event === "installation") {
    const parsed = installationEventSchema.safeParse(payload);
    if (!parsed.success) {
      return { kind: "ignore", reason: "installation payload did not match schema." };
    }
    const accountType =
      parsed.data.installation.account?.type === "Organization" ? "Organization" : "User";
    return {
      kind: "installation",
      action: parsed.data.action,
      installationId: String(parsed.data.installation.id),
      accountLogin: parsed.data.installation.account?.login ?? "unknown",
      accountType,
      repositorySelection: parsed.data.installation.repository_selection ?? "selected",
      repositories: (parsed.data.repositories ?? []).map((repo) => ({
        externalId: String(repo.id),
        fullName: repo.full_name,
      })),
    };
  }

  if (event === "installation_repositories") {
    const parsed = installationRepositoriesSchema.safeParse(payload);
    if (!parsed.success) {
      return { kind: "ignore", reason: "installation_repositories payload did not match schema." };
    }
    const added = parsed.data.repositories_added ?? [];
    const removed = parsed.data.repositories_removed ?? [];
    return {
      kind: "sync",
      installationId: String(parsed.data.installation.id),
      repositories: added.map((repo) => ({
        externalId: String(repo.id),
        fullName: repo.full_name,
      })),
      removedRepositories: removed.map((repo) => ({
        externalId: String(repo.id),
        fullName: repo.full_name,
      })),
    };
  }

  if (event === "pull_request") {
    const parsed = pullRequestSchema.safeParse(payload);
    if (!parsed.success) {
      return { kind: "ignore", reason: "pull_request payload did not match schema." };
    }
    if (!parsed.data.installation) {
      return { kind: "ignore", reason: "pull_request event has no installation." };
    }
    return {
      kind: "sync",
      installationId: String(parsed.data.installation.id),
      repositories: [
        {
          externalId: String(parsed.data.repository.id),
          fullName: parsed.data.repository.full_name,
        },
      ],
      removedRepositories: [],
      commitSha: parsed.data.pull_request.head.sha,
    };
  }

  if (event === "push") {
    const parsed = pushSchema.safeParse(payload);
    if (!parsed.success) {
      return { kind: "ignore", reason: "push payload did not match schema." };
    }
    return {
      kind: "sync",
      installationId: parsed.data.installation ? String(parsed.data.installation.id) : "",
      repositories: [
        {
          externalId: String(parsed.data.repository.id),
          fullName: parsed.data.repository.full_name,
        },
      ],
      removedRepositories: [],
      commitSha: parsed.data.after,
    };
  }

  return { kind: "ignore", reason: `Unhandled event ${event}.` };
}
