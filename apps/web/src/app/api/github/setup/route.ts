import { readGithubAppEnv } from "@devintel/github";
import { completeGithubAppSetup } from "@/lib/github-install";
import { loadWorkspace } from "@/lib/workspace-load";

export async function GET(request: Request): Promise<Response> {
  const env = readGithubAppEnv();
  const url = new URL(request.url);
  const origin = url.origin;

  if (!env.configured) {
    return Response.redirect(`${origin}/settings?github=unconfigured`);
  }

  const workspace = await loadWorkspace();
  const result = await completeGithubAppSetup({
    origin,
    stateValue: url.searchParams.get("state"),
    installationId: url.searchParams.get("installation_id"),
    setupAction: url.searchParams.get("setup_action"),
    env: env.value,
    workspace,
  });
  return Response.redirect(result.location);
}
