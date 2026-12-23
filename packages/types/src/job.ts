import type { JobId, OrganizationId, ProjectId } from "./ids";

export const JOB_KINDS = [
  "health.ping",
  "prd.process",
  "repo.sync",
  "alignment.run",
  "copilot.turn",
  "health.scan",
  "health.remediate",
  "health.verify",
  "health.apply",
] as const;
export const JOB_STATUSES = [
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
] as const;

export type JobKind = (typeof JOB_KINDS)[number];
export type JobStatus = (typeof JOB_STATUSES)[number];

export type Job<TPayload = Record<string, never>, TResult = Record<string, never>> = {
  id: JobId;
  organizationId: OrganizationId;
  projectId: ProjectId | null;
  kind: JobKind;
  status: JobStatus;
  payload: TPayload;
  result: TResult | null;
  error: string | null;
  attempts: number;
  availableAt: string;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type HealthPingPayload = {
  source: "worker" | "manual";
};

export type HealthPingResult = {
  ok: true;
  workerId: string;
  checkedAt: string;
};

export type PrdProcessPayload = {
  organizationId: OrganizationId;
  projectId: ProjectId;
  documentId: string;
  documentVersionId: string;
  extractionRunId: string;
};

export type PrdProcessResult = {
  extractionRunId: string;
  status: "awaiting_review" | "skipped_duplicate" | "failed";
  itemCount: number;
  duplicate: boolean;
};

export type RepoSyncPayload = {
  organizationId: OrganizationId;
  projectId: ProjectId;
  repositoryId: string;
  analysisRunId: string;
  commitSha?: string;
  trigger: "manual" | "webhook" | "schedule";
};

export type RepoSyncResult = {
  analysisRunId: string;
  status: "succeeded" | "skipped_duplicate" | "failed";
  fileCount: number;
  evidenceCount: number;
  duplicate: boolean;
  commitSha: string | null;
};

export type AlignmentRunPayload = {
  organizationId: OrganizationId;
  projectId: ProjectId;
  analysisRunId: string;
  trigger: "manual" | "webhook" | "schedule";
};

export type AlignmentRunResult = {
  analysisRunId: string;
  status: "succeeded" | "failed";
  findingCount: number;
  productAlignment: number | null;
  engineeringHealth: number | null;
};

export type CopilotTurnPayload = {
  organizationId: OrganizationId;
  projectId: ProjectId;
  conversationId: string;
  userMessageId: string;
  trigger: "manual";
};

export type CopilotTurnResult = {
  conversationId: string;
  assistantMessageId: string | null;
  status: "succeeded" | "failed";
  provider: string;
  proposalId: string | null;
};

export type HealthScanPayload = {
  organizationId: OrganizationId;
  projectId: ProjectId;
  repositoryId: string;
  analysisRunId: string;
  trigger: "manual" | "webhook" | "schedule";
};

export type HealthScanResult = {
  analysisRunId: string;
  status: "succeeded" | "failed";
  findingCount: number;
  commitSha: string | null;
};

export type HealthRemediatePayload = {
  organizationId: OrganizationId;
  projectId: ProjectId;
  findingId: string;
};

export type HealthVerifyPayload = {
  organizationId: OrganizationId;
  projectId: ProjectId;
  findingId: string;
  patchId: string;
};

export type HealthApplyPayload = {
  organizationId: OrganizationId;
  projectId: ProjectId;
  findingId: string;
  approvalId: string;
};

export function isJobKind(value: string): value is JobKind {
  return (JOB_KINDS as readonly string[]).includes(value);
}

export function isJobStatus(value: string): value is JobStatus {
  return (JOB_STATUSES as readonly string[]).includes(value);
}
