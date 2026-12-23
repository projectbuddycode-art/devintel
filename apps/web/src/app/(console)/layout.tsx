import { AppShell } from "@/components/layout/app-shell";
import { BoundPageFallback } from "@/components/layout/bound-page";
import { getIntegrationState } from "@/lib/integrations";
import { isLocalAuthCookie, isLocalTestAuthEnabled, LOCAL_AUTH_COOKIE } from "@/lib/local-auth";
import { loadWorkspace } from "@/lib/workspace-load";
import { cookies } from "next/headers";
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
  const localSession = isLocalAuthCookie((await cookies()).get(LOCAL_AUTH_COOKIE)?.value);

  return (
    <AppShell
      organizationName={workspace.organization.name}
      integrations={integrations}
      canSignOut={integrations.supabase === "configured" || (isLocalTestAuthEnabled() && localSession)}
    >
      {children}
    </AppShell>
  );
}
