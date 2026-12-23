import { EmptyState } from "@/components/states/empty-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { formatDate } from "@/lib/format";
import { loadPrdWorkspaceAction } from "@/lib/prd-actions";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { ProjectBriefPanel } from "@/components/projects/project-brief-panel";
import { collectBriefEvidence } from "@/lib/brief-evidence";
import { assembleProjectBrief } from "@/lib/project-brief";
import { ensureProjectBrief } from "@/lib/project-brief-store";
import { requireProject } from "@/lib/project-page";
import { projectPath } from "@/lib/routes";
import { getProjectStaticParams, getWorkspace } from "@/lib/workspace";
import { BookOpenIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

export function generateStaticParams() {
  return getProjectStaticParams();
}

export const metadata: Metadata = {
  title: "Understanding",
};

export default function ProjectUnderstandingPage({
  params,
}: PageProps<"/projects/[projectId]/understanding">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ProjectUnderstandingBody params={params} />
    </Suspense>
  );
}

async function ProjectUnderstandingBody({
  params,
}: {
  params: PageProps<"/projects/[projectId]/understanding">["params"];
}) {
  const { projectId } = await params;
  const project = await requireProject(projectId);
  const snapshot = await loadPrdWorkspaceAction(project.id);
  const documents = snapshot.documents;
  const runs = snapshot.runs;
  const approved = snapshot.requirements;
  const latest = runs[0];
  const brief = ensureProjectBrief({
    projectId: project.id,
    organizationName: getWorkspace().organization.name,
    projectName: project.name,
    projectDescription: project.description,
  });
  const briefSections = assembleProjectBrief({
    brief,
    evidence: collectBriefEvidence(project.id),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Catalog facts plus approved PRD knowledge for {project.name}.
        </p>
        <CapabilityBadge capability="prd" />
      </div>
      <ProjectBriefPanel
        projectId={project.id}
        brief={brief}
        sections={briefSections}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Identity</CardTitle>
            <CardDescription>From the workspace snapshot.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <Fact label="Name" value={project.name} />
            <Fact label="Slug" value={project.slug} mono />
            <Fact label="Created" value={formatDate(project.createdAt)} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Documents</CardTitle>
            <CardDescription>
              {documents.length === 0
                ? "No ingested PRDs yet."
                : `${documents.length} ingested document${documents.length === 1 ? "" : "s"}.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {documents.length === 0 ? (
              <EmptyState
                icon={<BookOpenIcon className="size-4" />}
                title="No documents"
                description="Ingest a PRD in the PRD workspace."
                className="min-h-32 py-6"
              />
            ) : (
              <ul className="space-y-2 text-sm">
                {documents.map((document) => (
                  <li key={document.id}>
                    <Link
                      href={projectPath(project.id, "prd")}
                      className="font-medium hover:underline"
                    >
                      {document.title}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Approved knowledge</CardTitle>
            <CardDescription>
              {approved.length} promoted requirement{approved.length === 1 ? "" : "s"}.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {latest ? (
              <p>
                Latest run is {latest.status.replaceAll("_", " ")} with{" "}
                {latest.blueprint.explicitCount} explicit and {latest.blueprint.inferredCount}{" "}
                inferred items.
              </p>
            ) : (
              <p>No extraction runs yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Fact({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div>
      <p className="text-xs tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className={mono ? "mt-1 font-mono text-xs" : "mt-1 font-medium"}>{value}</p>
    </div>
  );
}
