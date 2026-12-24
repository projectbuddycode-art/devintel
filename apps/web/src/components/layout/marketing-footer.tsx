import { BrandLogo } from "@/components/brand/logo";
import { PATHS } from "@/lib/routes";
import Link from "next/link";

export function MarketingFooter() {
  return (
    <footer className="border-t bg-card">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 md:flex-row md:items-center md:justify-between md:px-6">
        <BrandLogo />
        <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
          <Link href={PATHS.dashboard} className="hover:text-foreground">
            Workspace
          </Link>
          <Link href={PATHS.dashboard} className="hover:text-foreground">
            Workspace
          </Link>
          <Link href={PATHS.settings} className="hover:text-foreground">
            Settings
          </Link>
        </div>
        <p className="text-xs text-muted-foreground">
          Engineering intelligence for product and platform teams.
        </p>
      </div>
    </footer>
  );
}
