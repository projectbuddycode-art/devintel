import { PageHeader } from "@/components/layout/page-header";
import { SettingsWorkspace } from "@/components/settings/settings-workspace";
import { listOrganizationInstallations } from "@/lib/github-store";
import { getIntegrationState } from "@/lib/integrations";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { loadWorkspace } from "@/lib/workspace-load";
import { readGithubAppEnv } from "@devintel/github";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Settings",
};

export default function SettingsPage({
  searchParams,
}: PageProps<"/settings">) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <SettingsBody searchParams={searchParams} />
    </Suspense>
  );
}

async function SettingsBody({
  searchParams,
}: {
  searchParams: PageProps<"/settings">["searchParams"];
}) {
  await connection();
  const workspace = await loadWorkspace();
  const integrations = getIntegrationState();
  const githubEnv = readGithubAppEnv();
  const query = await searchParams;
  const githubParam = query.github;
  const tabParam = query.tab;
  const callbackStatus = typeof githubParam === "string" ? githubParam : null;
  const initialTab = tabParam === "integrations" ? "integrations" : "organization";

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Organization identity, membership, integrations, and appearance. Credentials are never rendered."
      />
      <SettingsWorkspace
        organization={workspace.organization}
        integrations={integrations}
        githubConfigured={githubEnv.configured}
        githubReason={githubEnv.configured ? null : githubEnv.reason}
        projects={workspace.projects.map((project) => ({ id: project.id, name: project.name }))}
        installations={listOrganizationInstallations(workspace.organization.id)}
        callbackStatus={callbackStatus}
        initialTab={initialTab}
      />
    </div>
  );
}
