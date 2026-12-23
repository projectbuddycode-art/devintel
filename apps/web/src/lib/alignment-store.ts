import {
  alignProject,
  incompleteCheckoutInput,
  slicesFromIndexedFiles,
  type AlignmentFinding,
  type AlignmentScore,
  type AlignmentSubject,
} from "@devintel/alignment";
import { getLatestAnalysis } from "@/lib/github-store";
import { listApprovedBusinessRules, listApprovedRequirements } from "@/lib/prd-store";
import { subjectRef } from "@/lib/subject-ref";
import { getWorkspace } from "@/lib/workspace";

export type StoredAlignmentRun = {
  id: string;
  projectId: string;
  commitSha: string | null;
  createdAt: string;
  source: "project" | "fixture";
  findings: AlignmentFinding[];
  scores: AlignmentScore[];
};

type AlignmentStoreState = {
  runs: StoredAlignmentRun[];
};

type GlobalAlignment = typeof globalThis & { __devintelAlignmentStore?: AlignmentStoreState };

function state(): AlignmentStoreState {
  const globalRef = globalThis as GlobalAlignment;
  globalRef.__devintelAlignmentStore ??= { runs: [] };
  return globalRef.__devintelAlignmentStore;
}

function now(): string {
  return new Date().toISOString();
}

export function resetAlignmentStoreForTests(): void {
  const globalRef = globalThis as GlobalAlignment;
  globalRef.__devintelAlignmentStore = { runs: [] };
}

export function listAlignmentRuns(projectId: string): StoredAlignmentRun[] {
  return state()
    .runs.filter((run) => run.projectId === projectId)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export function getLatestAlignmentRun(projectId: string): StoredAlignmentRun | null {
  return listAlignmentRuns(projectId)[0] ?? null;
}

export function runProjectAlignment(projectId: string):
  | { ok: true; run: StoredAlignmentRun }
  | { ok: false; message: string } {
  const workspace = getWorkspace();
  const project = workspace.projects.find((item) => item.id === projectId);
  if (!project) {
    return { ok: false, message: "Unknown project." };
  }
  const requirements = listApprovedRequirements(projectId);
  const rules = listApprovedBusinessRules(projectId);
  const subjects: AlignmentSubject[] = [
    ...requirements.map((requirement) => ({
      id: requirement.id,
      ref: subjectRef({ ...requirement, kind: "requirement" }),
      title: requirement.title,
      statement: requirement.statement,
      kind: "requirement" as const,
      acceptanceCriteria: requirement.acceptanceCriteria,
    })),
    ...rules.map((rule) => ({
      id: rule.id,
      ref: subjectRef({ ...rule, kind: "business_rule" }),
      title: rule.title,
      statement: rule.statement,
      kind: "business_rule" as const,
      acceptanceCriteria: [],
    })),
  ];
  if (subjects.length === 0) {
    return { ok: false, message: "Approve requirements or business rules before running alignment." };
  }
  const analysis = getLatestAnalysis(projectId);
  const input = slicesFromIndexedFiles(
    analysis?.files ?? [],
    (analysis?.evidence ?? []).map((item) => ({
      filePath: item.filePath,
      symbol: item.symbol,
      contentHash: item.contentHash,
      commitSha: item.commitSha,
      kind: item.kind,
    })),
    analysis?.commitSha ?? null,
    {
      subjects,
      architecture: [],
      testResults: [],
    },
  );
  const aligned = alignProject(input);
  const run: StoredAlignmentRun = {
    id: `align-${crypto.randomUUID()}`,
    projectId,
    commitSha: aligned.commitSha,
    createdAt: now(),
    source: "project",
    findings: aligned.findings,
    scores: aligned.scores,
  };
  state().runs.push(run);
  return { ok: true, run };
}

export function runFixtureAlignment(projectId: string):
  | { ok: true; run: StoredAlignmentRun }
  | { ok: false; message: string } {
  const workspace = getWorkspace();
  if (!workspace.projects.some((item) => item.id === projectId)) {
    return { ok: false, message: "Unknown project." };
  }
  const aligned = alignProject(incompleteCheckoutInput());
  const run: StoredAlignmentRun = {
    id: `align-${crypto.randomUUID()}`,
    projectId,
    commitSha: aligned.commitSha,
    createdAt: now(),
    source: "fixture",
    findings: aligned.findings,
    scores: aligned.scores,
  };
  state().runs.push(run);
  return { ok: true, run };
}
