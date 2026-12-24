import { BrandLogo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { PATHS } from "@/lib/routes";
import { cn } from "@/lib/utils";
import Link from "next/link";

export function MarketingHeader() {
  return (
    <header className="sticky top-0 z-20 max-w-full overflow-hidden border-b bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4 md:px-6">
        <Link href={PATHS.home} className="shrink-0 outline-none">
          <BrandLogo />
        </Link>
        <nav className="hidden flex-1 items-center justify-center gap-6 text-sm text-muted-foreground lg:flex">
          <Link href="/#platform" className="hover:text-foreground">Platform</Link>
          <Link href="/#how-it-works" className="hover:text-foreground">How it works</Link>
          <Link href="/#capabilities" className="hover:text-foreground">Capabilities</Link>
          <Link href="/#security" className="hover:text-foreground">Security</Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <Link
            href={PATHS.dashboard}
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
          >
            Open workspace
          </Link>
          <Link href={PATHS.demo} className={cn(buttonVariants({ size: "sm" }), "hidden sm:inline-flex")}>
            Book a demo
          </Link>
        </div>
      </div>
    </header>
  );
}
