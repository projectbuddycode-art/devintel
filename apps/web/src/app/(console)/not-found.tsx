import { buttonVariants } from "@/components/ui/button";
import { PATHS } from "@/lib/routes";
import { cn } from "@/lib/utils";
import Link from "next/link";

export default function ConsoleNotFound() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
      <p className="text-xs font-medium tracking-wide text-primary uppercase">404</p>
      <h1 className="font-heading text-2xl font-semibold">Not found</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        This workspace route does not exist.
      </p>
      <Link href={PATHS.dashboard} className={cn(buttonVariants({ variant: "outline" }))}>
        Back to dashboard
      </Link>
    </div>
  );
}
