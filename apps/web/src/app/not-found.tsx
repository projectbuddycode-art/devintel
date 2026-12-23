import { buttonVariants } from "@/components/ui/button";
import { PATHS } from "@/lib/routes";
import { cn } from "@/lib/utils";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-xs font-medium tracking-wide text-primary uppercase">404</p>
      <h1 className="font-heading text-2xl font-semibold">Page not found</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        The route does not exist in DevIntel.
      </p>
      <Link href={PATHS.home} className={cn(buttonVariants())}>
        Back to home
      </Link>
    </div>
  );
}
