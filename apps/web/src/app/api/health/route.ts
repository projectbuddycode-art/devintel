import { getIntegrationState } from "@/lib/integrations";

export async function GET(): Promise<Response> {
  const integrations = getIntegrationState();
  return Response.json({
    ok: true,
    service: "devintel-web",
    time: new Date().toISOString(),
    integrations: {
      supabase: integrations.supabase,
      github: integrations.github,
      redis: integrations.redis,
      ai: integrations.aiGateway,
    },
  });
}
