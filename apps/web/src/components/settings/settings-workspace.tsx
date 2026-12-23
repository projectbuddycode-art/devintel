"use client";

import { GithubConnectPanel, type GithubConnectProject } from "@/components/github/github-connect-panel";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { DataTable } from "@/components/workspace/data-table";
import { EmptyState } from "@/components/states/empty-state";
import { formatDate } from "@/lib/format";
import type { StoredInstallation } from "@/lib/github-store";
import type { Organization } from "@devintel/types";
import type { IntegrationState } from "@devintel/types";
import { UsersIcon } from "lucide-react";

type SettingsWorkspaceProps = {
  organization: Organization;
  integrations: IntegrationState;
  githubConfigured: boolean;
  githubReason: string | null;
  projects: GithubConnectProject[];
  installations: StoredInstallation[];
  callbackStatus: string | null;
  initialTab: "organization" | "integrations";
};

export function SettingsWorkspace({
  organization,
  integrations,
  githubConfigured,
  githubReason,
  projects,
  installations,
  callbackStatus,
  initialTab,
}: SettingsWorkspaceProps) {
  return (
    <Tabs defaultValue={initialTab}>
      <TabsList variant="line" className="mb-6 w-full justify-start overflow-x-auto">
        <TabsTrigger value="organization">Organization</TabsTrigger>
        <TabsTrigger value="members">Members</TabsTrigger>
        <TabsTrigger value="integrations">Integrations</TabsTrigger>
        <TabsTrigger value="preferences">Preferences</TabsTrigger>
      </TabsList>

      <TabsContent value="organization" className="space-y-4">
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardTitle>Organization</CardTitle>
                <CardDescription>Catalog identity for the current workspace snapshot.</CardDescription>
              </div>
              <CapabilityBadge capability="catalog" />
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" value={organization.name} />
            <Field label="Slug" value={organization.slug} mono />
            <Field label="Created" value={formatDate(organization.createdAt)} />
            <Field label="Updated" value={formatDate(organization.updatedAt)} />
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="members">
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardTitle>Members</CardTitle>
                <CardDescription>
                  Memberships exist in Postgres. This console lists them after a signed-in session loads the catalog.
                </CardDescription>
              </div>
              <CapabilityBadge capability="auth" />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <DataTable<{ name: string; role: string }>
              columns={[
                { id: "name", header: "Name", cell: (row) => row.name },
                { id: "role", header: "Role", cell: (row) => row.role },
              ]}
              rows={[]}
              rowKey={(row) => row.name}
              emptyTitle="No members loaded"
              emptyDescription="Role-based access is enforced in the database. Membership rows appear here after Auth is configured and a session exists."
              emptyIcon={<UsersIcon className="size-4" />}
            />
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="integrations" className="space-y-4">
        <GithubConnectPanel
          githubConfigured={githubConfigured}
          githubReason={githubReason}
          projects={projects}
          installations={installations}
          callbackStatus={callbackStatus}
        />
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Supabase</CardTitle>
              <CardDescription>Database, auth, and job storage for the web app and worker.</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">Public environment</p>
              <Badge variant={integrations.supabase === "configured" ? "secondary" : "outline"}>
                {integrations.supabase}
              </Badge>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>GitHub App credentials</CardTitle>
              <CardDescription>
                Server environment only. Webhooks are signature-verified. Contents and metadata stay
                read-only until a remediation is approved.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">App ID, private key, webhook secret</p>
              <Badge variant={integrations.github === "configured" ? "secondary" : "outline"}>
                {integrations.github}
              </Badge>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Redis / BullMQ</CardTitle>
              <CardDescription>
                Asynchronous PRD jobs. Local shell processes documents in-process when Redis is unset.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">REDIS_URL</p>
              <Badge variant={integrations.redis === "configured" ? "secondary" : "outline"}>
                {integrations.redis}
              </Badge>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>AI providers</CardTitle>
              <CardDescription>
                OpenAI, Anthropic, Gemini, or an OpenAI-compatible gateway. Set AI_PROVIDER when more
                than one key exists. Providers are never switched silently.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">AI_PROVIDER / gateway / vendor API keys</p>
              <Badge variant={integrations.aiGateway === "configured" ? "secondary" : "outline"}>
                {integrations.aiGateway}
              </Badge>
            </CardContent>
          </Card>
        </div>
      </TabsContent>

      <TabsContent value="preferences">
        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>Theme is stored in the browser. No account preference API exists yet.</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Color mode</p>
            <ThemeToggle />
          </CardContent>
        </Card>
        <Card className="mt-4">
          <EmptyState
            title="No notification preferences"
            description="Email and digest settings will appear when account persistence is connected."
            className="min-h-40"
          />
        </Card>
      </TabsContent>
    </Tabs>
  );
}

function Field({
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
      <p className={mono ? "mt-1 font-mono text-sm" : "mt-1 text-sm font-medium"}>{value}</p>
    </div>
  );
}
