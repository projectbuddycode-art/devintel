import {
  hashFileBytes,
  processDocument,
  promoteApprovedItems,
  type ExtractionItemDraft,
  type ExtractionRunStatus,
  type ProjectBlueprint,
  type Provenance,
  type SourceFormat,
} from "@devintel/prd";
import { getWorkspace } from "@/lib/workspace";

export type StoredDocument = {
  id: string;
  projectId: string;
  organizationId: string;
  title: string;
  kind: "prd";
  currentVersionId: string | null;
  createdAt: string;
};

export type StoredVersion = {
  id: string;
  documentId: string;
  versionNumber: number;
  checksum: string;
  originalFilename: string;
  mimeType: string;
  byteSize: number;
  sourceFormat: SourceFormat;
  content: string;
  storagePath: string | null;
  createdAt: string;
};

export type StoredExtractionItem = ExtractionItemDraft & {
  id: string;
  status: "proposed" | "approved" | "rejected";
};

export type StoredRun = {
  id: string;
  documentId: string;
  documentVersionId: string;
  projectId: string;
  organizationId: string;
  status: ExtractionRunStatus;
  checksum: string;
  error: string | null;
  blueprint: ProjectBlueprint;
  duplicate: boolean;
  createdAt: string;
  approvedAt: string | null;
  items: StoredExtractionItem[];
};

export type PromotedRequirement = {
  id: string;
  projectId: string;
  documentId: string;
  title: string;
  statement: string;
  provenance: Provenance;
  sourceRef: string;
  status: "active";
  acceptanceCriteria: string[];
  createdAt: string;
};

export type StoredBusinessRule = {
  id: string;
  projectId: string;
  title: string;
  statement: string;
  sourceRef: string;
  createdAt: string;
};

type PrdStoreState = {
  documents: StoredDocument[];
  versions: StoredVersion[];
  runs: StoredRun[];
  requirements: PromotedRequirement[];
  businessRules: StoredBusinessRule[];
};

type GlobalPrd = typeof globalThis & { __devintelPrdStore?: PrdStoreState };

function state(): PrdStoreState {
  const globalRef = globalThis as GlobalPrd;
  globalRef.__devintelPrdStore ??= {
    documents: [],
    versions: [],
    runs: [],
    requirements: [],
    businessRules: [],
  };
  return globalRef.__devintelPrdStore;
}

function now(): string {
  return new Date().toISOString();
}

