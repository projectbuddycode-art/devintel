import { PageHeader } from "@/components/layout/page-header";
import { ReportExplorer } from "@/components/reports/report-explorer";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import {
  buildOrganizationReport,
  listPersistedOrganizationReports,
  persistOrganizationReports,
} from "@/lib/organization-report";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { loadWorkspace } from "@/lib/workspace-load";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Reports",
};

export default function ReportsPage() {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ReportsBody />
    </Suspense>
  );
}

async function ReportsBody() {
  await connection();
  const workspace = await loadWorkspace();
  const report = buildOrganizationReport(workspace);
  await persistOrganizationReports(workspace);
  const persistedReports = await listPersistedOrganizationReports(workspace);

  return (
    <div>
      <PageHeader
        eyebrow="Organization"
        title="Reports"
        description="Charts use stored PRD, repository, and alignment data. Empty series stay empty."
        actions={<CapabilityBadge capability="analysis" />}
      />
      <ReportExplorer report={report} persistedReports={persistedReports} />
    </div>
  );
}
