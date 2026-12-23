"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { startGithubInstallForWorkspaceAction } from "@/lib/github-actions";
import { analyzeSampleAndScanAction } from "@/lib/health-actions";
import { formatDate } from "@/lib/format";
import { projectPath } from "@/lib/routes";
import type { StoredInstallation } from "@/lib/github-store";
import { useRouter } from "next/navigation";
import { useState } from "react";

const CALLBACK_MESSAGES: Record<string, string> = {
  installed: "GitHub App installation linked. Open a project repository page to select repositories.",
  cancelled: "GitHub App installation was cancelled.",
  "invalid-callback": "GitHub did not return a valid installation callback.",
  "invalid-state": "Install state was missing, expired, or tampered with.",
  unauthorized: "You cannot associate that installation with this organization.",
  conflict: "That GitHub installation is already linked to another organization.",
  "install-error": "GitHub could not validate the installation.",
  unconfigured: "GitHub App environment variables are not set.",
};

export type GithubConnectProject = {
  id: string;
  name: string;
};

type GithubConnectPanelProps = {
  githubConfigured: boolean;
  githubReason: string | null;
  projects: GithubConnectProject[];
  installations: StoredInstallation[];
  callbackStatus: string | null;
  compact?: boolean;
};

const REQUIRED_ENV = [
  "GITHUB_APP_ID",
  "GITHUB_APP_SLUG",
  "GITHUB_CLIENT_ID",
  "GITHUB_CLIENT_SECRET",
  "GITHUB_APP_PRIVATE_KEY",
  "GITHUB_WEBHOOK_SECRET",
] as const;

export function GithubConnectPanel({
  githubConfigured,
  githubReason,
  projects,
  installations,
  callbackStatus,
  compact = false,
}: GithubConnectPanelProps) {
  const router = useRouter();
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(
    callbackStatus ? (CALLBACK_MESSAGES[callbackStatus] ?? callbackStatus) : null,
  );
  const connected = installations.filter((row) => row.disconnectedAt === null);
  const selectedProject = projects.find((item) => item.id === projectId) ?? projects[0] ?? null;

  async function connect(): Promise<void> {
    setPending(true);
    setMessage(null);
    const result = selectedProject
      ? await startGithubInstallForWorkspaceAction(selectedProject.id)
      : await startGithubInstallForWorkspaceAction();
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    window.location.assign(result.url);
  }

  async function analyzeSample(): Promise<void> {
    setPending(true);
    setMessage(null);
    const result = selectedProject
      ? await analyzeSampleAndScanAction(selectedProject.id)
      : await analyzeSampleAndScanAction();
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setMessage("Sample repository indexed and scanned. Findings are from stored static analysis.");
    router.refresh();
    router.push(projectPath(result.projectId, "health"));
  }

  return (
    <Card data-testid="github-connect-panel">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>GitHub</CardTitle>
            <CardDescription>
              Install the GitHub App for this workspace. Tokens stay on the server. Listing is
              read-only until a remediation is approved.
            </CardDescription>
          </div>
          <Badge variant={githubConfigured ? "secondary" : "outline"}>
            {githubConfigured ? "configured" : "unconfigured"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {projects.length > 1 ? (
          <label className="grid gap-1.5 text-sm">
            <span className="text-xs tracking-wide text-muted-foreground uppercase">Project</span>
            <select
              className="h-8 rounded-lg border border-border bg-background px-2.5 text-sm"
              value={selectedProject?.id ?? ""}
              onChange={(event) => setProjectId(event.target.value)}
              data-testid="github-connect-project"
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={() => void connect()}
            disabled={pending || !githubConfigured || projects.length === 0}
            data-testid="github-connect"
          >
            {githubConfigured ? "Connect GitHub" : "GitHub App unconfigured"}
          </Button>
          <Button
            variant="outline"
            onClick={() => void analyzeSample()}
            disabled={pending}
            data-testid="repo-ingest-fixture"
          >
            Analyze sample repository
          </Button>
          {selectedProject ? (
            <Button
              variant="ghost"
              onClick={() => router.push(projectPath(selectedProject.id, "repository"))}
            >
              Open repository
            </Button>
          ) : null}
        </div>

        <p className="text-sm" data-testid="github-connection-status">
          {githubConfigured
            ? connected.length > 0
              ? `Connected · ${connected.length} installation${connected.length === 1 ? "" : "s"}`
              : "Configured · no installation linked yet"
            : githubReason ?? "Unconfigured"}
        </p>

        {githubConfigured ? null : (
          <p className="text-xs text-muted-foreground">
            Copy{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono">.env.example</code> to{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono">apps/web/.env.local</code> and
            set {REQUIRED_ENV.join(", ")}. Restart the dev server, then connect. Live GitHub listing
            cannot run until those values exist.
          </p>
        )}

        {projects.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Create a project on the catalog, then return here to install the GitHub App against it.
          </p>
        ) : null}

        {message ? (
          <p className="text-sm text-muted-foreground" data-testid="github-connect-message">
            {message}
          </p>
        ) : null}

        {compact || connected.length === 0 ? null : (
          <ul className="divide-y rounded-lg border" data-testid="github-installations">
            {connected.map((installation) => (
              <li key={installation.id} className="px-4 py-3">
                <p className="font-medium">
                  {installation.accountLogin}{" "}
                  <span className="font-normal text-muted-foreground">({installation.accountType})</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Linked {formatDate(installation.connectedAt)} · {installation.repositorySelection}{" "}
                  repositories
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
