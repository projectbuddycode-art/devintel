import { createAiClient } from "@devintel/ai";
import {
  applyApprovedProposal,
  assembleContext,
  checkoutContext,
  completeTurn,
  type BlueprintVersion,
  type ChatTurn,
  type ContextDecision,
  type CopilotProposalDraft,
  type CopilotStructuredResponse,
  type ProjectContext,
} from "@devintel/copilot";
import { getLatestAlignmentRun } from "@/lib/alignment-store";
import { listHealthWorkspace } from "@/lib/health-store";
import { getLatestAnalysis } from "@/lib/github-store";
import { listApprovedBusinessRules, listApprovedRequirements } from "@/lib/prd-store";
import { subjectRef } from "@/lib/subject-ref";
import { getWorkspace } from "@/lib/workspace";

export type StoredCopilotMessage = {
  id: string;
  conversationId: string;
  projectId: string;
  organizationId: string;
  role: "user" | "assistant" | "system";
  content: string;
  payload: CopilotStructuredResponse | Record<string, never>;
  provider: string | null;
  model: string | null;
  createdAt: string;
};

export type StoredProposal = {
  id: string;
  projectId: string;
  organizationId: string;
  conversationId: string;
  messageId: string;
  title: string;
  summary: string;
  status: "open" | "accepted" | "rejected" | "applied";
  draft: CopilotProposalDraft;
  appliedSnapshotId: string | null;
  createdAt: string;
};

export type StoredSnapshot = {
  id: string;
  projectId: string;
  organizationId: string;
  label: string;
  schemaVersion: number;
  createdAt: string;
};

export type StoredConversation = {
  id: string;
  projectId: string;
  organizationId: string;
  title: string;
  provider: string;
  model: string | null;
  source: "project" | "fixture";
  createdAt: string;
  updatedAt: string;
};

export type CopilotWorkspaceSnapshot = {
  conversations: StoredConversation[];
  messages: StoredCopilotMessage[];
  proposals: StoredProposal[];
  usage: StoredUsage[];
  blueprintVersions: BlueprintVersion[];
  selectedId: string | null;
};

export type StoredUsage = {
  id: string;
  projectId: string;
  organizationId: string;
  conversationId: string;
  provider: string;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number;
  attempts: number;
  status: "succeeded" | "failed" | "timeout";
  createdAt: string;
};

type CopilotStoreState = {
  conversations: StoredConversation[];
  messages: StoredCopilotMessage[];
  proposals: StoredProposal[];
  snapshots: StoredSnapshot[];
  decisions: ContextDecision[];
  blueprintVersions: Array<BlueprintVersion & { projectId: string; organizationId: string }>;
  usage: StoredUsage[];
};

type GlobalCopilot = typeof globalThis & { __devintelCopilotStore?: CopilotStoreState };

function state(): CopilotStoreState {
  const globalRef = globalThis as GlobalCopilot;
  globalRef.__devintelCopilotStore ??= {
    conversations: [],
    messages: [],
    proposals: [],
    snapshots: [],
    decisions: [],
    blueprintVersions: [],
    usage: [],
  };
  return globalRef.__devintelCopilotStore;
}

function now(): string {
  return new Date().toISOString();
}

function id(): string {
  return crypto.randomUUID();
}

function isAssembleFailure(
  value: ProjectContext | { ok: false; message: string },
): value is { ok: false; message: string } {
  return "ok" in value;
}

function unconfiguredClient(): ReturnType<typeof createAiClient> {
  return createAiClient({} as NodeJS.ProcessEnv);
}

export function resetCopilotStoreForTests(): void {
  const globalRef = globalThis as GlobalCopilot;
  globalRef.__devintelCopilotStore = {
    conversations: [],
    messages: [],
    proposals: [],
    snapshots: [],
    decisions: [],
    blueprintVersions: [],
    usage: [],
  };
}