function id(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function listProjectDocuments(projectId: string): StoredDocument[] {
  return state().documents.filter((document) => document.projectId === projectId);
}

export function listProjectRuns(projectId: string): StoredRun[] {
  return state()
    .runs.filter((run) => run.projectId === projectId)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export function getRun(runId: string): StoredRun | null {
  return state().runs.find((run) => run.id === runId) ?? null;
}

export function getVersion(versionId: string): StoredVersion | null {
  return state().versions.find((version) => version.id === versionId) ?? null;
}

export function listApprovedRequirements(projectId: string): PromotedRequirement[] {
  return state().requirements.filter((row) => row.projectId === projectId);
}

export function listApprovedBusinessRules(projectId: string): StoredBusinessRule[] {
  return state().businessRules.filter((row) => row.projectId === projectId);
}

export async function ingestProjectDocument(input: {
  projectId: string;
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
  title?: string;
}): Promise<{ ok: true; run: StoredRun; duplicate: boolean } | { ok: false; message: string }> {
  const workspace = getWorkspace();
  const project = workspace.projects.find((item) => item.id === input.projectId);
  if (!project) {
    return { ok: false, message: "Unknown project." };
  }

  const checksum = hashFileBytes(input.bytes);
  const duplicateVersion = state().versions.find((version) => {
    const document = state().documents.find((row) => row.id === version.documentId);
    return document?.projectId === input.projectId && version.checksum === checksum;
  });
  if (duplicateVersion) {
    const existingRun = state().runs.find((run) => run.documentVersionId === duplicateVersion.id);
    if (existingRun) {
      return { ok: true, run: existingRun, duplicate: true };
    }
  }

  const processed = await processDocument({
    filename: input.filename,
    mimeType: input.mimeType,
    bytes: input.bytes,
    ...(input.title ? { title: input.title } : {}),
  });
  if (!processed.ok) {
    return processed;
  }

  const createdAt = now();
  const title = input.title ?? input.filename.replace(/\.[^.]+$/, "");
  let document = state().documents.find(
    (row) => row.projectId === input.projectId && row.title === title,
  );
  const nextVersion =
    (document
      ? Math.max(
          0,
          ...state()
            .versions.filter((version) => version.documentId === document?.id)
            .map((version) => version.versionNumber),
        )
      : 0) + 1;

  if (!document) {
    document = {
      id: id("doc"),
      projectId: input.projectId,
      organizationId: workspace.organization.id,
      title,
      kind: "prd",
      currentVersionId: null,
      createdAt,
    };
    state().documents.push(document);
  }

  const versionId = id("ver");
  const version: StoredVersion = {
    id: versionId,
    documentId: document.id,
    versionNumber: nextVersion,
    checksum: processed.checksum,
    originalFilename: input.filename,
    mimeType: input.mimeType,
    byteSize: input.bytes.byteLength,
    sourceFormat: processed.format,
    content: processed.text,
    storagePath: null,
    createdAt,
  };
  document.currentVersionId = versionId;

  const run: StoredRun = {
    id: id("run"),
    documentId: document.id,
    documentVersionId: versionId,
    projectId: input.projectId,
    organizationId: workspace.organization.id,
    status: "awaiting_review",
    checksum: processed.checksum,
    error: processed.aiError,
    blueprint: processed.blueprint,
    duplicate: false,
    createdAt,
    approvedAt: null,
    items: processed.items.map((item) => ({
      ...item,
      id: id("item"),
      status: "proposed",
    })),
  };

  state().versions.push(version);
  state().runs.push(run);
  return { ok: true, run, duplicate: false };
}

export function approveRunItems(
  runId: string,
  itemKeys: string[],
): { ok: true; run: StoredRun } | { ok: false; message: string } {
  const run = getRun(runId);
  if (!run) {
    return { ok: false, message: "Extraction run not found." };
  }
  if (run.status !== "awaiting_review") {
    return { ok: false, message: `Run cannot be approved from status ${run.status}.` };
  }
  if (itemKeys.length === 0) {
    return { ok: false, message: "Select at least one proposed item to promote." };
  }

  const promoted = promoteApprovedItems(run.items, itemKeys);
  const createdAt = now();
  for (const requirement of promoted.requirements) {
    state().requirements.push({
      id: id("req"),
      projectId: run.projectId,
      documentId: run.documentId,
      title: requirement.title,
      statement: requirement.statement,
      provenance: requirement.provenance,
      sourceRef: requirement.sourceRef,
      status: "active",
      acceptanceCriteria: requirement.acceptanceCriteria,
      createdAt,
    });
  }
  for (const rule of promoted.businessRules) {
    state().businessRules.push({
      id: id("rule"),
      projectId: run.projectId,
      title: rule.title,
      statement: rule.statement,
      sourceRef: rule.sourceRef,
      createdAt,
    });
  }

  run.items = run.items.map((item) => ({
    ...item,
    status: itemKeys.includes(item.stableKey) ? "approved" : "rejected",
  }));
  run.status = "approved";
  run.approvedAt = createdAt;
  return { ok: true, run };
}

export function resetPrdStoreForTests(): void {
  const globalRef = globalThis as GlobalPrd;
  globalRef.__devintelPrdStore = {
    documents: [],
    versions: [],
    runs: [],
    requirements: [],
    businessRules: [],
  };
}

export function rejectRun(runId: string): { ok: true; run: StoredRun } | { ok: false; message: string } {
  const run = getRun(runId);
  if (!run) {
    return { ok: false, message: "Extraction run not found." };
  }
  if (run.status !== "awaiting_review") {
    return { ok: false, message: `Run cannot be rejected from status ${run.status}.` };
  }
  run.status = "rejected";
  run.items = run.items.map((item) => ({ ...item, status: "rejected" }));
  return { ok: true, run };
}
