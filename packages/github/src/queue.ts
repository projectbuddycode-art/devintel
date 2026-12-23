export const REPO_QUEUE_NAME = "repo-sync";

export type RepoQueueJob = {
  jobId: string;
  organizationId: string;
  projectId: string;
  repositoryId: string;
  analysisRunId: string;
  trigger: "manual" | "webhook" | "schedule";
  commitSha?: string;
};
