"use client";

import { ChartContainer } from "@/components/charts/chart-container";
import { MetricCard } from "@/components/dashboard/metric-card";
import { EmptyState } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/workspace/data-table";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import {
  loadAlignmentWorkspaceAction,
  runAlignmentAction,
} from "@/lib/alignment-actions";
import type { StoredAlignmentRun } from "@/lib/alignment-store";
import { ScanSearchIcon } from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";

type AlignmentWorkspaceProps = {
  projectId: string;
  projectName: string;
  initial: StoredAlignmentRun | null;
};

export function AlignmentWorkspace({
  projectId,
  projectName,
  initial,
}: AlignmentWorkspaceProps) {
  const [latest, setLatest] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(mode: "project" | "fixture"): Promise<void> {
    setPending(true);
    setMessage(null);
    const result = await runAlignmentAction(projectId, mode);
    if (!result.ok) {
      setPending(false);
      setMessage(result.message);
      return;
    }
    const snapshot = await loadAlignmentWorkspaceAction(projectId);
    setLatest(snapshot.latest);
    setPending(false);
  }

  const product = latest?.scores.find((score) => score.kind === "product_alignment") ?? null;
  const health = latest?.scores.find((score) => score.kind === "engineering_health") ?? null;
  const chart = latest
    ? ["implemented", "partial", "missing", "unverified", "conflicting"].map((status) => ({
        name: status,
        count: latest.findings.filter((finding) => finding.status === status).length,
      }))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-heading text-lg font-semibold tracking-tight">Code intelligence</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Compare approved requirements for {projectName} to indexed repository evidence. Status is
            deterministic. AI notes never replace it. Test results are used only when supplied.
          </p>
        </div>
        <CapabilityBadge capability="analysis" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Alignment run</CardTitle>
          <CardDescription>
            Project comparison uses approved requirements and the latest repository index. The sample
            comparison uses a labeled incomplete checkout fixture.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row">
          <Button
            onClick={() => void run("project")}
            disabled={pending}
            data-testid="alignment-run-project"
          >
            Run project alignment
          </Button>
          <Button variant="outline" onClick={() => void run("fixture")} disabled={pending}>
            Run sample comparison
          </Button>
          {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <MetricCard
          label="Product alignment"
          value={formatScore(product?.score ?? null)}
          hint={product?.formula ?? "Score is null until approved subjects exist."}
          status={product?.score === null || product === null ? "empty" : "ready"}
        />
        <MetricCard
          label="Engineering health"
          value={formatScore(health?.score ?? null)}
          hint={health?.formula ?? "Score is null until a repository index exists."}
          status={health?.score === null || health === null ? "empty" : "ready"}
        />
      </div>

      {latest ? (
        <Card>
          <CardHeader>
            <CardTitle>Data coverage</CardTitle>
            <CardDescription>
              {latest.source === "fixture" ? "Labeled fixture input." : "Project snapshot."} Tests
              fabricated: no.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm sm:grid-cols-3">
            <p>{latest.scores[0]?.coverage.requirementCount ?? 0} requirements</p>
            <p>{latest.scores[0]?.coverage.businessRuleCount ?? 0} business rules</p>
            <p>{latest.scores[0]?.coverage.acceptanceCriterionCount ?? 0} acceptance criteria</p>
            <p>{latest.scores[0]?.coverage.indexedFileCount ?? 0} indexed files</p>
            <p>{latest.scores[0]?.coverage.evidenceRecordCount ?? 0} evidence records</p>
            <p>{latest.scores[0]?.coverage.testResultCount ?? 0} supplied tests</p>
          </CardContent>
        </Card>
      ) : null}

      <ChartContainer
        title="Alignment status"
        description="Counts from the latest deterministic run."
        status={chart.some((point) => point.count > 0) ? "ready" : "empty"}
        emptyTitle="No alignment series"
        emptyDescription="Status counts appear after a comparison run. They are not placeholder scores."
      >
        <BarChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={28} />
          <Tooltip
            cursor={{ fill: "color-mix(in oklch, var(--primary) 8%, transparent)" }}
            contentStyle={{
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: "0.75rem",
              fontSize: "0.75rem",
            }}
          />
          <Bar dataKey="count" name="Findings" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ChartContainer>

      <Card>
        <CardHeader>
          <CardTitle>Findings</CardTitle>
          <CardDescription>
            Each row keeps requirement reference, code evidence, commit SHA, path, symbol, impact,
            confidence, correction, and verification steps.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0" data-testid="alignment-findings">
          <DataTable
            columns={[
              {
                id: "ref",
                header: "Requirement",
                cell: (row) => row.requirementRef,
              },
              {
                id: "status",
                header: "Status",
                cell: (row) => <Badge variant="secondary">{row.status}</Badge>,
              },
              {
                id: "path",
                header: "File",
                cell: (row) => row.filePath ?? "—",
              },
              {
                id: "symbol",
                header: "Symbol",
                cell: (row) => row.symbol ?? "—",
              },
              {
                id: "sha",
                header: "Commit",
                cell: (row) => row.commitSha?.slice(0, 7) ?? "—",
              },
              {
                id: "confidence",
                header: "Confidence",
                cell: (row) => row.confidence.toFixed(2),
              },
            ]}
            rows={latest?.findings ?? []}
            rowKey={(row) => `${row.requirementRef}-${row.status}`}
            emptyTitle="No findings"
            emptyDescription="Run a comparison to persist deterministic findings. Nothing is invented in advance."
            emptyIcon={<ScanSearchIcon className="size-4" />}
          />
        </CardContent>
      </Card>

      {latest?.findings[0] ? (
        <Card>
          <CardHeader>
            <CardTitle>{latest.findings[0].title}</CardTitle>
            <CardDescription>
              Source: deterministic. {latest.findings[0].aiConclusion ?? "No AI conclusion stored."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>{latest.findings[0].explanation}</p>
            <p>
              <span className="font-medium">Business impact.</span> {latest.findings[0].businessImpact}
            </p>
            <p>
              <span className="font-medium">Technical impact.</span> {latest.findings[0].technicalImpact}
            </p>
            <p>
              <span className="font-medium">Correction.</span> {latest.findings[0].recommendedCorrection}
            </p>
            <pre className="overflow-x-auto whitespace-pre-wrap rounded-md bg-muted p-3 font-mono text-xs">
              {latest.findings[0].verificationSteps}
            </pre>
          </CardContent>
        </Card>
      ) : (
        <EmptyState
          title="No finding detail"
          description="Select a run to inspect explanation, impact, and verification steps."
          className="min-h-40"
        />
      )}
    </div>
  );
}

function formatScore(score: number | null): string {
  return score === null ? "—" : String(score);
}
