"use client";

import { DistributionChart } from "@/components/charts/distribution-chart";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { REPORT_KIND_LABELS, REPORT_KINDS, type ReportKind } from "@/lib/catalog";
import type { OrganizationReportData } from "@/lib/organization-report";
import { hasSeries } from "@/lib/organization-metrics";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";
import { FileBarChartIcon } from "lucide-react";
import { useState } from "react";

type ReportExplorerProps = {
  report: OrganizationReportData;
};

export function ReportExplorer({ report }: ReportExplorerProps) {
  const [kind, setKind] = useState<ReportKind>("delivery");
  const series = report[kind];
  const populated = hasSeries(series);

  return (
    <div className="space-y-4" data-testid="report-explorer">
      <div data-report-print-title="true">
        <p className="text-xs font-medium uppercase tracking-wide">DevIntel</p>
        <h1 className="mt-1 text-2xl font-semibold">Executive project report</h1>
        <p className="mt-1 text-sm">Reporting period: stored analysis to {formatDateTime(report.generatedAt)}</p>
      </div>
      <Card data-report-card="true">
        <CardHeader>
          <CardTitle>Executive summary</CardTitle>
          <CardDescription>{report.organizationName} · Generated {formatDateTime(report.generatedAt)}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm leading-6">{report.executiveSummary}</p>
          <p className="text-sm"><strong>Technical evidence:</strong> Counts are derived only from persisted repository, alignment, PRD, health, and remediation records.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">Projects</p>
              <p className="mt-1 text-xl font-semibold">{report.projectCount}</p>
            </div>
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">Assessment scope</p>
              <p className="mt-1 text-sm font-medium">Stored analysis only</p>
            </div>
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">Composite score</p>
              <p className="mt-1 text-sm font-medium">Not calculated</p>
            </div>
          </div>
          {report.limitations.length > 0 ? (
            <div>
              <p className="text-sm font-medium">Limitations and unverified areas</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {report.limitations.map((limitation) => (
                  <li key={limitation}>{limitation}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </CardContent>
      </Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
        {REPORT_KINDS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setKind(item)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
              kind === item
                ? "border-primary bg-accent text-accent-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {REPORT_KIND_LABELS[item]}
          </button>
        ))}
        </div>
        <div data-print="hide">
        <Button
          variant="outline"
          onClick={() => window.print()}
          data-testid="report-export-pdf"
        >
          Export PDF
        </Button>
        </div>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <DistributionChart
          title={REPORT_KIND_LABELS[kind]}
          description={report.summaries[kind]}
          data={series}
          seriesName="Count"
          emptyTitle="No report series"
          emptyDescription={report.summaries[kind]}
        />
        <Card>
          <CardContent className="p-0">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <p className="text-sm font-medium">Exports</p>
              <CapabilityBadge capability="analysis" />
            </div>
            {populated ? (
              <ul className="divide-y px-4 py-2 text-sm">
                {series.map((point) => (
                  <li key={point.name} className="flex items-center justify-between py-2">
                    <span>{point.name}</span>
                    <span className="font-mono text-xs text-muted-foreground">{point.count}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={<FileBarChartIcon className="size-4" />}
                title="No generated reports"
                description={report.summaries[kind]}
                className="min-h-56"
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