export function listConversations(projectId: string): StoredConversation[] {
  return state()
    .conversations.filter((row) => row.projectId === projectId)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

export function listMessages(projectId: string, conversationId: string): StoredCopilotMessage[] {
  return state()
    .messages.filter((row) => row.projectId === projectId && row.conversationId === conversationId)
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
}

export function listProposals(projectId: string): StoredProposal[] {
  return state()
    .proposals.filter((row) => row.projectId === projectId)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export function listUsage(projectId: string): StoredUsage[] {
  return state().usage.filter((row) => row.projectId === projectId);
}

export function listBlueprintVersions(projectId: string): BlueprintVersion[] {
  return state()
    .blueprintVersions.filter((row) => row.projectId === projectId)
    .map((row) => ({
      version: row.version,
      label: row.label,
      proposalId: row.proposalId,
      requirements: row.requirements,
      businessRules: row.businessRules,
      createdAt: row.createdAt,
    }));
}

export function getConversation(projectId: string, conversationId: string): StoredConversation | null {
  return (
    state().conversations.find((row) => row.projectId === projectId && row.id === conversationId) ??
    null
  );
}

export function assembleProjectContext(projectId: string): ProjectContext | { ok: false; message: string } {
  const workspace = getWorkspace();
  const project = workspace.projects.find((item) => item.id === projectId);
  if (!project) {
    return { ok: false, message: "Unknown project." };
  }
  const organizationId = workspace.organization.id;
  const requirements = listApprovedRequirements(projectId).map((row) => ({
    organizationId,
    projectId,
    id: row.id,
    ref: subjectRef({ ...row, kind: "requirement" }),
    title: row.title,
    statement: row.statement,
  }));
  const businessRules = listApprovedBusinessRules(projectId).map((row) => ({
    organizationId,
    projectId,
    id: row.id,
    ref: subjectRef({ ...row, kind: "business_rule" }),
    title: row.title,
    statement: row.statement,
  }));
  const analysis = getLatestAnalysis(projectId);
  const evidence = (analysis?.evidence ?? []).map((item, index) => ({
    organizationId,
    projectId,
    id: `ev-${index}`,
    filePath: item.filePath,
    symbol: item.symbol,
    kind: item.kind,
    commitSha: item.commitSha,
    excerpt: item.symbol,
  }));
  const alignment = (getLatestAlignmentRun(projectId)?.findings ?? []).map((finding) => ({
    organizationId,
    projectId,
    id: finding.requirementRef,
    requirementRef: finding.requirementRef,
    status: finding.status,
    explanation: finding.explanation,
  }));
  const healthFindings = listHealthWorkspace(projectId).findings.map((finding) => ({
    organizationId,
    projectId,
    id: finding.id,
    ruleId: finding.ruleId,
    title: finding.title,
    status: finding.status,
    businessExplanation: finding.businessExplanation,
    technicalExplanation: finding.technicalExplanation,
    recommendedCorrection: finding.recommendedCorrection,
  }));
  const overlay = state()
    .blueprintVersions.filter((row) => row.projectId === projectId)
    .at(-1);
  return assembleContext({
    organizationId,
    projectId,
    projectName: project.name,
    requirements: overlay?.requirements ?? requirements,
    businessRules: overlay?.businessRules ?? businessRules,
    evidence,
    decisions: state().decisions.filter(
      (row) => row.projectId === projectId && row.organizationId === organizationId,
    ),
    architecture: [],
    alignment,
    healthFindings,
  });
}

export function fixtureContextFor(projectId: string): ProjectContext | { ok: false; message: string } {
  const workspace = getWorkspace();
  const project = workspace.projects.find((item) => item.id === projectId);
  if (!project) {
    return { ok: false, message: "Unknown project." };
  }
  const sample = checkoutContext();
  const organizationId = workspace.organization.id;
  return assembleContext({
    organizationId,
    projectId,
    projectName: `${project.name} sample`,
    requirements: sample.requirements.map((row) => ({ ...row, organizationId, projectId })),
    businessRules: sample.businessRules.map((row) => ({ ...row, organizationId, projectId })),
    evidence: sample.evidence.map((row) => ({ ...row, organizationId, projectId })),
    decisions: sample.decisions.map((row) => ({ ...row, organizationId, projectId })),
    architecture: sample.architecture.map((row) => ({ ...row, organizationId, projectId })),
    alignment: sample.alignment.map((row) => ({ ...row, organizationId, projectId })),
  });
}

export function createConversation(
  projectId: string,
  source: "project" | "fixture",
): { ok: true; conversation: StoredConversation } | { ok: false; message: string } {
  const workspace = getWorkspace();
  const project = workspace.projects.find((item) => item.id === projectId);
  if (!project) {
    return { ok: false, message: "Unknown project." };
  }
  const client = createAiClient();
  const conversation: StoredConversation = {
    id: id(),
    projectId,
    organizationId: workspace.organization.id,
    title: source === "fixture" ? "Sample checkout thread" : "New conversation",
    provider: client.provider ?? "deterministic",
    model: client.model,
    source,
    createdAt: now(),
    updatedAt: now(),
  };
  state().conversations.push(conversation);
  return { ok: true, conversation };
}

export async function sendCopilotMessage(
  projectId: string,
  conversationId: string,
  content: string,
): Promise<
  | { ok: true; conversation: StoredConversation; assistant: StoredCopilotMessage }
  | { ok: false; message: string }
> {
  const conversation = getConversation(projectId, conversationId);
  if (!conversation) {
    return { ok: false, message: "Unknown conversation for this project." };
  }
  const context =
    conversation.source === "fixture" ? fixtureContextFor(projectId) : assembleProjectContext(projectId);
  if (isAssembleFailure(context)) {
    return context;
  }

  const user: StoredCopilotMessage = {
    id: id(),
    conversationId,
    projectId,
    organizationId: conversation.organizationId,
    role: "user",
    content,
    payload: {},
    provider: null,
    model: null,
    createdAt: now(),
  };
  state().messages.push(user);

  const history: ChatTurn[] = listMessages(projectId, conversationId).map((row) => ({
    role: row.role,
    content: row.content,
  }));
  const live = createAiClient();
  if (
    conversation.provider !== "deterministic" &&
    conversation.provider !== "unconfigured" &&
    live.provider &&
    live.provider !== conversation.provider
  ) {
    return {
      ok: false,
      message: `Conversation is bound to ${conversation.provider}. Providers are not switched silently.`,
    };
  }
  const client =
    conversation.provider === "deterministic" || conversation.provider === "unconfigured"
      ? unconfiguredClient()
      : live;

  const turn = await completeTurn({
    context,
    query: content,
    history: history.slice(0, -1),
    client,
  });

  const assistant: StoredCopilotMessage = {
    id: id(),
    conversationId,
    projectId,
    organizationId: conversation.organizationId,
    role: "assistant",
    content: turn.response.answer,
    payload: turn.response,
    provider: turn.provider,
    model: turn.model,
    createdAt: now(),
  };
  state().messages.push(assistant);
  conversation.updatedAt = now();
  if (conversation.title === "New conversation") {
    conversation.title = content.slice(0, 72);
  }

  state().usage.push({
    id: id(),
    projectId,
    organizationId: conversation.organizationId,
    conversationId,
    provider: turn.provider,
    model: turn.model,
    inputTokens: turn.usage.inputTokens,
    outputTokens: turn.usage.outputTokens,
    latencyMs: turn.usage.latencyMs,
    attempts: turn.usage.attempts,
    status: turn.timedOut ? "timeout" : "succeeded",
    createdAt: now(),
  });

  if (turn.response.proposal) {
    state().proposals.push({
      id: id(),
      projectId,
      organizationId: conversation.organizationId,
      conversationId,
      messageId: assistant.id,
      title: turn.response.proposal.title,
      summary: turn.response.proposal.summary,
      status: "open",
      draft: turn.response.proposal,
      appliedSnapshotId: null,
      createdAt: now(),
    });
  }

  return { ok: true, conversation, assistant };
}

export function decideProposal(
  projectId: string,
  proposalId: string,
  decision: "accepted" | "rejected",
): { ok: true; proposal: StoredProposal } | { ok: false; message: string } {
  const proposal = state().proposals.find((row) => row.id === proposalId && row.projectId === projectId);
  if (!proposal) {
    return { ok: false, message: "Unknown proposal for this project." };
  }
  if (proposal.status !== "open") {
    return { ok: false, message: "This proposal is no longer open." };
  }
  if (decision === "rejected") {
    proposal.status = "rejected";
    return { ok: true, proposal };
  }

  const conversation = getConversation(projectId, proposal.conversationId);
  const context =
    conversation?.source === "fixture" ? fixtureContextFor(projectId) : assembleProjectContext(projectId);
  if (isAssembleFailure(context)) {
    return context;
  }

  const existing = state().blueprintVersions.filter((row) => row.projectId === projectId);
  const snapshot: StoredSnapshot = {
    id: id(),
    projectId,
    organizationId: proposal.organizationId,
    label: `Before ${proposal.title}`,
    schemaVersion: (existing[existing.length - 1]?.version ?? 1) + 1,
    createdAt: now(),
  };
  state().snapshots.push(snapshot);
  const applied = applyApprovedProposal(
    context,
    existing,
    proposal.id,
    proposal.draft,
    now(),
  );
  if (conversation?.source !== "fixture") {
    state().blueprintVersions.push({
      ...applied.version,
      projectId,
      organizationId: proposal.organizationId,
    });
  }
  proposal.status = "applied";
  proposal.appliedSnapshotId = snapshot.id;
  return { ok: true, proposal };
}
