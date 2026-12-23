import { ALIGNMENT_QUEUE_NAME, type AlignmentQueueJob } from "@devintel/alignment";
import { Queue, Worker, type Job } from "bullmq";
import { asOrganizationId, asProjectId, type AlignmentRunPayload } from "@devintel/types";
import { runAlignmentJob, toAlignmentJson } from "../jobs/alignment-run";
import { markJobFailed, markJobSucceeded } from "../jobs/persist";
import { logger } from "../logger";
import { redisConnection } from "./redis";

export function createAlignmentQueue(redisUrl: string): Queue<AlignmentQueueJob> {
  return new Queue<AlignmentQueueJob>(ALIGNMENT_QUEUE_NAME, {
    connection: redisConnection(redisUrl),
  });
}

export function createAlignmentWorker(redisUrl: string): Worker<AlignmentQueueJob> {
  return new Worker<AlignmentQueueJob>(
    ALIGNMENT_QUEUE_NAME,
    async (job: Job<AlignmentQueueJob>) => {
      const payload: AlignmentRunPayload = {
        organizationId: asOrganizationId(job.data.organizationId),
        projectId: asProjectId(job.data.projectId),
        analysisRunId: job.data.analysisRunId,
        trigger: job.data.trigger,
      };
      logger.info("worker.alignment.start", {
        jobId: job.id ?? job.data.jobId,
        analysisRunId: payload.analysisRunId,
      });
      try {
        const result = await runAlignmentJob(payload);
        await markJobSucceeded(job.data.jobId, toAlignmentJson(result));
        logger.info("worker.alignment.done", {
          jobId: job.id ?? job.data.jobId,
          findingCount: result.findingCount,
        });
        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown alignment error";
        await markJobFailed(job.data.jobId, message);
        throw error;
      }
    },
    { connection: redisConnection(redisUrl) },
  );
}

export async function enqueueAlignmentJob(
  queue: Queue<AlignmentQueueJob>,
  data: AlignmentQueueJob,
): Promise<string> {
  const job = await queue.add("run", data, {
    jobId: data.jobId,
    removeOnComplete: 100,
    removeOnFail: 100,
  });
  return job.id ?? data.jobId;
}
