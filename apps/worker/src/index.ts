import { readWorkerConfig } from "./config";
import { logger } from "./logger";
import { runWorkerLoop } from "./poller";
import { createAlignmentQueue, createAlignmentWorker } from "./queue/alignment-queue";
import { createCopilotQueue, createCopilotWorker } from "./queue/copilot-queue";
import { createPrdQueue, createPrdWorker } from "./queue/prd-queue";
import { createRepoQueue, createRepoWorker } from "./queue/repo-queue";
import { createShutdownController } from "./shutdown";

async function main(): Promise<void> {
  const config = readWorkerConfig();
  const shutdown = createShutdownController();
  const prdQueue = config.redisUrl ? createPrdQueue(config.redisUrl) : null;
  const prdWorker = config.redisUrl ? createPrdWorker(config.redisUrl) : null;
  const repoQueue = config.redisUrl ? createRepoQueue(config.redisUrl) : null;
  const repoWorker = config.redisUrl ? createRepoWorker(config.redisUrl) : null;
  const alignmentQueue = config.redisUrl ? createAlignmentQueue(config.redisUrl) : null;
  const alignmentWorker = config.redisUrl ? createAlignmentWorker(config.redisUrl) : null;
  const copilotQueue = config.redisUrl ? createCopilotQueue(config.redisUrl) : null;
  const copilotWorker = config.redisUrl ? createCopilotWorker(config.redisUrl) : null;

  logger.info("worker.boot", {
    workerId: config.workerId,
    redis: Boolean(config.redisUrl),
  });

  await runWorkerLoop(config, shutdown, process.env, prdQueue, repoQueue, alignmentQueue, copilotQueue);

  if (prdWorker) {
    await prdWorker.close();
  }
  if (prdQueue) {
    await prdQueue.close();
  }
  if (repoWorker) {
    await repoWorker.close();
  }
  if (repoQueue) {
    await repoQueue.close();
  }
  if (alignmentWorker) {
    await alignmentWorker.close();
  }
  if (alignmentQueue) {
    await alignmentQueue.close();
  }
  if (copilotWorker) {
    await copilotWorker.close();
  }
  if (copilotQueue) {
    await copilotQueue.close();
  }

  logger.info("worker.stopped", { workerId: config.workerId });
}

main().catch((error: unknown) => {
  logger.error("worker.fatal", {
    error: error instanceof Error ? error.message : "Unknown fatal error",
  });
  process.exitCode = 1;
});
