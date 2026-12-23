"use client";

import { DistributionChart } from "@/components/charts/distribution-chart";
import { MetricCard } from "@/components/dashboard/metric-card";
import { EmptyState } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { loadHealthWorkspaceAction, scanHealthAction } from "@/lib/health-actions";
import { projectPath } from "@/lib/routes";
import type { HealthWorkspaceSnapshot, StoredHealthFinding } from "@/lib/health-store";
import { formatDate } from "@/lib/format";
import { ShieldAlertIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Line, LineChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartContainer } from "@/components/charts/chart-container";

type HealthWorkspaceProps = {
  projectId: string;
  projectName: string;
  initial: HealthWorkspaceSnapshot;
  repositorySync: string | null;
};

const OPEN_STATUSES = new Set([
  "new",
  "confirmed",
  "investigating",
  "fix_proposed",
  "fix_generated",
  "verification_running",
  "verification_failed",
  "awaiting_approval",
  "approved",
  "reopened",
]);

export function HealthWorkspace({
  projectId,
  projectName,
  initial,
  repositorySync,
}: HealthWorkspaceProps) {
  const [workspace, setWorkspace] = useState(initial);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function scan(): Promise<void> {
    setPending(true);
    setMessage(null);
    const result = await scanHealthAction(projectId);
    if (!result.ok) {
      setPending(false);
      setMessage(result.message);
      return;
    }
    setWorkspace(await loadHealthWorkspaceAction(projectId));
    setPending(false);
  }

  const findings = workspace.findings;
  const open = findings.filter((row) => OPEN_STATUSES.has(row.status));
  const critical = open.filter((row) => row.severity === "critical" || row.severity === "high");
  const awaiting = findings.filter((row) => row.status === "awaiting_approval");
  const resolved = findings.filter((row) => row.status === "resolved" || row.status === "implemented");
  const evidenceReady = workspace.latestScan !== null;
  const severityData = [
    { name: "critical", count: findings.filter((row) => row.severity === "critical").length },
    { name: "high", count: findings.filter((row) => row.severity === "high").length },
    { name: "medium", count: findings.filter((row) => row.severity === "medium").length },
    { name: "low", count: findings.filter((row) => row.severity === "low").length },
    { name: "info", count: findings.filter((row) => row.severity === "info").length },
  ];
  const trend = [...workspace.scans]
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt))
    .map((scan) => ({
      name: formatDate(scan.createdAt),
      count: scan.findingCount,
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-heading text-lg font-semibold tracking-tight">Project health</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Static findings for {projectName}. There is no overall score. Counts come from stored scans.
            Absence of a finding is not a security certification.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <CapabilityBadge capability="health" />
          <Button data-testid="health-scan" onClick={() => void scan()} disabled={pending}>
            {pending ? "Scanning…" : "Scan repository"}
          </Button>
        </div>
      </div>

      {message ? (
        <p className="text-sm text-destructive" data-testid="health-message">
          {message}
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Open findings"
          value={evidenceReady ? String(open.length) : "—"}
          hint="Stored findings that are not resolved, implemented, or accepted risk."
          status={evidenceReady ? "ready" : "empty"}
          testId="health-open-count"
        />
        <MetricCard
          label="Critical and high"
          value={evidenceReady ? String(critical.length) : "—"}
          hint="Open findings with severity critical or high."
          status={evidenceReady ? "ready" : "empty"}
        />
        <MetricCard
          label="Awaiting approval"
          value={evidenceReady ? String(awaiting.length) : "—"}
          hint="Verified patches waiting for an owner or admin."
          status={evidenceReady ? "ready" : "empty"}
          testId="health-awaiting-count"
        />
        <MetricCard
          label="Resolved"
          value={evidenceReady ? String(resolved.length) : "—"}
          hint="Implemented or resolved findings from stored records."
          status={evidenceReady ? "ready" : "empty"}
        />
      </div>

      <Card data-testid="health-sync">
        <CardHeader>
          <CardTitle>Repository synchronization</CardTitle>
          <CardDescription>
            {repositorySync ?? "No repository has been indexed for this project."}
          </CardDescription>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          Ranking uses severity, confidence, and public-endpoint exposure. It is a ranking aid, not a
          project health score. Scans do not execute repository code.
        </CardContent>
      </Card>

      <UrgentCentre projectId={projectId} findings={critical} />

      <div className="grid gap-4 xl:grid-cols-2">
        <DistributionChart
          title="Findings by severity"
          description="Counts from the latest stored findings. Quality warnings are not treated as critical incidents."
          data={severityData}
          seriesName="Findings"
          emptyTitle="No health scan"
          emptyDescription="Scan an indexed repository to populate severity counts."
        />
        <ChartContainer
          title="Finding trend"
          description="Finding counts from persisted scans only."
          status={trend.length > 0 ? "ready" : "empty"}
          emptyTitle="No scan history"
          emptyDescription="Trends appear after at least one stored health scan."
        >
          <LineChart data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={28} />
            <Tooltip
              contentStyle={{
                background: "var(--card)",
                border: "1px solid var(--border)",
                borderRadius: "0.75rem",
                fontSize: "0.75rem",
              }}
            />
            <Line type="monotone" dataKey="count" name="Findings" stroke="var(--chart-1)" strokeWidth={2} />
          </LineChart>
        </ChartContainer>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All findings</CardTitle>
          <CardDescription>Each row is a stored finding. Open a finding for business and technical layers.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {findings.length === 0 ? (
            <EmptyState
              icon={<ShieldAlertIcon className="size-4" />}
              title="No health findings"
              description="Index a repository, then scan. DevIntel does not invent alerts."
            />
          ) : (
            <ul className="divide-y" data-testid="health-findings">
              {findings.map((finding) => (
                <li key={finding.id}>
                  <Link
                    href={`${projectPath(projectId, "health")}/${finding.id}`}
                    className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                    data-testid={`health-finding-${finding.ruleId}`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{finding.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {finding.filePath ?? "repository"} · {finding.category}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Badge variant={finding.severity === "critical" || finding.severity === "high" ? "destructive" : "secondary"}>
                        {finding.severity}
                      </Badge>
                      <Badge variant="outline">{finding.status.replaceAll("_", " ")}</Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card data-testid="health-notifications">
        <CardHeader>
          <CardTitle>Notifications</CardTitle>
          <CardDescription>Deduplicated in-product alerts for this project.</CardDescription>
        </CardHeader>
        <CardContent>
          {workspace.notifications.length === 0 ? (
            <p className="text-sm text-muted-foreground">No notifications yet.</p>
          ) : (
            <ul className="space-y-3">
              {workspace.notifications.map((note) => (
                <li key={note.id}>
                  <p className="text-sm font-medium">{note.title}</p>
                  <p className="text-xs text-muted-foreground">{note.body}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function UrgentCentre({
  projectId,
  findings,
}: {
  projectId: string;
  findings: StoredHealthFinding[];
}) {
  return (
    <Card data-testid="health-urgent" className="border-destructive/30">
      <CardHeader>
        <CardTitle>Urgent attention</CardTitle>
        <CardDescription>
          Critical and high open findings. Each alert answers what happened, where, why it matters, and who must act.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {findings.length === 0 ? (
          <p className="text-sm text-muted-foreground">No critical or high open findings are stored.</p>
        ) : (
          findings.map((finding) => (
            <div
              key={finding.id}
              className="rounded-lg border bg-muted/20 p-4"
              data-testid={`health-urgent-${finding.ruleId}`}
            >
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <Badge variant="destructive">{finding.severity}</Badge>
                <Badge variant="outline">{finding.status.replaceAll("_", " ")}</Badge>
              </div>
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <Fact label="What happened?" value={finding.title} />
                <Fact label="Where?" value={finding.filePath ?? "Indexed repository"} />
                <Fact label="Why it matters" value={finding.businessExplanation} />
                <Fact label="If unresolved" value={finding.businessImpact} />
                <Fact label="DevIntel recommends" value={finding.recommendedCorrection} />
                <Fact
                  label="Fix generated?"
                  value={
                    finding.status === "fix_generated" ||
                    finding.status === "awaiting_approval" ||
                    finding.status === "approved" ||
                    finding.status === "implemented"
                      ? "Yes"
                      : "Not yet"
                  }
                />
                <Fact
                  label="Requires approval?"
                  value={finding.sensitive ? "Yes — owner for this sensitive change" : "Yes — owner or admin"}
                />
                <Fact
                  label="Who is responsible?"
                  value={finding.sensitive ? "Organization owner" : "Organization owner or admin"}
                />
              </dl>
              <Link
                href={`${projectPath(projectId, "health")}/${finding.id}`}
                className="mt-3 inline-flex text-sm font-medium text-primary"
              >
                Open finding
              </Link>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm">{value}</dd>
    </div>
  );
}
