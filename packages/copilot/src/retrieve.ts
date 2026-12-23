import type { ProjectContext, RetrievedFact } from "./types";

const STOP = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "into",
  "shall",
  "must",
  "when",
  "then",
  "what",
  "does",
  "about",
  "project",
]);

export function tokenize(value: string): string[] {
  const tokens = value
    .toLowerCase()
    .split(/[^a-z0-9]+/g)
    .filter((token) => token.length > 2 && !STOP.has(token));
  const stems = tokens.flatMap((token) =>
    token.endsWith("s") && token.length > 4 ? [token.slice(0, -1)] : [],
  );
  return [...tokens, ...stems];
}

export function retrieveFacts(context: ProjectContext, query: string, limit = 8): RetrievedFact[] {
  const queryTokens = new Set(tokenize(query));
  const scored: { score: number; fact: RetrievedFact }[] = [];

  for (const requirement of context.requirements) {
    scored.push({
      score: overlap(queryTokens, `${requirement.ref} ${requirement.title} ${requirement.statement}`),
      fact: {
        kind: "requirement",
        ref: requirement.ref,
        title: requirement.title,
        text: requirement.statement,
        epistemic: "verified",
      },
    });
  }
  for (const rule of context.businessRules) {
    scored.push({
      score: overlap(queryTokens, `${rule.ref} ${rule.title} ${rule.statement}`),
      fact: {
        kind: "business_rule",
        ref: rule.ref,
        title: rule.title,
        text: rule.statement,
        epistemic: "verified",
      },
    });
  }
  for (const item of context.evidence) {
    scored.push({
      score: overlap(
        queryTokens,
        `${item.filePath} ${item.symbol ?? ""} ${item.kind} ${item.excerpt ?? ""}`,
      ),
      fact: {
        kind: "evidence",
        ref: item.filePath,
        title: item.symbol ?? item.filePath,
        text: item.excerpt ?? `${item.kind} at ${item.filePath}`,
        epistemic: "verified",
      },
    });
  }
  for (const decision of context.decisions) {
    scored.push({
      score: overlap(queryTokens, `${decision.title} ${decision.rationale ?? ""} ${decision.status}`),
      fact: {
        kind: "decision",
        ref: decision.id,
        title: decision.title,
        text: `${decision.status}: ${decision.rationale ?? decision.title}`,
        epistemic: decision.status === "accepted" ? "approved_decision" : "verified",
      },
    });
  }
  for (const component of context.architecture) {
    scored.push({
      score: overlap(queryTokens, `${component.name} ${component.kind}`),
      fact: {
        kind: "architecture",
        ref: component.id,
        title: component.name,
        text: `${component.kind} ${component.name}`,
        epistemic: "verified",
      },
    });
  }
  for (const finding of context.alignment) {
    scored.push({
      score: overlap(queryTokens, `${finding.requirementRef} ${finding.status} ${finding.explanation}`),
      fact: {
        kind: "alignment",
        ref: finding.requirementRef,
        title: `${finding.requirementRef} ${finding.status}`,
        text: finding.explanation,
        epistemic: "verified",
      },
    });
  }
  const healthBoost = /\b(issue|finding|security|webhook|root|fix|diff|correction|vulnerability)\b/i.test(
    query,
  )
    ? 3
    : 0;
  for (const finding of context.healthFindings) {
    scored.push({
      score:
        overlap(
          queryTokens,
          `${finding.ruleId} ${finding.title} ${finding.businessExplanation} ${finding.technicalExplanation} ${finding.recommendedCorrection}`,
        ) + healthBoost,
      fact: {
        kind: "finding",
        ref: finding.ruleId,
        title: finding.title,
        text: `${finding.businessExplanation} Technical: ${finding.technicalExplanation} Recommended correction: ${finding.recommendedCorrection} Status: ${finding.status}. Copilot cannot approve or push this change.`,
        epistemic: "verified",
      },
    });
  }

  return scored
    .filter((row) => row.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, limit)
    .map((row) => row.fact);
}

function overlap(queryTokens: Set<string>, haystack: string): number {
  if (queryTokens.size === 0) {
    return 0;
  }
  const tokens = tokenize(haystack);
  let hits = 0;
  for (const token of tokens) {
    if (queryTokens.has(token)) {
      hits += 1;
    }
  }
  return hits;
}
