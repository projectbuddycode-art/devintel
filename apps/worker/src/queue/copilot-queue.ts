import { COPILOT_QUEUE_NAME, type CopilotQueueJob } from "@devintel/copilot";
import { Queue, Worker, type Job } from "bullmq";
import { asOrganizationId, asProjectId, type CopilotTurnPayload } from "@devintel/types";
import { runCopilotTurn, toCopilotJson } from "../jobs/copilot-turn";
import { markJobFailed, markJobSucceeded } from "../jobs/persist";
import { logger } from "../logger";
import { redisConnection } from "./redis";

export function createCopilotQueue(redisUrl: string): Queue<CopilotQueueJob> {
  return new Queue<CopilotQueueJob>(COPILOT_QUEUE_NAME, {
    connection: redisConnection(redisUrl),
  });
}

export function createCopilotWorker(redisUrl: string): Worker<CopilotQueueJob> {
  return new Worker<CopilotQueueJob>(
    COPILOT_QUEUE_NAME,
    async (job: Job<CopilotQueueJob>) => {
      const payload: CopilotTurnPayload = {
        organizationId: asOrganizationId(job.data.organizationId),
        projectId: asProjectId(job.data.projectId),
        conversationId: job.data.conversationId,
        userMessageId: job.data.userMessageId,
        trigger: "manual",
      };
      logger.info("worker.copilot.start", {
        jobId: job.id ?? job.data.jobId,
        conversationId: payload.conversationId,
      });
      try {
        const result = await runCopilotTurn(payload);
        await markJobSucceeded(job.data.jobId, toCopilotJson(result));
        logger.info("worker.copilot.done", {
          jobId: job.id ?? job.data.jobId,
          status: result.status,
        });
        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown copilot error";
        await markJobFailed(job.data.jobId, message);
        throw error;
      }
    },
    { connection: redisConnection(redisUrl) },
  );
}

export async function enqueueCopilotJob(
  queue: Queue<CopilotQueueJob>,
  data: CopilotQueueJob,
): Promise<string> {
  const job = await queue.add("turn", data, {
    jobId: data.jobId,
    removeOnComplete: 100,
    removeOnFail: 100,
  });
  return job.id ?? data.jobId;
}
