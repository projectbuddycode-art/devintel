import { PATHS } from "@/lib/routes";
import type { IntegrationState } from "@devintel/types";
import Link from "next/link";

export function IntegrationBanner({ integrations }: { integrations: IntegrationState }) {
  const missing: string[] = [];
  if (integrations.supabase === "unconfigured") {
    missing.push("Supabase");
  }
  if (integrations.github === "unconfigured") {
    missing.push("GitHub");
  }

  if (missing.length === 0) {
    return null;
  }

  return (
    <div className="mb-6 rounded-xl border border-primary/20 bg-accent/40 px-4 py-3 text-sm">
      <p className="font-medium text-foreground">Foundation is running in local shell mode.</p>
      <p className="mt-1 text-muted-foreground">
        {missing.join(" and ")} credentials are not configured. Copy{" "}
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">.env.example</code>{" "}
        to continue. Live queries, authentication, and GitHub access wait on those credentials.
      </p>
      {integrations.github === "unconfigured" ? (
        <p className="mt-2">
          <Link
            href={`${PATHS.settings}?tab=integrations`}
            className="font-medium text-primary hover:underline"
            data-testid="github-settings-link"
          >
            Open GitHub settings
          </Link>
          {" · "}
          Use Connect GitHub on this dashboard after App credentials are set, or analyze the bundled
          sample repository to populate scans without GitHub.
        </p>
      ) : (
        <p className="mt-2">
          <Link
            href={`${PATHS.settings}?tab=integrations`}
            className="font-medium text-primary hover:underline"
            data-testid="github-settings-link"
          >
            Connect GitHub
          </Link>
        </p>
      )}
    </div>
  );
}
