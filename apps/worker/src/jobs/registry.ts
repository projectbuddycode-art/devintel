import type { Json } from "@devintel/database";
import {
  asOrganizationId,
  asProjectId,
  isJobKind,
  type JobKind,
  type AlignmentRunPayload,
  type CopilotTurnPayload,
  type HealthApplyPayload,
  type HealthRemediatePayload,
  type HealthScanPayload,
  type HealthVerifyPayload,
  type PrdProcessPayload,
  type RepoSyncPayload,
} from "@devintel/types";
import { asJson } from "./json";
import { runAlignmentJob } from "./alignment-run";
import { runCopilotTurn } from "./copilot-turn";
import {
  runHealthApplyJob,
  runHealthRemediateJob,
  runHealthScanJob,
  runHealthVerifyJob,
} from "./health";
import { runHealthPing } from "./health-ping";
import { runPrdProcess } from "./prd-process";
import { runRepoSync } from "./repo-sync";

export type JobHandlerResult = {
  ok: true;
  result: Json;
};

export async function handleJob(
  kind: string,
  workerId: string,
  payload: unknown,
): Promise<JobHandlerResult> {
  if (!isJobKind(kind)) {
    throw new Error(`Unsupported job kind: ${kind}`);
  }

  return dispatch(kind, workerId, payload);
}

async function dispatch(
  kind: JobKind,
  workerId: string,
  payload: unknown,
): Promise<JobHandlerResult> {
  switch (kind) {
    case "health.ping": {
      return {
        ok: true,
        result: asJson(runHealthPing(workerId)),
      };
    }
    case "prd.process": {
      const typed = parsePrdProcessPayload(payload);
      const result = await runPrdProcess(typed);
      return {
        ok: true,
        result: asJson(result),
      };
    }
    case "repo.sync": {
      const typed = parseRepoSyncPayload(payload);
      const result = await runRepoSync(typed);
      return {
        ok: true,
        result: asJson(result),
      };
    }
    case "alignment.run": {
      const typed = parseAlignmentRunPayload(payload);
      const result = await runAlignmentJob(typed);
      return {
        ok: true,
        result: asJson(result),
      };
    }
    case "copilot.turn": {
      const typed = parseCopilotTurnPayload(payload);
      const result = await runCopilotTurn(typed);
      return {
        ok: true,
        result: asJson(result),
      };
    }
    case "health.scan": {
      const typed = parseHealthScanPayload(payload);
      const result = await runHealthScanJob(typed);
      return {
        ok: true,
        result: asJson(result),
      };
    }
    case "health.remediate": {
      const typed = parseHealthRemediatePayload(payload);
      const result = await runHealthRemediateJob(typed);
      return {
        ok: true,
        result: result,
      };
    }
    case "health.verify": {
      const typed = parseHealthVerifyPayload(payload);
      const result = await runHealthVerifyJob(typed);
      return {
        ok: true,
        result: result,
      };
    }
    case "health.apply": {
      const typed = parseHealthApplyPayload(payload);
      const result = await runHealthApplyJob(typed);
      return {
        ok: true,
        result: result,
      };
    }
  }
}

export function parsePrdProcessPayload(payload: unknown): PrdProcessPayload {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("prd.process payload is required.");
  }
  const record = payload as Record<string, unknown>;
  const organizationId = record["organizationId"];
  const projectId = record["projectId"];
  const documentId = record["documentId"];
  const documentVersionId = record["documentVersionId"];
  const extractionRunId = record["extractionRunId"];
  if (
    typeof organizationId !== "string" ||
    typeof projectId !== "string" ||
    typeof documentId !== "string" ||
    typeof documentVersionId !== "string" ||
    typeof extractionRunId !== "string"
  ) {
    throw new Error("prd.process payload is incomplete.");
  }
  return {
    organizationId: asOrganizationId(organizationId),
    projectId: asProjectId(projectId),
    documentId,
    documentVersionId,
    extractionRunId,
  };
}

export function parseRepoSyncPayload(payload: unknown): RepoSyncPayload {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("repo.sync payload is required.");
  }
  const record = payload as Record<string, unknown>;
  const organizationId = record["organizationId"];
  const projectId = record["projectId"];
  const repositoryId = record["repositoryId"];
  const analysisRunId = record["analysisRunId"];
  const trigger = record["trigger"];
  const commitSha = record["commitSha"];
  if (
    typeof organizationId !== "string" ||
    typeof projectId !== "string" ||
    typeof repositoryId !== "string" ||
    typeof analysisRunId !== "string" ||
    (trigger !== "manual" && trigger !== "webhook" && trigger !== "schedule")
  ) {
    throw new Error("repo.sync payload is incomplete.");
  }
  return {
    organizationId: asOrganizationId(organizationId),
    projectId: asProjectId(projectId),
    repositoryId,
    analysisRunId,
    trigger,
    ...(typeof commitSha === "string" ? { commitSha } : {}),
  };
}

