"use server";

import {
  createConversation,
  decideProposal,
  getConversation,
  listBlueprintVersions,
  listConversations,
  listMessages,
  listProposals,
  listUsage,
  sendCopilotMessage,
  type CopilotWorkspaceSnapshot,
  type StoredConversation,
} from "@/lib/copilot-store";
import { persistCopilot, supabaseCopilotEnabled } from "@/lib/copilot-supabase";

export type { CopilotWorkspaceSnapshot };

export async function loadCopilotWorkspaceAction(
  projectId: string,
  conversationId?: string,
): Promise<CopilotWorkspaceSnapshot> {
  if (supabaseCopilotEnabled()) {
    return persistCopilot.load(projectId, conversationId);
  }
  const conversations = listConversations(projectId);
  const selectedId = conversationId ?? conversations[0]?.id ?? null;
  return {
    conversations,
    messages: selectedId ? listMessages(projectId, selectedId) : [],
    proposals: listProposals(projectId),
    usage: listUsage(projectId),
    blueprintVersions: listBlueprintVersions(projectId),
    selectedId,
  };
}

export async function createConversationAction(
  projectId: string,
  source: "project" | "fixture",
): Promise<
  { ok: true; conversationId: string; snapshot: CopilotWorkspaceSnapshot } | { ok: false; message: string }
> {
  const created = createConversation(projectId, source);
  if (!created.ok) {
    return created;
  }
  if (supabaseCopilotEnabled()) {
    const persisted = await persistCopilot.saveConversation(created.conversation);
    if (!persisted.ok) {
      return persisted;
    }
  }
  return {
    ok: true,
    conversationId: created.conversation.id,
    snapshot: await loadCopilotWorkspaceAction(projectId, created.conversation.id),
  };
}

export async function sendCopilotMessageAction(
  projectId: string,
  conversationId: string,
  content: string,
): Promise<
  { ok: true; conversationId: string; snapshot: CopilotWorkspaceSnapshot } | { ok: false; message: string }
> {
  const result = await sendCopilotMessage(projectId, conversationId, content);
  if (!result.ok) {
    return result;
  }
  if (supabaseCopilotEnabled()) {
    const persisted = await persistCopilot.saveTurn(projectId, conversationId);
    if (!persisted.ok) {
      return persisted;
    }
  }
  return {
    ok: true,
    conversationId,
    snapshot: await loadCopilotWorkspaceAction(projectId, conversationId),
  };
}

export async function decideProposalAction(
  projectId: string,
  proposalId: string,
  conversationId: string | null,
  decision: "accepted" | "rejected",
): Promise<{ ok: true; snapshot: CopilotWorkspaceSnapshot } | { ok: false; message: string }> {
  const result = decideProposal(projectId, proposalId, decision);
  if (!result.ok) {
    return result;
  }
  if (supabaseCopilotEnabled()) {
    const persisted = await persistCopilot.saveProposalDecision(result.proposal);
    if (!persisted.ok) {
      return persisted;
    }
  }
  return {
    ok: true,
    snapshot: await loadCopilotWorkspaceAction(projectId, conversationId ?? undefined),
  };
}

export async function getConversationAction(
  projectId: string,
  conversationId: string,
): Promise<StoredConversation | null> {
  return getConversation(projectId, conversationId);
}
