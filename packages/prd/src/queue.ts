export const PRD_QUEUE_NAME = "prd-process";

export type PrdQueueJob = {
  jobId: string;
  extractionRunId: string;
  documentVersionId: string;
  organizationId: string;
  projectId: string;
  documentId: string;
};