export function parseAlignmentRunPayload(payload: unknown): AlignmentRunPayload {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("alignment.run payload is required.");
  }
  const record = payload as Record<string, unknown>;
  const organizationId = record["organizationId"];
  const projectId = record["projectId"];
  const analysisRunId = record["analysisRunId"];
  const trigger = record["trigger"];
  if (
    typeof organizationId !== "string" ||
    typeof projectId !== "string" ||
    typeof analysisRunId !== "string" ||
    (trigger !== "manual" && trigger !== "webhook" && trigger !== "schedule")
  ) {
    throw new Error("alignment.run payload is incomplete.");
  }
  return {
    organizationId: asOrganizationId(organizationId),
    projectId: asProjectId(projectId),
    analysisRunId,
    trigger,
  };
}

export function parseCopilotTurnPayload(payload: unknown): CopilotTurnPayload {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("copilot.turn payload is required.");
  }
  const record = payload as Record<string, unknown>;
  const organizationId = record["organizationId"];
  const projectId = record["projectId"];
  const conversationId = record["conversationId"];
  const userMessageId = record["userMessageId"];
  const trigger = record["trigger"];
  if (
    typeof organizationId !== "string" ||
    typeof projectId !== "string" ||
    typeof conversationId !== "string" ||
    typeof userMessageId !== "string" ||
    trigger !== "manual"
  ) {
    throw new Error("copilot.turn payload is incomplete.");
  }
  return {
    organizationId: asOrganizationId(organizationId),
    projectId: asProjectId(projectId),
    conversationId,
    userMessageId,
    trigger,
  };
}

export function parseHealthScanPayload(payload: unknown): HealthScanPayload {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("health.scan payload is required.");
  }
  const record = payload as Record<string, unknown>;
  const organizationId = record["organizationId"];
  const projectId = record["projectId"];
  const repositoryId = record["repositoryId"];
  const analysisRunId = record["analysisRunId"];
  const trigger = record["trigger"];
  if (
    typeof organizationId !== "string" ||
    typeof projectId !== "string" ||
    typeof repositoryId !== "string" ||
    typeof analysisRunId !== "string" ||
    (trigger !== "manual" && trigger !== "webhook" && trigger !== "schedule")
  ) {
    throw new Error("health.scan payload is incomplete.");
  }
  return {
    organizationId: asOrganizationId(organizationId),
    projectId: asProjectId(projectId),
    repositoryId,
    analysisRunId,
    trigger,
  };
}

export function parseHealthRemediatePayload(payload: unknown): HealthRemediatePayload {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("health.remediate payload is required.");
  }
  const record = payload as Record<string, unknown>;
  const organizationId = record["organizationId"];
  const projectId = record["projectId"];
  const findingId = record["findingId"];
  if (typeof organizationId !== "string" || typeof projectId !== "string" || typeof findingId !== "string") {
    throw new Error("health.remediate payload is incomplete.");
  }
  return {
    organizationId: asOrganizationId(organizationId),
    projectId: asProjectId(projectId),
    findingId,
  };
}

export function parseHealthVerifyPayload(payload: unknown): HealthVerifyPayload {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("health.verify payload is required.");
  }
  const record = payload as Record<string, unknown>;
  const organizationId = record["organizationId"];
  const projectId = record["projectId"];
  const findingId = record["findingId"];
  const patchId = record["patchId"];
  if (
    typeof organizationId !== "string" ||
    typeof projectId !== "string" ||
    typeof findingId !== "string" ||
    typeof patchId !== "string"
  ) {
    throw new Error("health.verify payload is incomplete.");
  }
  return {
    organizationId: asOrganizationId(organizationId),
    projectId: asProjectId(projectId),
    findingId,
    patchId,
  };
}

export function parseHealthApplyPayload(payload: unknown): HealthApplyPayload {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("health.apply payload is required.");
  }
  const record = payload as Record<string, unknown>;
  const organizationId = record["organizationId"];
  const projectId = record["projectId"];
  const findingId = record["findingId"];
  const approvalId = record["approvalId"];
  if (
    typeof organizationId !== "string" ||
    typeof projectId !== "string" ||
    typeof findingId !== "string" ||
    typeof approvalId !== "string"
  ) {
    throw new Error("health.apply payload is incomplete.");
  }
  return {
    organizationId: asOrganizationId(organizationId),
    projectId: asProjectId(projectId),
    findingId,
    approvalId,
  };
}
