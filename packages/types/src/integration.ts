export type IntegrationStatus = "unconfigured" | "configured";

export type IntegrationState = {
  supabase: IntegrationStatus;
  github: IntegrationStatus;
  redis: IntegrationStatus;
  aiGateway: IntegrationStatus;
};

export function integrationStatus(isConfigured: boolean): IntegrationStatus {
  return isConfigured ? "configured" : "unconfigured";
}
