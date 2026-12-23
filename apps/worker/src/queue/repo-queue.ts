import { REPO_QUEUE_NAME, type RepoQueueJob } from "@devintel/github";
import { Queue, Worker, type Job } from "bullmq";
import { asOrganizationId, asProjectId, type RepoSyncPayload } from "@devintel/types";
import { runRepoSync, toRepoSyncJson } from "../jobs/repo-sync";
import { markJobFailed, markJobSucceeded } from "../jobs/persist";
import { logger } from "../logger";
import { redisConnection } from "./redis";

export function createRepoQueue(redisUrl: string): Queue<RepoQueueJob> {
  return new Queue<RepoQueueJob>(REPO_QUEUE_NAME, {
    connection: redisConnection(redisUrl),
  });
}

export function createRepoWorker(redisUrl: string): Worker<RepoQueueJob> {
  return new Worker<RepoQueueJob>(
    REPO_QUEUE_NAME,
    async (job: Job<RepoQueueJob>) => {
      const payload: RepoSyncPayload = {
        organizationId: asOrganizationId(job.data.organizationId),
        projectId: asProjectId(job.data.projectId),
        repositoryId: job.data.repositoryId,
        analysisRunId: job.data.analysisRunId,
        trigger: job.data.trigger,
        ...(job.data.commitSha ? { commitSha: job.data.commitSha } : {}),
      };
      logger.info("worker.repo_sync.start", {
        jobId: job.id ?? job.data.jobId,
        repositoryId: payload.repositoryId,
      });
      try {
        const result = await runRepoSync(payload);
        await markJobSucceeded(job.data.jobId, toRepoSyncJson(result));
        logger.info("worker.repo_sync.done", {
          jobId: job.id ?? job.data.jobId,
          status: result.status,
          fileCount: result.fileCount,
        });
        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown repository sync error";
        await markJobFailed(job.data.jobId, message);
        throw error;
      }
    },
    { connection: redisConnection(redisUrl) },
  );
}

export async function enqueueRepoJob(
  queue: Queue<RepoQueueJob>,
  data: RepoQueueJob,
): Promise<string> {
  const job = await queue.add("sync", data, {
    jobId: data.jobId,
    removeOnComplete: 100,
    removeOnFail: 100,
  });
  return job.id ?? data.jobId;
}
