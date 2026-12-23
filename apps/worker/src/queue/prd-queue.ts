import { PRD_QUEUE_NAME, type PrdQueueJob } from "@devintel/prd";
import { Queue, Worker, type Job } from "bullmq";
import { asOrganizationId, asProjectId, type PrdProcessPayload } from "@devintel/types";
import { runPrdProcess, toPrdProcessJson } from "../jobs/prd-process";
import { markJobFailed, markJobSucceeded } from "../jobs/persist";
import { logger } from "../logger";
import { redisConnection } from "./redis";

export function createPrdQueue(redisUrl: string): Queue<PrdQueueJob> {
  return new Queue<PrdQueueJob>(PRD_QUEUE_NAME, {
    connection: redisConnection(redisUrl),
  });
}

export function createPrdWorker(redisUrl: string): Worker<PrdQueueJob> {
  return new Worker<PrdQueueJob>(
    PRD_QUEUE_NAME,
    async (job: Job<PrdQueueJob>) => {
      const payload: PrdProcessPayload = {
        organizationId: asOrganizationId(job.data.organizationId),
        projectId: asProjectId(job.data.projectId),
        documentId: job.data.documentId,
        documentVersionId: job.data.documentVersionId,
        extractionRunId: job.data.extractionRunId,
      };
      logger.info("worker.prd_process.start", {
        jobId: job.id ?? job.data.jobId,
        runId: payload.extractionRunId,
      });
      try {
        const result = await runPrdProcess(payload);
        await markJobSucceeded(job.data.jobId, toPrdProcessJson(result));
        logger.info("worker.prd_process.done", {
          jobId: job.id ?? job.data.jobId,
          status: result.status,
          itemCount: result.itemCount,
        });
        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown PRD job error";
        await markJobFailed(job.data.jobId, message);
        throw error;
      }
    },
    { connection: redisConnection(redisUrl) },
  );
}

export async function enqueuePrdJob(
  queue: Queue<PrdQueueJob>,
  data: PrdQueueJob,
): Promise<string> {
  const job = await queue.add("process", data, {
    jobId: data.jobId,
    removeOnComplete: 100,
    removeOnFail: 100,
  });
  return job.id ?? data.jobId;
}
