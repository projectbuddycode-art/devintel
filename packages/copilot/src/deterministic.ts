import { retrieveFacts } from "./retrieve";
import type {
  ChatTurn,
  CopilotClaim,
  CopilotProposalDraft,
  CopilotStructuredResponse,
  ProjectContext,
  RetrievedFact,
} from "./types";

export function deterministicResponse(
  context: ProjectContext,
  query: string,
  history: readonly ChatTurn[],
): CopilotStructuredResponse {
  const facts = retrieveFacts(context, query);
  const proposal = maybeProposal(query, facts);
  if (facts.length === 0) {
    return {
      answer: `No verified evidence in ${context.projectName} matches this question. That absence is unknown information, not a negative proof.`,
      claims: [
        {
          text: `Nothing in the current ${context.projectName} context answers: ${query}`,
          epistemic: "unknown",
          citations: [],
        },
      ],
      unknown: [query],
      proposal,
    };
  }

  const claims: CopilotClaim[] = facts.map((fact) => ({
    text: fact.text,
    epistemic: fact.epistemic === "approved_decision" ? ("approved_decision" as const) : ("verified" as const),
    citations: [{ kind: fact.kind, ref: fact.ref, title: fact.title }],
  }));

  if (proposal) {
    claims.push({
      text: proposal.summary,
      epistemic: "proposed_change",
      citations: proposal.blueprintChanges.map((change) => ({
        kind: change.kind === "decision" ? "decision" : change.kind,
        ref: change.ref,
        title: change.title,
      })),
    });
  }

  const prior = history
    .filter((turn) => turn.role === "user")
    .map((turn) => turn.content)
    .slice(-2);

  return {
    answer: [
      `Verified facts for ${context.projectName}:`,
      ...facts.map((fact) => `- ${fact.ref}: ${fact.text}`),
      proposal ? `Proposed change (not applied): ${proposal.summary}` : null,
      facts.some((fact) => fact.kind === "finding")
        ? "Copilot cannot approve or push remediations. Use the Health approval workflow."
        : null,
      prior.length > 0 ? `Prior user turns in this thread: ${prior.length}.` : null,
    ]
      .filter((line): line is string => line !== null)
      .join("\n"),
    claims,
    unknown: [],
    proposal,
  };
}

function maybeProposal(query: string, facts: readonly RetrievedFact[]): CopilotProposalDraft | null {
  if (!/\b(propose|change|update|replace|retire)\b/i.test(query)) {
    return null;
  }
  const requirement = facts.find((fact) => fact.kind === "requirement");
  if (!requirement) {
    return null;
  }
  return {
    title: `Update ${requirement.ref}`,
    summary: `Proposed conversational change to ${requirement.ref}. Approved requirements are not modified until this proposal is accepted.`,
    impact: {
      business: `${requirement.ref} product language would change only after approval.`,
      technical: "Implementation and tests would need to be re-checked against the new statement.",
      requirementsAffected: [requirement.ref],
    },
    blueprintChanges: [
      {
        op: "update",
        kind: "requirement",
        ref: requirement.ref,
        title: requirement.title,
        statement: requirement.text,
      },
    ],
  };
}
