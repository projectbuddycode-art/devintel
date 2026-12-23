import { BrandLogo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { PATHS } from "@/lib/routes";
import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col bg-[radial-gradient(ellipse_at_top,var(--accent),transparent_55%)]">
      <header className="flex items-center justify-between px-4 py-4 md:px-8">
        <a href={PATHS.home} className="shrink-0 outline-none">
          <BrandLogo />
        </a>
        <ThemeToggle />
      </header>
      <main className="mx-auto flex w-full max-w-lg flex-1 items-center justify-center px-4 py-10">
        {children}
      </main>
    </div>
  );
}
