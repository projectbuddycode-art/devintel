import { HealthFindingDetail } from "@/components/health/health-finding-detail";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { loadHealthFindingDetailAction } from "@/lib/health-actions";
import { requireProject } from "@/lib/project-page";
import { getProjectStaticParams } from "@/lib/workspace";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export function generateStaticParams() {
  return getProjectStaticParams().map((row) => ({ ...row, findingId: "_" }));
}

export const metadata: Metadata = {
  title: "Health finding",
};

export default function HealthFindingPage({
  params,
}: PageProps<"/projects/[projectId]/health/[findingId]">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <HealthFindingBody params={params} />
    </Suspense>
  );
}

async function HealthFindingBody({
  params,
}: {
  params: PageProps<"/projects/[projectId]/health/[findingId]">["params"];
}) {
  const { projectId, findingId } = await params;
  const project = await requireProject(projectId);
  const snapshot = await loadHealthFindingDetailAction(project.id, findingId);
  if (!snapshot.finding) {
    notFound();
  }

  return (
    <HealthFindingDetail
      projectId={project.id}
      initialFinding={snapshot.finding}
      initialPatch={snapshot.patch}
      initialVerification={snapshot.verification}
      initialReport={snapshot.report}
      initialApproval={snapshot.approval}
    />
  );
}
