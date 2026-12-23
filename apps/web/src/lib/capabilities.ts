import { readPublicSupabaseEnv } from "@devintel/database";

export const CAPABILITY_STATES = ["live", "interface"] as const;

export type CapabilityState = (typeof CAPABILITY_STATES)[number];

export const CAPABILITY_IDS = [
  "catalog",
  "auth",
  "onboarding",
  "prd",
  "requirements",
  "repository",
  "health",
  "architecture",
  "analysis",
  "copilot",
  "jobs",
] as const;

export type CapabilityId = (typeof CAPABILITY_IDS)[number];

export type Capability = {
  id: CapabilityId;
  label: string;
  state: CapabilityState;
  summary: string;
};

export const CAPABILITIES: Record<CapabilityId, Capability> = {
  catalog: {
    id: "catalog",
    label: "Workspace catalog",
    state: "live",
    summary: "Organizations and projects persist locally, or in Supabase when Auth is configured.",
  },
  auth: {
    id: "auth",
    label: "Authentication",
    state: "interface",
    summary: "Sign-in screens are ready. Supabase Auth is used when public keys are configured.",
  },
  onboarding: {
    id: "onboarding",
    label: "Onboarding",
    state: "live",
    summary: "Organization name and slug are written to the workspace catalog.",
  },
  prd: {
    id: "prd",
    label: "PRD processing",
    state: "live",
    summary: "Upload, extract, review, and approve PRD knowledge. Inferred items stay proposed until approval.",
  },
  requirements: {
    id: "requirements",
    label: "Requirements",
    state: "live",
    summary: "Approved requirements from PRD reviews. Proposed items are not shown here.",
  },
  repository: {
    id: "repository",
    label: "Repositories",
    state: "live",
    summary: "GitHub App install, webhook sync, and deterministic repository indexing.",
  },
  health: {
    id: "health",
    label: "Software health",
    state: "live",
    summary: "Static security, quality, and API findings with verified remediations. No composite score is invented.",
  },
  architecture: {
    id: "architecture",
    label: "Architecture",
    state: "live",
    summary: "Indexed files and endpoints from repository analysis. Empty projects stay empty.",
  },
  analysis: {
    id: "analysis",
    label: "Repository analysis",
    state: "live",
    summary: "Deterministic requirement-to-code alignment with documented scores. AI notes do not replace status.",
  },
  copilot: {
    id: "copilot",
    label: "AI Copilot",
    state: "live",
    summary: "Project-scoped conversations with citations, proposals, and provider-bound replies. Approved requirements do not change automatically.",
  },
  jobs: {
    id: "jobs",
    label: "Worker jobs",
    state: "live",
    summary: "The worker polls jobs with retries and backoff when Supabase is connected. Health pings fail closed when it is not.",
  },
};

export function getCapability(id: CapabilityId): Capability {
  const base = CAPABILITIES[id];
  if (id === "auth") {
    const configured = readPublicSupabaseEnv().configured;
    return {
      ...base,
      state: configured ? "live" : "interface",
      summary: configured
        ? "Supabase Auth signs users in and protects console routes."
        : "Sign-in screens are ready. Supabase Auth is used when public keys are configured.",
    };
  }
  return base;
}

export function capabilityBadgeLabel(capability: Capability): string {
  return capability.state === "live" ? capability.label : `Awaiting · ${capability.label}`;
}
