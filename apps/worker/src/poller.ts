import { createServiceClient, readServiceSupabaseEnv } from "@devintel/database";
import type { Queue } from "bullmq";
import type { AlignmentQueueJob } from "@devintel/alignment";
import type { CopilotQueueJob } from "@devintel/copilot";
import type { RepoQueueJob } from "@devintel/github";
import type { PrdQueueJob } from "@devintel/prd";
import type { WorkerConfig } from "./config";
import {
  handleJob,
  parseAlignmentRunPayload,
  parseCopilotTurnPayload,
  parsePrdProcessPayload,
  parseRepoSyncPayload,
} from "./jobs/registry";
import { logger } from "./logger";
import { enqueueAlignmentJob } from "./queue/alignment-queue";
import { enqueueCopilotJob } from "./queue/copilot-queue";
import { enqueuePrdJob } from "./queue/prd-queue";
import { enqueueRepoJob } from "./queue/repo-queue";
import { planJobRetry } from "./job-retry";
import type { ShutdownController } from "./shutdown";

export async function runWorkerLoop(
  config: WorkerConfig,
  shutdown: ShutdownController,
  env: NodeJS.ProcessEnv = process.env,
  prdQueue: Queue<PrdQueueJob> | null = null,
  repoQueue: Queue<RepoQueueJob> | null = null,
  alignmentQueue: Queue<AlignmentQueueJob> | null = null,
  copilotQueue: Queue<CopilotQueueJob> | null = null,
): Promise<void> {
  const supabaseEnv = readServiceSupabaseEnv(env);

  if (!supabaseEnv.configured) {
    logger.warn("worker.unconfigured", {
      reason: supabaseEnv.reason,
      workerId: config.workerId,
    });

    while (!shutdown.shouldStop()) {
      await Promise.race([
        shutdown.waitForStop(),
        sleep(config.pollIntervalMs),
      ]);
    }
    return;
  }

  const client = createServiceClient(env);
  logger.info("worker.started", {
    workerId: config.workerId,
    pollIntervalMs: config.pollIntervalMs,
    maxAttempts: config.maxAttempts,
    redis: Boolean(prdQueue),
  });

  while (!shutdown.shouldStop()) {
    try {
      await processOnce(client, config, prdQueue, repoQueue, alignmentQueue, copilotQueue);
    } catch (error) {
      logger.error("worker.poll_failed", {
        workerId: config.workerId,
        error: error instanceof Error ? error.message : "Unknown worker error",
      });
    }

    await Promise.race([
      shutdown.waitForStop(),
      sleep(config.pollIntervalMs),
    ]);
  }
}

async function processOnce(
  client: ReturnType<typeof createServiceClient>,
  config: WorkerConfig,
  prdQueue: Queue<PrdQueueJob> | null,
  repoQueue: Queue<RepoQueueJob> | null,
  alignmentQueue: Queue<AlignmentQueueJob> | null,
  copilotQueue: Queue<CopilotQueueJob> | null,
): Promise<void> {
  const { data, error } = await client
    .from("jobs")
    .select("id, kind, payload, attempts")
    .eq("status", "queued")
    .lte("available_at", new Date().toISOString())
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return;
  }

  const claimedAt = new Date().toISOString();
  const nextAttempts = (data.attempts ?? 0) + 1;
  const claim = await client
    .from("jobs")
    .update({
      status: "running",
      started_at: claimedAt,
      attempts: nextAttempts,
    })
    .eq("id", data.id)
    .eq("status", "queued")
    .select("id")
    .maybeSingle();

  if (claim.error) {
    throw new Error(claim.error.message);
  }

  if (!claim.data) {
    return;
  }

  try {
    if (data.kind === "prd.process" && prdQueue) {
      const payload = parsePrdProcessPayload(data.payload);
      await enqueuePrdJob(prdQueue, {
        jobId: data.id,
        extractionRunId: payload.extractionRunId,
        documentVersionId: payload.documentVersionId,
        organizationId: payload.organizationId,
        projectId: payload.projectId,
        documentId: payload.documentId,
      });
      logger.info("worker.job_enqueued", {
        workerId: config.workerId,
        jobId: data.id,
        kind: data.kind,
        attempts: nextAttempts,
      });
      return;
    }

    if (data.kind === "alignment.run" && alignmentQueue) {
      const payload = parseAlignmentRunPayload(data.payload);
      await enqueueAlignmentJob(alignmentQueue, {
        jobId: data.id,
        organizationId: payload.organizationId,
        projectId: payload.projectId,
        analysisRunId: payload.analysisRunId,
        trigger: payload.trigger,
      });
      logger.info("worker.job_enqueued", {
        workerId: config.workerId,
        jobId: data.id,
        kind: data.kind,
        attempts: nextAttempts,
      });
      return;
    }

    if (data.kind === "copilot.turn" && copilotQueue) {
      const payload = parseCopilotTurnPayload(data.payload);
      await enqueueCopilotJob(copilotQueue, {
        jobId: data.id,
        organizationId: payload.organizationId,
        projectId: payload.projectId,
        conversationId: payload.conversationId,
        userMessageId: payload.userMessageId,
      });
      logger.info("worker.job_enqueued", {
        workerId: config.workerId,
        jobId: data.id,
        kind: data.kind,
        attempts: nextAttempts,
      });
      return;
    }

    if (data.kind === "repo.sync" && repoQueue) {
      const payload = parseRepoSyncPayload(data.payload);
      await enqueueRepoJob(repoQueue, {
        jobId: data.id,
        organizationId: payload.organizationId,
        projectId: payload.projectId,
        repositoryId: payload.repositoryId,
        analysisRunId: payload.analysisRunId,
        trigger: payload.trigger,
        ...(payload.commitSha ? { commitSha: payload.commitSha } : {}),
      });
      logger.info("worker.job_enqueued", {
        workerId: config.workerId,
        jobId: data.id,
        kind: data.kind,
        attempts: nextAttempts,
      });
      return;
    }

    const handled = await handleJob(data.kind, config.workerId, data.payload);
    const completedAt = new Date().toISOString();
    const complete = await client
      .from("jobs")
      .update({
        status: "succeeded",
        result: handled.result,
        completed_at: completedAt,
        error: null,
      })
      .eq("id", data.id);

    if (complete.error) {
      throw new Error(complete.error.message);
    }

    logger.info("worker.job_succeeded", {
      workerId: config.workerId,
      jobId: data.id,
      kind: data.kind,
      attempts: nextAttempts,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown job error";
    const plan = planJobRetry(nextAttempts, config.maxAttempts);
    if (plan.outcome === "retry") {
      const retry = await client
        .from("jobs")
        .update({
          status: "queued",
          error: message,
          started_at: null,
          completed_at: null,
          available_at: new Date(Date.now() + plan.delayMs).toISOString(),
        })
        .eq("id", data.id);

      if (retry.error) {
        throw new Error(retry.error.message);
      }

      logger.warn("worker.job_retry", {
        workerId: config.workerId,
        jobId: data.id,
        kind: data.kind,
        attempts: nextAttempts,
        delayMs: plan.delayMs,
        error: message,
      });
      return;
    }

    const failed = await client
      .from("jobs")
      .update({
        status: "failed",
        error: message,
        completed_at: new Date().toISOString(),
      })
      .eq("id", data.id);

    if (failed.error) {
      throw new Error(failed.error.message);
    }

    logger.error("worker.job_failed", {
      workerId: config.workerId,
      jobId: data.id,
      kind: data.kind,
      attempts: nextAttempts,
      error: message,
    });
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
