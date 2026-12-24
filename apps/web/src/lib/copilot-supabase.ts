import { createServiceClient, readServiceSupabaseEnv, type Json } from "@devintel/database";
import {
  getConversation,
  listMessages,
  listProposals,
  listUsage,
  type CopilotWorkspaceSnapshot,
  type StoredConversation,
  type StoredProposal,
} from "@/lib/copilot-store";
import { getWorkspace } from "@/lib/workspace";
import type { CopilotStructuredResponse } from "@devintel/copilot";

function asJson(value: unknown): Json {
  return JSON.parse(JSON.stringify(value)) as Json;
}

export function supabaseCopilotEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.DEVINTEL_LOCAL_ACCESS?.trim().toLowerCase() === "1" || env.DEVINTEL_LOCAL_ACCESS?.trim().toLowerCase() === "true") {
    return false;
  }
  return readServiceSupabaseEnv(env).configured;
}

type ConversationProvider =
  | "openai"
  | "anthropic"
  | "gemini"
  | "gateway"
  | "deterministic"
  | "unconfigured";

function asConversationProvider(value: string): ConversationProvider {
  if (
    value === "openai" ||
    value === "anthropic" ||
    value === "gemini" ||
    value === "gateway" ||
    value === "deterministic" ||
    value === "unconfigured"
  ) {
    return value;
  }
  return "unconfigured";
}

type UsageProvider = "openai" | "anthropic" | "gemini" | "gateway" | "deterministic";

function asUsageProvider(value: string): UsageProvider {
  if (
    value === "openai" ||
    value === "anthropic" ||
    value === "gemini" ||
    value === "gateway" ||
    value === "deterministic"
  ) {
    return value;
  }
  return "deterministic";
}

