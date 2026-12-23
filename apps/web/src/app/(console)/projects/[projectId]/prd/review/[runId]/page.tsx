import { BoundPageFallback } from "@/components/layout/bound-page";
import { PrdReviewBoard } from "@/components/prd/prd-workspace";
import { loadRunAction } from "@/lib/prd-actions";
import { requireProject } from "@/lib/project-page";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "PRD review",
};

export function generateStaticParams() {
  return [{ runId: "_" }];
}

export default function PrdReviewPage({
  params,
}: PageProps<"/projects/[projectId]/prd/review/[runId]">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <PrdReviewBody params={params} />
    </Suspense>
  );
}

async function PrdReviewBody({
  params,
}: {
  params: PageProps<"/projects/[projectId]/prd/review/[runId]">["params"];
}) {
  const { projectId, runId } = await params;
  const project = await requireProject(projectId);
  const run = await loadRunAction(runId);
  if (!run || run.projectId !== project.id) {
    notFound();
  }

  return <PrdReviewBoard projectId={project.id} initialRun={run} />;
}
