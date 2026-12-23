export const ALIGNMENT_QUEUE_NAME = "alignment-run";

export type AlignmentQueueJob = {
  jobId: string;
  organizationId: string;
  projectId: string;
  analysisRunId: string;
  trigger: "manual" | "webhook" | "schedule";
};
