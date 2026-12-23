"use client";

import { BrandLogo } from "@/components/brand/logo";
import { APP_NAV_GROUPS, isNavActive } from "@/components/layout/nav-items";
import { PATHS } from "@/lib/routes";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";

type AppSidebarProps = {
  organizationName: string;
  onNavigate?: () => void;
};

export function AppSidebar({ organizationName, onNavigate }: AppSidebarProps) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-14 items-center border-b border-sidebar-border px-4">
        <Link href={PATHS.dashboard} onClick={onNavigate} className="outline-none">
          <BrandLogo />
        </Link>
      </div>
      <nav className="flex flex-1 flex-col gap-6 overflow-y-auto p-3">
        {APP_NAV_GROUPS.map((group) => (
          <div key={group.id} className="flex flex-col gap-1">
            <p className="px-2.5 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              {group.label}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground/80 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
                  )}
                >
                  <Icon className="size-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="border-t border-sidebar-border p-4">
        <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          Current workspace
        </p>
        <p className="mt-1 truncate text-sm font-medium">{organizationName}</p>
      </div>
    </div>
  );
}
