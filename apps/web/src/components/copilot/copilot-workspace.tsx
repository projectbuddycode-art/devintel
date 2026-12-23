"use client";

import { EmptyState } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import {
  createConversationAction,
  decideProposalAction,
  loadCopilotWorkspaceAction,
  sendCopilotMessageAction,
} from "@/lib/copilot-actions";
import type {
  CopilotWorkspaceSnapshot,
  StoredCopilotMessage,
  StoredProposal,
} from "@/lib/copilot-store";
import type { CopilotStructuredResponse, EpistemicKind } from "@devintel/copilot";
import { MessageSquareIcon } from "lucide-react";
import { useState, type FormEvent } from "react";

type CopilotWorkspaceProps = {
  projectId: string;
  projectName: string;
  initial: CopilotWorkspaceSnapshot;
  aiConfigured: boolean;
  providerLabel: string;
};

export function CopilotWorkspace({
  projectId,
  projectName,
  initial,
  aiConfigured,
  providerLabel,
}: CopilotWorkspaceProps) {
  const [snapshot, setSnapshot] = useState(initial);
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function refresh(conversationId?: string): Promise<void> {
    const next = await loadCopilotWorkspaceAction(projectId, conversationId);
    setSnapshot(next);
  }

  async function startThread(source: "project" | "fixture"): Promise<void> {
    setPending(true);
    setMessage(null);
    const created = await createConversationAction(projectId, source);
    if (!created.ok) {
      setPending(false);
      setMessage(created.message);
      return;
    }
    setSnapshot(created.snapshot);
    setPending(false);
  }

  async function send(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const content = draft.trim();
    if (!snapshot.selectedId || content.length === 0) {
      return;
    }
    setPending(true);
    setMessage(null);
    const result = await sendCopilotMessageAction(projectId, snapshot.selectedId, content);
    if (!result.ok) {
      setPending(false);
      setMessage(result.message);
      return;
    }
    setDraft("");
    setSnapshot(result.snapshot);
    setPending(false);
  }

  async function decide(proposalId: string, decision: "accepted" | "rejected"): Promise<void> {
    setPending(true);
    setMessage(null);
    const result = await decideProposalAction(
      projectId,
      proposalId,
      snapshot.selectedId,
      decision,
    );
    if (!result.ok) {
      setPending(false);
      setMessage(result.message);
      return;
    }
    setSnapshot(result.snapshot);
    setPending(false);
  }

  const selected = snapshot.conversations.find((row) => row.id === snapshot.selectedId) ?? null;
  const openProposals = snapshot.proposals.filter((row) => row.status === "open");

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-heading text-lg font-semibold tracking-tight">AI Copilot</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Project-scoped answers for {projectName}. Verified facts, inferences, unknowns, approved
            decisions, and proposed changes are labeled. Approved requirements never change unless you
            accept a proposal.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{providerLabel}</Badge>
          <CapabilityBadge capability="copilot" />
        </div>
      </div>

      {!aiConfigured ? (
        <p className="text-sm text-muted-foreground">
          No AI provider is configured. Answers use retrieved project evidence only and stay
          deterministic.
        </p>
      ) : null}
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}

      <div className="grid min-h-[32rem] overflow-hidden rounded-xl border bg-card lg:grid-cols-[16rem_1fr]">
        <aside className="flex flex-col gap-3 border-b bg-muted/30 p-4 lg:border-r lg:border-b-0">
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              onClick={() => void startThread("project")}
              disabled={pending}
              size="sm"
              data-testid="copilot-new-conversation"
            >
              New conversation
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void startThread("fixture")}
              disabled={pending}
              size="sm"
            >
              Sample checkout thread
            </Button>
          </div>
          {snapshot.conversations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No stored conversations for this project.
            </p>
          ) : (
            <ul className="space-y-1">
              {snapshot.conversations.map((conversation) => (
                <li key={conversation.id}>
                  <button
                    type="button"
                    data-testid="copilot-conversation"
                    className={`w-full rounded-md px-2 py-1.5 text-left text-sm ${
                      conversation.id === snapshot.selectedId
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:bg-muted"
                    }`}
                    onClick={() => void refresh(conversation.id)}
                  >
                    {conversation.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <div className="flex min-h-[24rem] flex-col">
          <div className="flex-1 space-y-3 overflow-y-auto p-4" data-testid="copilot-messages">
            {!selected ? (
              <EmptyState
                title="Ask about this project"
                description="Start a conversation to retrieve requirements, business rules, repository evidence, and decisions for this project only."
                icon={<MessageSquareIcon className="size-4" />}
              />
            ) : snapshot.messages.length === 0 ? (
              <EmptyState
                title={selected.source === "fixture" ? "Sample thread ready" : "Empty thread"}
                description="Messages persist on this project. Other organizations cannot read them."
              />
            ) : (
              snapshot.messages.map((row) => <MessageBubble key={row.id} message={row} />)
            )}
          </div>
          <form onSubmit={(event) => void send(event)} className="border-t p-4">
            <Textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={`Message Copilot about ${projectName}`}
              rows={3}
              disabled={!selected || pending}
              data-testid="copilot-composer"
            />
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                {selected
                  ? `Bound provider: ${selected.provider}. Usage events: ${snapshot.usage.length}.`
                  : "Select or create a conversation."}
              </p>
              <Button
                type="submit"
                disabled={!selected || pending || draft.trim().length === 0}
                data-testid="copilot-send"
              >
                Send
              </Button>
            </div>
          </form>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Change proposals</CardTitle>
          <CardDescription>
            Accepting writes a versioned blueprint snapshot. Rejecting leaves approved requirements
            unchanged.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {snapshot.proposals.length === 0 ? (
            <p className="text-sm text-muted-foreground">No proposals for this project.</p>
          ) : (
            snapshot.proposals.map((proposal) => (
              <ProposalRow
                key={proposal.id}
                proposal={proposal}
                pending={pending}
                onDecide={decide}
              />
            ))
          )}
          {openProposals.length === 0 && snapshot.blueprintVersions.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              Blueprint versions: {snapshot.blueprintVersions.map((row) => row.version).join(", ")}.
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function MessageBubble({ message }: { message: StoredCopilotMessage }) {
  const structured = isStructured(message.payload) ? message.payload : null;
  return (
    <div
      className={`rounded-lg border px-3 py-2 text-sm ${
        message.role === "user" ? "border-border bg-background" : "border-primary/20 bg-accent/40"
      }`}
    >
      <p className="whitespace-pre-wrap">{message.content}</p>
      {structured ? (
        <div className="mt-2 space-y-2">
          {structured.claims.map((claim, index) => (
            <div key={`${message.id}-claim-${index}`} className="space-y-1">
              <Badge variant="secondary">{epistemicLabel(claim.epistemic)}</Badge>
              {claim.citations.length > 0 ? (
                <p className="text-xs text-muted-foreground" data-testid="copilot-citations">
                  {claim.citations.map((citation) => `${citation.kind}:${citation.ref}`).join(" · ")}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ProposalRow({
  proposal,
  pending,
  onDecide,
}: {
  proposal: StoredProposal;
  pending: boolean;
  onDecide: (proposalId: string, decision: "accepted" | "rejected") => Promise<void>;
}) {
  return (
    <div className="rounded-lg border p-3" data-testid="copilot-proposal">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{proposal.title}</p>
        <Badge variant="outline">{proposal.status}</Badge>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{proposal.summary}</p>
      <p className="mt-2 text-xs text-muted-foreground">
        Business: {proposal.draft.impact.business} Technical: {proposal.draft.impact.technical}
      </p>
      {proposal.status === "open" ? (
        <div className="mt-3 flex gap-2">
          <Button size="sm" disabled={pending} onClick={() => void onDecide(proposal.id, "accepted")}>
            Approve
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            data-testid="copilot-proposal-reject"
            onClick={() => void onDecide(proposal.id, "rejected")}
          >
            Reject
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function isStructured(value: StoredCopilotMessage["payload"]): value is CopilotStructuredResponse {
  return "claims" in value && Array.isArray(value.claims);
}

function epistemicLabel(kind: EpistemicKind): string {
  switch (kind) {
    case "verified":
      return "Verified fact";
    case "inferred":
      return "Inferred";
    case "unknown":
      return "Unknown";
    case "approved_decision":
      return "Approved decision";
    case "proposed_change":
      return "Proposed change";
  }
}
