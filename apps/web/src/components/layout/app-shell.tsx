import { AppSidebar } from "@/components/layout/sidebar";
import { TopNav } from "@/components/layout/top-nav";
import { Skeleton } from "@/components/ui/skeleton";
import type { IntegrationState } from "@devintel/types";
import { Suspense, type ReactNode } from "react";

type AppShellProps = {
  organizationName: string;
  integrations: IntegrationState;
  canSignOut: boolean;
  children: ReactNode;
};

export function AppShell({
  organizationName,
  integrations,
  canSignOut,
  children,
}: AppShellProps) {
  return (
    <div className="flex min-h-full bg-background">
      <aside className="hidden w-64 shrink-0 border-r border-sidebar-border lg:block">
        <div className="sticky top-0 h-dvh">
          <Suspense fallback={<SidebarFallback />}>
            <AppSidebar organizationName={organizationName} />
          </Suspense>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <TopNav
          organizationName={organizationName}
          integrations={integrations}
          canSignOut={canSignOut}
        />
        <main className="flex-1 px-4 py-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}

function SidebarFallback() {
  return (
    <div className="flex h-full flex-col gap-3 bg-sidebar p-4">
      <Skeleton className="h-8 w-32" />
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-8 w-full" />
    </div>
  );
}
