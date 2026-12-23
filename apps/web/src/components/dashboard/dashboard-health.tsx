"use client";

import { ChartContainer } from "@/components/charts/chart-container";
import { DistributionChart } from "@/components/charts/distribution-chart";
import { MetricCard } from "@/components/dashboard/metric-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import {
  analyzeSampleAndScanAction,
  loadOrganizationHealthAction,
  scanHealthAction,
} from "@/lib/health-actions";
import { formatDate } from "@/lib/format";
import { projectPath } from "@/lib/routes";
import type { HealthWorkspaceSnapshot, StoredHealthFinding } from "@/lib/health-store";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";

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

type DashboardHealthProps = {
  projectIds: string[];
  initial: HealthWorkspaceSnapshot;
};

export function DashboardHealth({ projectIds, initial }: DashboardHealthProps) {
  const router = useRouter();
  const [workspace, setWorkspace] = useState(initial);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function refresh(): Promise<void> {
    setWorkspace(await loadOrganizationHealthAction(projectIds));
    router.refresh();
  }

  async function scan(): Promise<void> {
    const target = projectIds[0];
    if (!target) {
      setMessage("Create a project, then scan.");
      return;
    }
    setPending(true);
    setMessage(null);
    const result = await scanHealthAction(target);
    if (!result.ok) {
      setPending(false);
      setMessage(result.message);
      return;
    }
    await refresh();
    setPending(false);
  }

  async function analyzeAndScan(): Promise<void> {
    setPending(true);
    setMessage(null);
    const firstProject = projectIds[0];
    const result = firstProject
      ? await analyzeSampleAndScanAction(firstProject)
      : await analyzeSampleAndScanAction();
    if (!result.ok) {
      setPending(false);
      setMessage(result.message);
      return;
    }
    await refresh();
    setPending(false);
    router.push(projectPath(result.projectId, "health"));
  }

  const findings = workspace.findings;
  const open = findings.filter((row) => OPEN_STATUSES.has(row.status));
  const critical = open.filter((row) => row.severity === "critical" || row.severity === "high");
  const awaiting = findings.filter((row) => row.status === "awaiting_approval");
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
  const urgent = critical.slice(0, 5);

  return (
    <div className="mt-6 space-y-4" data-testid="dashboard-health">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-heading text-lg font-semibold tracking-tight">Software health</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Stored static findings across this workspace. There is no overall score. Scan an indexed
            repository to populate counts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CapabilityBadge capability="health" />
          <Button data-testid="health-scan" onClick={() => void scan()} disabled={pending}>
            {pending ? "Scanning…" : "Run scan"}
          </Button>
          <Button
            variant="outline"
            data-testid="dashboard-analyze-scan"
            onClick={() => void analyzeAndScan()}
            disabled={pending}
          >
            Analyze sample and scan
          </Button>
        </div>
      </div>

      {message ? (
        <p className="text-sm text-destructive" data-testid="dashboard-health-message">
          {message}
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Open findings"
          value={evidenceReady ? String(open.length) : "—"}
          hint="Stored findings that are not resolved, implemented, or accepted risk."
          status={evidenceReady ? "ready" : "empty"}
          testId="dashboard-health-open"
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
        />
        <MetricCard
          label="Scans"
          value={evidenceReady ? String(workspace.scans.length) : "—"}
          hint="Persisted health scans for projects in this workspace."
          status={evidenceReady ? "ready" : "empty"}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <DistributionChart
          title="Findings by severity"
          description="Counts from stored findings. Quality warnings are not treated as critical incidents."
          data={severityData}
          seriesName="Findings"
          emptyTitle="No health scan"
          emptyDescription="Run a scan after indexing a repository."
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

      <UrgentList findings={urgent} />
    </div>
  );
}

function UrgentList({ findings }: { findings: StoredHealthFinding[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Urgent findings</CardTitle>
        <CardDescription>
          Open critical and high findings from stored scans. Empty until a scan has run.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {findings.length === 0 ? (
          <p className="px-4 py-8 text-sm text-muted-foreground">No urgent findings stored.</p>
        ) : (
          <ul className="divide-y" data-testid="dashboard-urgent-findings">
            {findings.map((finding) => (
              <li key={finding.id}>
                <Link
                  href={`${projectPath(finding.projectId, "health")}/${finding.id}`}
                  className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-muted/40"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{finding.title}</p>
                    <p className="truncate font-mono text-xs text-muted-foreground">{finding.ruleId}</p>
                  </div>
                  <span className="text-xs text-muted-foreground">{finding.severity}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
