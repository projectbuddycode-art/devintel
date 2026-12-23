"use client";

import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { EmptyState } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  approvePrdAction,
  loadPrdWorkspaceAction,
  loadRunAction,
  rejectPrdAction,
  uploadPrdAction,
} from "@/lib/prd-actions";
import { projectPath } from "@/lib/routes";
import type { PromotedRequirement, StoredDocument, StoredRun } from "@/lib/prd-store";
import { FileTextIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";

type PrdWorkspaceProps = {
  projectId: string;
  projectName: string;
  initialDocuments: StoredDocument[];
  initialRuns: StoredRun[];
};

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("Could not encode the file."));
        return;
      }
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(file);
  });
}

export function PrdWorkspace({
  projectId,
  projectName,
  initialDocuments,
  initialRuns,
}: PrdWorkspaceProps) {
  const router = useRouter();
  const [documents, setDocuments] = useState(initialDocuments);
  const [runs, setRuns] = useState(initialRuns);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function refresh(): Promise<void> {
    const snapshot = await loadPrdWorkspaceAction(projectId);
    setDocuments(snapshot.documents);
    setRuns(snapshot.runs);
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setMessage("Choose a PDF, DOCX, TXT, Markdown, or CSV file.");
      return;
    }
    setPending(true);
    setMessage(null);
    const base64 = await fileToBase64(file);
    const uploaded = await uploadPrdAction({
      projectId,
      filename: file.name,
      mimeType: file.type || "application/octet-stream",
      base64,
    });
    setPending(false);
    if (!uploaded.ok) {
      setMessage(uploaded.message);
      return;
    }
    await refresh();
    form.reset();
    if (uploaded.duplicate) {
      setMessage("This content was already processed. Opening the existing review.");
    }
    router.push(projectPath(projectId, "prd") + `/review/${uploaded.runId}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-heading text-lg font-semibold tracking-tight">PRD workspace</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Upload a source document for {projectName}. Extracted facts stay proposed until you
            approve them.
          </p>
        </div>
        <CapabilityBadge capability="prd" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Upload</CardTitle>
          <CardDescription>
            PDF, DOCX, TXT, Markdown, or CSV. Maximum 10 MB. Original bytes are hashed; duplicates
            are not reprocessed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleUpload}
            className="flex flex-col gap-4 sm:flex-row sm:items-end"
            data-testid="prd-upload-form"
          >
            <div className="grid min-w-0 flex-1 gap-1.5">
              <Label htmlFor="prd-file">Source document</Label>
              <Input
                id="prd-file"
                name="file"
                type="file"
                data-testid="prd-file"
                accept=".pdf,.docx,.txt,.md,.markdown,.csv,application/pdf,text/plain,text/markdown,text/csv"
              />
            </div>
            <Button type="submit" disabled={pending} data-testid="prd-ingest">
              {pending ? "Processing…" : "Ingest"}
            </Button>
          </form>
          {message ? <p className="mt-3 text-sm text-muted-foreground">{message}</p> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Documents</CardTitle>
          <CardDescription>Versioned catalog for this project.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {documents.length === 0 ? (
            <EmptyState
              icon={<FileTextIcon className="size-4" />}
              title="No documents"
              description="Ingest a PRD to create the first version."
              className="min-h-48"
            />
          ) : (
            <ul className="divide-y">
              {documents.map((document) => {
                const latest = runs.find((run) => run.documentId === document.id);
                return (
                  <li key={document.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{document.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {latest ? `Status ${latest.status.replaceAll("_", " ")}` : "No extraction run"}
                      </p>
                    </div>
                    {latest ? (
                      <Link
                        href={`${projectPath(projectId, "prd")}/review/${latest.id}`}
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        Review
                      </Link>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function PrdReviewBoard({
  projectId,
  initialRun,
}: {
  projectId: string;
  initialRun: StoredRun;
}) {
  const router = useRouter();
  const [run, setRun] = useState(initialRun);
  const [selected, setSelected] = useState<string[]>(
    initialRun.items.filter((item) => item.provenance === "explicit").map((item) => item.stableKey),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (run.status !== "queued" && run.status !== "running") {
      return;
    }
    const timer = window.setInterval(() => {
      void loadRunAction(run.id).then((next) => {
        if (next) {
          setRun(next);
        }
      });
    }, 2000);
    return () => window.clearInterval(timer);
  }, [run.id, run.status]);

  const grouped = useMemo(() => {
    const groups = new Map<string, StoredRun["items"]>();
    for (const item of run.items) {
      const current = groups.get(item.kind) ?? [];
      current.push(item);
      groups.set(item.kind, current);
    }
    return groups;
  }, [run.items]);

  function toggle(key: string, event: ChangeEvent<HTMLInputElement>): void {
    setSelected((current) =>
      event.target.checked ? [...current, key] : current.filter((item) => item !== key),
    );
  }

  async function approve(): Promise<void> {
    setPending(true);
    setError(null);
    const result = await approvePrdAction({ runId: run.id, itemKeys: selected });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    const next = await loadRunAction(run.id);
    if (next) {
      setRun(next);
    }
    router.refresh();
  }

  async function reject(): Promise<void> {
    setPending(true);
    setError(null);
    const result = await rejectPrdAction(run.id);
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    const next = await loadRunAction(run.id);
    if (next) {
      setRun(next);
    }
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p
            className="text-xs font-medium tracking-wide text-primary uppercase"
            data-testid="prd-run-status"
          >
            {run.status.replaceAll("_", " ")}
          </p>
          <h2 className="font-heading text-lg font-semibold tracking-tight">
            {run.blueprint.title}
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground">{run.blueprint.summary}</p>
        </div>
        <div className="flex gap-2">
          <Badge variant="secondary">{run.blueprint.explicitCount} explicit</Badge>
          <Badge variant="outline">{run.blueprint.inferredCount} inferred</Badge>
        </div>
      </div>

      {run.status === "queued" || run.status === "running" ? (
        <p className="text-sm text-muted-foreground">
          Extraction is running. Proposed knowledge appears here when processing finishes. Nothing
          is promoted until you approve it.
        </p>
      ) : run.status === "awaiting_review" ? (
        <p className="text-sm text-muted-foreground">
          Explicit items are documented in the source. Inferred items were derived and stay out of
          the approved project state until you select them.
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          This run is {run.status.replaceAll("_", " ")}. Approved knowledge is available on the
          requirements and understanding surfaces.
        </p>
      )}

      {[...grouped.entries()].map(([kind, items]) => (
        <Card key={kind}>
          <CardHeader>
            <CardTitle className="capitalize">{kind.replaceAll("_", " ")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {items.map((item) => (
              <label key={item.id} className="flex gap-3 rounded-lg border p-3 text-sm">
                {run.status === "awaiting_review" ? (
                  <input
                    type="checkbox"
                    className="mt-1"
                    data-testid={`prd-item-${item.stableKey}`}
                    checked={selected.includes(item.stableKey)}
                    onChange={(event) => toggle(item.stableKey, event)}
                  />
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{item.title}</span>
                    <Badge variant={item.provenance === "explicit" ? "secondary" : "outline"}>
                      {item.provenance}
                    </Badge>
                    {item.status !== "proposed" ? (
                      <Badge variant="outline">{item.status}</Badge>
                    ) : null}
                  </span>
                  <span className="mt-1 block text-muted-foreground">{item.statement}</span>
                  <span className="mt-1 block font-mono text-[11px] text-muted-foreground">
                    {item.sourceRef}
                    {item.quote ? ` · “${item.quote}”` : ""}
                  </span>
                </span>
              </label>
            ))}
          </CardContent>
        </Card>
      ))}

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {run.status === "awaiting_review" ? (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void approve()} disabled={pending} data-testid="prd-approve">
            Approve selected
          </Button>
          <Button variant="outline" onClick={() => void reject()} disabled={pending}>
            Reject run
          </Button>
          <Link href={projectPath(projectId, "prd")} className="text-sm text-muted-foreground hover:underline">
            Back to documents
          </Link>
        </div>
      ) : (
        <Link href={projectPath(projectId, "prd")} className="text-sm text-primary hover:underline">
          Back to documents
        </Link>
      )}
    </div>
  );
}

export function ApprovedRequirementsTable({
  requirements,
}: {
  requirements: PromotedRequirement[];
}) {
  if (requirements.length === 0) {
    return (
      <EmptyState
        icon={<FileTextIcon className="size-4" />}
        title="No approved requirements"
        description="Promote proposed items from a PRD review to populate this table."
        className="min-h-56"
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <thead className="border-b bg-muted/40 text-xs tracking-wide text-muted-foreground uppercase">
          <tr>
            <th className="px-4 py-2.5 font-medium">Requirement</th>
            <th className="px-4 py-2.5 font-medium">Provenance</th>
            <th className="px-4 py-2.5 font-medium">Source</th>
            <th className="px-4 py-2.5 font-medium">Acceptance criteria</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {requirements.map((row) => (
            <tr key={row.id} data-testid={`requirement-row-${row.title}`}>
              <td className="px-4 py-3">
                <p className="font-medium">{row.title}</p>
                <p className="text-muted-foreground">{row.statement}</p>
              </td>
              <td className="px-4 py-3">
                <Badge variant={row.provenance === "explicit" ? "secondary" : "outline"}>
                  {row.provenance}
                </Badge>
              </td>
              <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{row.sourceRef}</td>
              <td className="px-4 py-3 text-muted-foreground">
                {row.acceptanceCriteria.length === 0
                  ? "—"
                  : row.acceptanceCriteria.length === 1
                    ? row.acceptanceCriteria[0]
                    : `${row.acceptanceCriteria.length} criteria`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