export const persistCopilot = {
  async saveConversation(
    conversation: StoredConversation,
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    const client = createServiceClient();
    const inserted = await client.from("conversations").insert({
      id: conversation.id,
      organization_id: conversation.organizationId,
      project_id: conversation.projectId,
      title: conversation.title,
      provider: asConversationProvider(conversation.provider),
      model: conversation.model,
      source: conversation.source,
    });
    if (inserted.error) {
      return { ok: false, message: inserted.error.message };
    }
    return { ok: true };
  },

  async saveTurn(
    projectId: string,
    conversationId: string,
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    const conversation = getConversation(projectId, conversationId);
    if (!conversation) {
      return { ok: false, message: "Unknown conversation." };
    }
    const client = createServiceClient();
    const messages = listMessages(projectId, conversationId);
    if (messages.length > 0) {
      const written = await client.from("messages").upsert(
        messages.map((row) => ({
          id: row.id,
          organization_id: row.organizationId,
          project_id: row.projectId,
          conversation_id: row.conversationId,
          role: row.role,
          content: row.content,
          payload: asJson(row.payload),
          provider: row.provider ? asUsageProvider(row.provider) : null,
          model: row.model,
        })),
      );
      if (written.error) {
        return { ok: false, message: written.error.message };
      }
    }
    const usage = listUsage(projectId).filter((row) => row.conversationId === conversationId);
    const latest = usage[usage.length - 1];
    if (latest) {
      const recorded = await client.from("ai_usage_events").insert({
        organization_id: latest.organizationId,
        project_id: latest.projectId,
        conversation_id: latest.conversationId,
        provider: asUsageProvider(latest.provider),
        model: latest.model,
        input_tokens: latest.inputTokens,
        output_tokens: latest.outputTokens,
        latency_ms: latest.latencyMs,
        attempts: latest.attempts,
        status: latest.status,
      });
      if (recorded.error) {
        return { ok: false, message: recorded.error.message };
      }
    }
    const open = listProposals(projectId).filter(
      (row) => row.conversationId === conversationId && row.status === "open",
    );
    if (open.length > 0) {
      const proposals = await client.from("change_proposals").upsert(
        open.map((row) => ({
          id: row.id,
          organization_id: row.organizationId,
          project_id: row.projectId,
          title: row.title,
          summary: row.summary,
          status: row.status,
          conversation_id: row.conversationId,
          message_id: row.messageId,
          impact: asJson(row.draft.impact),
          blueprint_changes: asJson(row.draft.blueprintChanges),
        })),
      );
      if (proposals.error) {
        return { ok: false, message: proposals.error.message };
      }
    }
    await client
      .from("conversations")
      .update({ title: conversation.title, updated_at: conversation.updatedAt })
      .eq("id", conversation.id)
      .eq("project_id", projectId);
    return { ok: true };
  },

  async saveProposalDecision(
    proposal: StoredProposal,
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    const client = createServiceClient();
    const updated = await client
      .from("change_proposals")
      .update({
        status: proposal.status,
        applied_snapshot_id: proposal.appliedSnapshotId,
      })
      .eq("id", proposal.id)
      .eq("project_id", proposal.projectId);
    if (updated.error) {
      return { ok: false, message: updated.error.message };
    }
    return { ok: true };
  },

  async load(projectId: string, conversationId?: string): Promise<CopilotWorkspaceSnapshot> {
    const workspace = getWorkspace();
    const client = createServiceClient();
    const conversations = await client
      .from("conversations")
      .select("*")
      .eq("project_id", projectId)
      .eq("organization_id", workspace.organization.id)
      .order("updated_at", { ascending: false });
    const rows = conversations.data ?? [];
    const selectedId = conversationId ?? rows[0]?.id ?? null;
    const messages = selectedId
      ? await client
          .from("messages")
          .select("*")
          .eq("project_id", projectId)
          .eq("conversation_id", selectedId)
          .order("created_at", { ascending: true })
      : { data: [] };
    const proposals = await client
      .from("change_proposals")
      .select("*")
      .eq("project_id", projectId)
      .eq("organization_id", workspace.organization.id);
    const usage = await client
      .from("ai_usage_events")
      .select("*")
      .eq("project_id", projectId)
      .eq("organization_id", workspace.organization.id);

    return {
      conversations: rows.map((row) => ({
        id: row.id,
        projectId: row.project_id,
        organizationId: row.organization_id,
        title: row.title,
        provider: row.provider,
        model: row.model,
        source: row.source,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
      messages: (messages.data ?? []).map((row) => ({
        id: row.id,
        conversationId: row.conversation_id,
        projectId: row.project_id,
        organizationId: row.organization_id,
        role: row.role,
        content: row.content,
        payload: row.payload as CopilotStructuredResponse | Record<string, never>,
        provider: row.provider,
        model: row.model,
        createdAt: row.created_at,
      })),
      proposals: (proposals.data ?? []).map((row) => ({
        id: row.id,
        projectId: row.project_id,
        organizationId: row.organization_id,
        conversationId: row.conversation_id ?? "",
        messageId: row.message_id ?? "",
        title: row.title,
        summary: row.summary ?? "",
        status: row.status === "draft" ? "open" : row.status,
        draft: {
          title: row.title,
          summary: row.summary ?? "",
          impact: readImpact(row.impact),
          blueprintChanges: [],
        },
        appliedSnapshotId: row.applied_snapshot_id,
        createdAt: row.created_at,
      })),
      usage: (usage.data ?? []).map((row) => ({
        id: row.id,
        projectId: row.project_id,
        organizationId: row.organization_id,
        conversationId: row.conversation_id ?? "",
        provider: row.provider,
        model: row.model,
        inputTokens: row.input_tokens,
        outputTokens: row.output_tokens,
        latencyMs: row.latency_ms,
        attempts: row.attempts,
        status: row.status,
        createdAt: row.created_at,
      })),
      blueprintVersions: [],
      selectedId,
    };
  },
};

function readImpact(value: Json): {
  business: string;
  technical: string;
  requirementsAffected: string[];
} {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { business: "", technical: "", requirementsAffected: [] };
  }
  const record = value;
  const business = record["business"];
  const technical = record["technical"];
  const affected = record["requirementsAffected"];
  return {
    business: typeof business === "string" ? business : "",
    technical: typeof technical === "string" ? technical : "",
    requirementsAffected: Array.isArray(affected)
      ? affected.filter((item): item is string => typeof item === "string")
      : [],
  };
}
