"use client";

import { AppSidebar } from "@/components/layout/sidebar";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { signOut } from "@/lib/auth-actions";
import { PATHS } from "@/lib/routes";
import type { IntegrationState } from "@devintel/types";
import { MenuIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type TopNavProps = {
  organizationName: string;
  integrations: IntegrationState;
  canSignOut: boolean;
};

export function TopNav({ organizationName, integrations, canSignOut }: TopNavProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();
  const supabaseReady = integrations.supabase === "configured";

  function handleSearch(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const nextQuery = query.trim();
    const href = nextQuery
      ? `${PATHS.projects}?q=${encodeURIComponent(nextQuery)}`
      : PATHS.projects;
    router.push(href);
  }

  return (
    <header className="flex h-14 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur-md">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              aria-label="Open navigation"
            />
          }
        >
          <MenuIcon className="size-4" />
        </SheetTrigger>
        <SheetContent side="left" className="w-72 p-0" showCloseButton={false}>
          <SheetHeader className="sr-only">
            <SheetTitle>Navigation</SheetTitle>
            <SheetDescription>DevIntel workspace navigation</SheetDescription>
          </SheetHeader>
          <AppSidebar
            organizationName={organizationName}
            onNavigate={() => setOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <form onSubmit={handleSearch} className="hidden min-w-0 flex-1 md:block">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search projects"
          aria-label="Search projects"
          className="max-w-md bg-muted/40"
        />
      </form>

      <div className="ml-auto flex items-center gap-2">
        <Badge variant={supabaseReady ? "secondary" : "outline"}>
          {supabaseReady ? "Supabase connected" : "Local shell"}
        </Badge>
        <ThemeToggle />
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="outline"
                size="sm"
                className="font-medium"
                data-testid="account-menu"
              />
            }
          >
            Account
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Workspace</DropdownMenuLabel>
              <DropdownMenuItem disabled>{organizationName}</DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            {canSignOut ? (
              <DropdownMenuItem
                data-testid="sign-out"
                onClick={() => {
                  void signOut().then((result) => {
                    if (result.ok) {
                      router.push(PATHS.login);
                    }
                  });
                }}
              >
                Sign out
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem render={<Link href={PATHS.login} />}>Sign in</DropdownMenuItem>
            )}
            <DropdownMenuItem render={<Link href={PATHS.settings} />}>
              Settings
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
