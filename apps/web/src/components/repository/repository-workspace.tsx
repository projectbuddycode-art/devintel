"use client";

import { RepositoryIntelligencePanel } from "@/components/repository/repository-intelligence";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { EmptyState } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  connectGithubRepositoriesAction,
  disconnectGithubInstallationAction,
  disconnectGithubRepositoryAction,
  indexGithubRepositoryAction,
  ingestFixtureRepositoryAction,
  listAvailableGithubRepositoriesAction,
  loadRepositoryWorkspaceAction,
  startGithubInstallAction,
  type DiscoverableRepository,
} from "@/lib/github-actions";
import { formatDate } from "@/lib/format";
import type { StoredAnalysis, StoredInstallation, StoredRepository } from "@/lib/github-store";
import { GitBranchIcon } from "lucide-react";
import { useMemo, useState } from "react";

type RepositoryWorkspaceProps = {
  projectId: string;
  projectName: string;
  initialRepositories: StoredRepository[];
  initialLatest: StoredAnalysis | null;
  initialAnalyses: StoredAnalysis[];
  initialInstallations: StoredInstallation[];
  githubConfigured: boolean;
  callbackStatus: string | null;
};

const CALLBACK_MESSAGES: Record<string, string> = {
  installed: "GitHub App installation linked to this organization. Select repositories to connect.",
  cancelled: "GitHub App installation was cancelled.",
  "invalid-callback": "GitHub did not return a valid installation callback.",
  "invalid-state": "Install state was missing, expired, or tampered with.",
  unauthorized: "You cannot associate that installation with this organization.",
  conflict: "That GitHub installation is already linked to another organization.",
  "install-error": "GitHub could not validate the installation.",
  "invalid-installation": "GitHub returned an installation that did not match the callback.",
  unconfigured: "GitHub App environment variables are not set.",
};

