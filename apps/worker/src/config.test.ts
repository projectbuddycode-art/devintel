import { describe, expect, it } from "vitest";
import { readWorkerConfig } from "./config";
import { handleJob } from "./jobs/registry";
import { runAlignmentJob } from "./jobs/alignment-run";
import { runCopilotTurn } from "./jobs/copilot-turn";
import { runPrdProcess } from "./jobs/prd-process";
import { runRepoSync } from "./jobs/repo-sync";
import { asOrganizationId, asProjectId } from "@devintel/types";
import { redisConnection } from "./queue/redis";

describe("readWorkerConfig", () => {
  it("uses defaults when env is empty", () => {
    expect(readWorkerConfig({})).toEqual({
      workerId: "devintel-worker",
      pollIntervalMs: 5000,
      maxAttempts: 5,
      redisUrl: null,
    });
  });

  it("parses overrides", () => {
    expect(
      readWorkerConfig({
        WORKER_ID: "edge-1",
        WORKER_POLL_INTERVAL_MS: "2500",
        WORKER_MAX_ATTEMPTS: "8",
        REDIS_URL: "redis://localhost:6379",
      }),
    ).toEqual({
      workerId: "edge-1",
      pollIntervalMs: 2500,
      maxAttempts: 8,
      redisUrl: "redis://localhost:6379",
    });
  });
});

describe("handleJob", () => {
  it("rejects unknown job kinds", async () => {
    await expect(handleJob("analysis.run", "worker-1", {})).rejects.toThrow(/Unsupported job kind/);
  });

  it("requires a complete prd.process payload", async () => {
    await expect(handleJob("prd.process", "worker-1", {})).rejects.toThrow(/incomplete/);
  });

  it("requires a complete repo.sync payload", async () => {
    await expect(handleJob("repo.sync", "worker-1", {})).rejects.toThrow(/incomplete/);
  });

  it("requires a complete alignment.run payload", async () => {
    await expect(handleJob("alignment.run", "worker-1", {})).rejects.toThrow(/incomplete/);
  });

  it("requires a complete copilot.turn payload", async () => {
    await expect(handleJob("copilot.turn", "worker-1", {})).rejects.toThrow(/incomplete/);
  });

  it("handles health.ping", async () => {
    const result = await handleJob("health.ping", "worker-1", { source: "worker" });
    expect(result.ok).toBe(true);
  });
});

describe("runPrdProcess", () => {
  it("fails closed when Supabase is unconfigured", async () => {
    const result = await runPrdProcess(
      {
        organizationId: asOrganizationId("0e7a1d10-4c2b-4d8a-9f11-7d3c8b2a1e90"),
        projectId: asProjectId("11111111-1111-4111-8111-111111111111"),
        documentId: "doc-1",
        documentVersionId: "ver-1",
        extractionRunId: "run-1",
      },
      {},
    );
    expect(result.status).toBe("failed");
    expect(result.itemCount).toBe(0);
  });
});

describe("runRepoSync", () => {
  it("fails closed when Supabase and GitHub App are unconfigured", async () => {
    const result = await runRepoSync(
      {
        organizationId: asOrganizationId("0e7a1d10-4c2b-4d8a-9f11-7d3c8b2a1e90"),
        projectId: asProjectId("11111111-1111-4111-8111-111111111111"),
        repositoryId: "repo-1",
        analysisRunId: "run-1",
        trigger: "manual",
      },
      {},
    );
    expect(result.status).toBe("failed");
    expect(result.fileCount).toBe(0);
    expect(result.commitSha).toBeNull();
  });
});

describe("runAlignmentJob", () => {
  it("fails closed when Supabase is unconfigured", async () => {
    const result = await runAlignmentJob(
      {
        organizationId: asOrganizationId("0e7a1d10-4c2b-4d8a-9f11-7d3c8b2a1e90"),
        projectId: asProjectId("11111111-1111-4111-8111-111111111111"),
        analysisRunId: "run-1",
        trigger: "manual",
      },
      {},
    );
    expect(result.status).toBe("failed");
    expect(result.findingCount).toBe(0);
  });
});

describe("runCopilotTurn", () => {
  it("fails closed when Supabase is unconfigured", async () => {
    const result = await runCopilotTurn(
      {
        organizationId: asOrganizationId("0e7a1d10-4c2b-4d8a-9f11-7d3c8b2a1e90"),
        projectId: asProjectId("11111111-1111-4111-8111-111111111111"),
        conversationId: "convo-1",
        userMessageId: "msg-1",
        trigger: "manual",
      },
      {},
    );
    expect(result.status).toBe("failed");
    expect(result.assistantMessageId).toBeNull();
  });
});

describe("redisConnection", () => {
  it("parses host, port, and credentials from REDIS_URL", () => {
    expect(redisConnection("redis://user:secret@127.0.0.1:6380/0")).toMatchObject({
      host: "127.0.0.1",
      port: 6380,
      username: "user",
      password: "secret",
    });
  });
});
