import { CopilotWorkspace } from "@/components/copilot/copilot-workspace";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { loadCopilotWorkspaceAction } from "@/lib/copilot-actions";
import { getIntegrationState } from "@/lib/integrations";
import { requireProject } from "@/lib/project-page";
import { getProjectStaticParams } from "@/lib/workspace";
import { readAiClientEnv } from "@devintel/ai";
import type { Metadata } from "next";
import { Suspense } from "react";

export function generateStaticParams() {
  return getProjectStaticParams();
}

export const metadata: Metadata = {
  title: "Copilot",
};

export default function ProjectCopilotPage({
  params,
}: PageProps<"/projects/[projectId]/copilot">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ProjectCopilotBody params={params} />
    </Suspense>
  );
}

async function ProjectCopilotBody({
  params,
}: {
  params: PageProps<"/projects/[projectId]/copilot">["params"];
}) {
  const { projectId } = await params;
  const project = await requireProject(projectId);
  const snapshot = await loadCopilotWorkspaceAction(project.id);
  const ai = readAiClientEnv();
  const integrations = getIntegrationState();

  return (
    <CopilotWorkspace
      projectId={project.id}
      projectName={project.name}
      initial={snapshot}
      aiConfigured={integrations.aiGateway === "configured"}
      providerLabel={
        ai.configured ? `Provider ${ai.value.provider}` : "Deterministic retrieval"
      }
    />
  );
}
