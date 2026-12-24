import { AppShell } from "@/components/layout/app-shell";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { getIntegrationState } from "@/lib/integrations";
import { loadWorkspace } from "@/lib/workspace-load";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";

export default function ConsoleLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<BoundPageFallback />}>
      <ConsoleBound>{children}</ConsoleBound>
    </Suspense>
  );
}

async function ConsoleBound({ children }: { children: ReactNode }) {
  await connection();
  const workspace = await loadWorkspace();
  const integrations = getIntegrationState();
  return (
    <AppShell
      organizationName={workspace.organization.name}
      integrations={integrations}
    >
      {children}
    </AppShell>
  );
}