export function RepositoryWorkspace({
  projectId,
  projectName,
  initialRepositories,
  initialLatest,
  initialAnalyses,
  initialInstallations,
  githubConfigured,
  callbackStatus,
}: RepositoryWorkspaceProps) {
  const [repositories, setRepositories] = useState(initialRepositories);
  const [latest, setLatest] = useState(initialLatest);
  const [analyses, setAnalyses] = useState(initialAnalyses);
  const [installations, setInstallations] = useState(initialInstallations);
  const [available, setAvailable] = useState<DiscoverableRepository[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [activeRepoId, setActiveRepoId] = useState(
    initialLatest?.repositoryId ?? initialRepositories[0]?.id ?? null,
  );
  const [message, setMessage] = useState<string | null>(
    callbackStatus ? (CALLBACK_MESSAGES[callbackStatus] ?? null) : null,
  );
  const [pending, setPending] = useState(false);

  async function refresh(): Promise<void> {
    const snapshot = await loadRepositoryWorkspaceAction(projectId);
    setRepositories(snapshot.repositories);
    setLatest(snapshot.latest);
    setAnalyses(snapshot.analyses);
    setInstallations(snapshot.installations);
    if (snapshot.latest?.repositoryId) {
      setActiveRepoId(snapshot.latest.repositoryId);
    }
  }

  async function install(): Promise<void> {
    setPending(true);
    setMessage(null);
    const result = await startGithubInstallAction(projectId);
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    window.location.assign(result.url);
  }

  async function discover(): Promise<void> {
    setPending(true);
    setMessage(null);
    const result = await listAvailableGithubRepositoriesAction(projectId);
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setAvailable(result.repositories);
    if (result.repositories.length === 0) {
      setMessage("No repositories are visible to the linked GitHub App installation.");
    }
  }

  async function connectSelected(): Promise<void> {
    const selections = available
      .filter((row) => selected.has(`${row.installationId}:${row.id}`))
      .map((row) => ({ installationId: row.installationId, externalId: String(row.id) }));
    setPending(true);
    setMessage(null);
    const result = await connectGithubRepositoriesAction(projectId, selections);
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setSelected(new Set());
    setMessage(
      result.connected > 0
        ? `Connected ${result.connected} repositor${result.connected === 1 ? "y" : "ies"}. ${result.queued > 0 ? `${result.queued} initial analysis job${result.queued === 1 ? "" : "s"} queued.` : "Initial analysis status is unavailable."}`
        : "Those repositories were already connected.",
    );
    await refresh();
    await discover();
  }

  async function ingestFixture(): Promise<void> {
    setPending(true);
    setMessage(null);
    const result = await ingestFixtureRepositoryAction(projectId);
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    await refresh();
  }

  async function indexRepo(repositoryId: string): Promise<void> {
    setPending(true);
    setMessage(null);
    const result = await indexGithubRepositoryAction(projectId, repositoryId);
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setMessage(result.queued ? "Indexing queued for the worker." : "Indexing completed.");
    await refresh();
  }

  async function disconnectRepo(repositoryId: string): Promise<void> {
    setPending(true);
    setMessage(null);
    const result = await disconnectGithubRepositoryAction(projectId, repositoryId);
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    await refresh();
  }

  async function disconnectInstall(installationId: string): Promise<void> {
    setPending(true);
    setMessage(null);
    const result = await disconnectGithubInstallationAction(installationId);
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setAvailable([]);
    await refresh();
  }

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return available;
    }
    return available.filter((row) => {
      const haystack = `${row.fullName} ${row.description ?? ""} ${row.language ?? ""}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [available, query]);

  const activeRepository = repositories.find((row) => row.id === activeRepoId) ?? repositories[0] ?? null;
  const activeAnalysis =
    analyses.find((row) => row.repositoryId === activeRepository?.id) ??
    (latest?.repositoryId === activeRepository?.id ? latest : null);
  const connected = installations.filter((row) => row.disconnectedAt === null);
  const lastSuccessful = repositories
    .filter((row) => row.lastSyncedAt && !row.lastSyncError)
    .sort((left, right) => (right.lastSyncedAt ?? "").localeCompare(left.lastSyncedAt ?? ""))[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-heading text-lg font-semibold tracking-tight">Repository workspace</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Connect the GitHub App to {projectName}, select repositories, then start indexing. Source is
            parsed, never executed. Alignment still requires approved PRD evidence.
          </p>
        </div>
        <CapabilityBadge capability="repository" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>GitHub connection</CardTitle>
          <CardDescription>
            Official GitHub App installation. Contents and metadata are read-only. Tokens never reach the
            browser.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button
              onClick={() => void install()}
              disabled={pending || !githubConfigured}
              data-testid="github-connect"
            >
              {githubConfigured ? "Connect GitHub" : "GitHub App unconfigured"}
            </Button>
            <Button variant="outline" onClick={() => void ingestFixture()} disabled={pending} data-testid="repo-ingest-fixture">
              Analyze sample repository
            </Button>
          </div>
          <p className="text-sm" data-testid="github-connection-status">
            {githubConfigured
              ? connected.length > 0
                ? `Connected · ${connected.length} installation${connected.length === 1 ? "" : "s"}`
                : "Configured · no installation linked yet"
              : "Unconfigured"}
          </p>
          {lastSuccessful?.lastSyncedAt ? (
            <p className="text-xs text-muted-foreground">
              Last successful synchronization {formatDate(lastSuccessful.lastSyncedAt)}
              {lastSuccessful.lastSyncedSha ? ` · ${lastSuccessful.lastSyncedSha.slice(0, 7)}` : ""}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">No successful synchronization yet.</p>
          )}
          {connected.length === 0 ? null : (
            <ul className="divide-y rounded-lg border" data-testid="github-installations">
              {connected.map((installation) => (
                <li key={installation.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium">
                      {installation.accountLogin}{" "}
                      <span className="text-muted-foreground font-normal">({installation.accountType})</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Installation {installation.githubInstallationId}
                      {installation.githubCreatedAt
                        ? ` · installed ${formatDate(installation.githubCreatedAt)}`
                        : ` · linked ${formatDate(installation.connectedAt)}`}
                      {` · ${installation.repositorySelection} repositories`}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    data-testid="github-disconnect-install"
                    onClick={() => void disconnectInstall(installation.githubInstallationId)}
                  >
                    Disconnect
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
        </CardContent>
      </Card>

      {connected.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Discover repositories</CardTitle>
            <CardDescription>
              Repositories visible to the installation. Connecting queues the initial repository analysis.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button variant="outline" onClick={() => void discover()} disabled={pending} data-testid="github-discover">
                Load repositories
              </Button>
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, description, or language"
                data-testid="github-repo-search"
              />
              <Button
                onClick={() => void connectSelected()}
                disabled={pending || selected.size === 0}
                data-testid="github-connect-selected"
              >
                Connect selected
              </Button>
            </div>
            {filtered.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {available.length === 0
                  ? "Load repositories after connecting GitHub."
                  : "No repositories match this search."}
              </p>
            ) : (
              <ul className="divide-y rounded-lg border" data-testid="github-discovery-list">
                {filtered.map((repo) => {
                  const key = `${repo.installationId}:${repo.id}`;
                  return (
                    <li key={key} className="flex items-start gap-3 px-4 py-3">
                      <input
                        type="checkbox"
                        className="mt-1 size-4 accent-primary"
                        checked={selected.has(key)}
                        disabled={repo.connected}
                        data-testid="github-repo-option"
                        onChange={(event) => {
                          const next = new Set(selected);
                          if (event.target.checked) {
                            next.add(key);
                          } else {
                            next.delete(key);
                          }
                          setSelected(next);
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{repo.fullName}</p>
                        <p className="text-xs text-muted-foreground">
                          {repo.private ? "Private" : "Public"} · {repo.defaultBranch}
                          {repo.language ? ` · ${repo.language}` : ""}
                          {repo.connected ? " · connected" : ""}
                        </p>
                        {repo.description ? (
                          <p className="mt-1 text-sm text-muted-foreground">{repo.description}</p>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Connected repositories</CardTitle>
          <CardDescription>Association is per project. Duplicate GitHub repository IDs are rejected.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {repositories.length === 0 ? (
            <EmptyState
              icon={<GitBranchIcon className="size-4" />}
              title="No repositories"
              description="Connect GitHub and select a repository, or analyze the sample repository."
              className="min-h-48"
            />
          ) : (
            <ul className="divide-y" data-testid="repo-list">
              {repositories.map((repository) => (
                <li key={repository.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    className="min-w-0 text-left"
                    onClick={() => setActiveRepoId(repository.id)}
                  >
                    <p className="truncate font-medium">{repository.fullName}</p>
                    <p className="text-xs text-muted-foreground">
                      {repository.defaultBranch}
                      {repository.lastSyncedSha ? ` · ${repository.lastSyncedSha.slice(0, 7)}` : ""}
                      {repository.lastSyncStatus ? ` · ${syncLabel(repository)}` : ""}
                    </p>
                    {repository.lastSyncError ? (
                      <p className="text-xs text-destructive">{repository.lastSyncError}</p>
                    ) : null}
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={repository.status === "connected" ? "secondary" : "outline"}>
                      {repository.source === "fixture" ? "fixture" : repository.status}
                    </Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={pending || repository.status !== "connected"}
                      data-testid="github-index"
                      onClick={() => void indexRepo(repository.id)}
                    >
                      Start indexing
                    </Button>
                    {repository.source === "github" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        data-testid="github-disconnect-repo"
                        onClick={() => void disconnectRepo(repository.id)}
                      >
                        Disconnect
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <SyncHistory analyses={analyses.filter((row) => row.repositoryId === activeRepository?.id)} />

      <RepositoryIntelligencePanel repository={activeRepository} analysis={activeAnalysis} />
    </div>
  );
}

function syncLabel(repository: StoredRepository): string {
  if (repository.lastSyncError) {
    return "sync failed";
  }
  switch (repository.lastSyncStatus) {
    case "queued":
      return "queued";
    case "running":
      return "indexing";
    case "failed":
      return "sync failed";
    case "succeeded":
      return "synced";
    default:
      return repository.lastSyncStatus ?? "";
  }
}

function SyncHistory({ analyses }: { analyses: StoredAnalysis[] }) {
  return (
    <Card data-testid="repo-intelligence-sync">
      <CardHeader>
        <CardTitle>Synchronization history</CardTitle>
        <CardDescription>Indexing runs for the selected repository. Failed runs stay visible.</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {analyses.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">No synchronization runs yet.</p>
        ) : (
          <ul className="divide-y">
            {analyses.map((analysis) => (
              <li key={analysis.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="text-sm font-medium capitalize">
                    {analysis.status.replaceAll("_", " ")}
                    {analysis.mode ? ` · ${analysis.mode}` : ""}
                    {analysis.commitSha ? ` · ${analysis.commitSha.slice(0, 7)}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {analysis.trigger} · {formatDate(analysis.createdAt)}
                  </p>
                  {analysis.stages.length > 0 ? (
                    <ul className="mt-3 grid gap-2 md:grid-cols-2">
                      {analysis.stages.map((stage) => (
                        <li key={stage.id} className="rounded-md border px-3 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium">{stage.stageId.replaceAll("_", " ")}</p>
                            <Badge variant={stage.status === "failed" ? "destructive" : "outline"}>
                              {stage.status.replaceAll("_", " ")}
                            </Badge>
                          </div>
                          {stage.startedAt || stage.completedAt ? (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {stage.startedAt ? formatDate(stage.startedAt) : "Not started"}
                              {stage.completedAt ? ` - ${formatDate(stage.completedAt)}` : ""}
                            </p>
                          ) : null}
                          {stage.processedCount !== null ? (
                            <p className="mt-1 text-xs text-muted-foreground">Processed {stage.processedCount}</p>
                          ) : null}
                          {stage.error ? (
                            <details className="mt-2 text-xs text-muted-foreground">
                              <summary className="cursor-pointer text-destructive">Failure details</summary>
                              <p className="mt-2 whitespace-pre-wrap font-mono">{stage.error}</p>
                            </details>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {analysis.error ? (
                    <details className="mt-2 max-w-3xl text-xs text-muted-foreground">
                      <summary className="cursor-pointer text-destructive">Failure details</summary>
                      <p className="mt-2 whitespace-pre-wrap font-mono">{analysis.error}</p>
                    </details>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
