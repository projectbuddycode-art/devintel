import { createAiClient } from "@devintel/ai";
import { assembleContext, completeTurn } from "@devintel/copilot";
import { createServiceClient, readServiceSupabaseEnv, type Json } from "@devintel/database";
import type { CopilotTurnPayload, CopilotTurnResult } from "@devintel/types";
import { asJson } from "./json";

export function toCopilotJson(result: CopilotTurnResult): Json {
  return asJson(result);
}

export async function runCopilotTurn(
  payload: CopilotTurnPayload,
  env: NodeJS.ProcessEnv = process.env,
): Promise<CopilotTurnResult> {
  const supabase = readServiceSupabaseEnv(env);
  if (!supabase.configured) {
    return {
      conversationId: payload.conversationId,
      assistantMessageId: null,
      status: "failed",
      provider: "unconfigured",
      proposalId: null,
    };
  }

  const client = createServiceClient(env);
  const context = await loadContext(client, payload);
  const history = await loadHistory(client, payload);
  const user = history[history.length - 1];
  if (!user || user.role !== "user") {
    return {
      conversationId: payload.conversationId,
      assistantMessageId: null,
      status: "failed",
      provider: "deterministic",
      proposalId: null,
    };
  }

  const conversation = await client
    .from("conversations")
    .select("*")
    .eq("id", payload.conversationId)
    .eq("project_id", payload.projectId)
    .eq("organization_id", payload.organizationId)
    .maybeSingle();
  if (conversation.error || !conversation.data) {
    throw new Error(conversation.error?.message ?? "Conversation not found in this organization.");
  }

  const bound = conversation.data.provider;
  const live = createAiClient(env);
  if (
    bound !== "deterministic" &&
    bound !== "unconfigured" &&
    live.provider &&
    live.provider !== bound
  ) {
    throw new Error(`Conversation is bound to ${bound}. Providers are not switched silently.`);
  }
  const ai =
    bound === "deterministic" || bound === "unconfigured" ? createAiClient({}) : live;

  const turn = await completeTurn({
    context,
    query: user.content,
    history: history.slice(0, -1),
    client: ai,
  });

  const inserted = await client
    .from("messages")
    .insert({
      organization_id: payload.organizationId,
      project_id: payload.projectId,
      conversation_id: payload.conversationId,
      role: "assistant",
      content: turn.response.answer,
      payload: asJson(turn.response),
      provider: turn.provider === "unconfigured" ? "deterministic" : asMessageProvider(turn.provider),
      model: turn.model,
    })
    .select("id")
    .single();
  if (inserted.error || !inserted.data) {
    throw new Error(inserted.error?.message ?? "Could not store assistant message.");
  }

  await client.from("ai_usage_events").insert({
    organization_id: payload.organizationId,
    project_id: payload.projectId,
    conversation_id: payload.conversationId,
    provider: asMessageProvider(turn.provider),
    model: turn.model,
    input_tokens: turn.usage.inputTokens,
    output_tokens: turn.usage.outputTokens,
    latency_ms: turn.usage.latencyMs,
    attempts: turn.usage.attempts,
    status: turn.timedOut ? "timeout" : "succeeded",
  });

  let proposalId: string | null = null;
  if (turn.response.proposal) {
    const proposal = await client
      .from("change_proposals")
      .insert({
        organization_id: payload.organizationId,
        project_id: payload.projectId,
        title: turn.response.proposal.title,
        summary: turn.response.proposal.summary,
        status: "open",
        conversation_id: payload.conversationId,
        message_id: inserted.data.id,
        impact: asJson(turn.response.proposal.impact),
        blueprint_changes: asJson(turn.response.proposal.blueprintChanges),
      })
      .select("id")
      .single();
    if (proposal.error) {
      throw new Error(proposal.error.message);
    }
    proposalId = proposal.data?.id ?? null;
  }

  return {
    conversationId: payload.conversationId,
    assistantMessageId: inserted.data.id,
    status: "succeeded",
    provider: turn.provider,
    proposalId,
  };
}

async function loadContext(
  client: ReturnType<typeof createServiceClient>,
  payload: CopilotTurnPayload,
) {
  const scope = {
    organization_id: payload.organizationId,
    project_id: payload.projectId,
  };
  const [project, requirements, rules, evidence, decisions, alignment] = await Promise.all([
    client.from("projects").select("name").eq("id", payload.projectId).eq("organization_id", payload.organizationId).maybeSingle(),
    client.from("requirements").select("*").match(scope).eq("status", "active"),
    client.from("business_rules").select("*").match(scope).eq("status", "active"),
    client.from("repository_evidence").select("*").match(scope),
    client.from("decisions").select("*").match(scope),
    client.from("alignment_findings").select("*").match(scope),
  ]);
  for (const result of [requirements, rules, evidence, decisions, alignment]) {
    if (result.error) {
      throw new Error(result.error.message);
    }
  }
  return assembleContext({
    organizationId: payload.organizationId,
    projectId: payload.projectId,
    projectName: project.data?.name ?? "Project",
    requirements: (requirements.data ?? []).map((row) => ({
      organizationId: row.organization_id,
      projectId: row.project_id,
      id: row.id,
      ref: row.title.match(/REQ-\d+/i)?.[0] ?? row.id.slice(0, 8),
      title: row.title,
      statement: row.statement,
    })),
    businessRules: (rules.data ?? []).map((row) => ({
      organizationId: row.organization_id,
      projectId: row.project_id,
      id: row.id,
      ref: row.title.match(/BR-\d+/i)?.[0] ?? row.id.slice(0, 8),
      title: row.title,
      statement: row.statement,
    })),
    evidence: (evidence.data ?? []).map((row) => ({
      organizationId: row.organization_id,
      projectId: row.project_id,
      id: row.id,
      filePath: row.file_path,
      symbol: row.symbol,
      kind: row.kind,
      commitSha: row.commit_sha,
      excerpt: row.symbol,
    })),
    decisions: (decisions.data ?? []).map((row) => ({
      organizationId: row.organization_id,
      projectId: row.project_id,
      id: row.id,
      title: row.title,
      rationale: row.rationale,
      status: row.status,
    })),
    architecture: [],
    alignment: (alignment.data ?? []).map((row) => ({
      organizationId: row.organization_id,
      projectId: row.project_id,
      id: row.id,
      requirementRef: row.requirement_ref,
      status: row.alignment_status,
      explanation: row.explanation,
    })),
  });
}

async function loadHistory(
  client: ReturnType<typeof createServiceClient>,
  payload: CopilotTurnPayload,
) {
  const messages = await client
    .from("messages")
    .select("*")
    .eq("conversation_id", payload.conversationId)
    .eq("project_id", payload.projectId)
    .eq("organization_id", payload.organizationId)
    .order("created_at", { ascending: true });
  if (messages.error) {
    throw new Error(messages.error.message);
  }
  return (messages.data ?? []).map((row) => ({
    role: row.role,
    content: row.content,
  }));
}

function asMessageProvider(
  value: string,
): "openai" | "anthropic" | "gemini" | "gateway" | "deterministic" {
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
