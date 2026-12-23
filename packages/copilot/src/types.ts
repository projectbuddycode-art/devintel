export const EPISTEMIC_KINDS = [
  "verified",
  "inferred",
  "unknown",
  "approved_decision",
  "proposed_change",
] as const;

export type EpistemicKind = (typeof EPISTEMIC_KINDS)[number];

export const CITATION_KINDS = [
  "requirement",
  "business_rule",
  "evidence",
  "decision",
  "architecture",
  "alignment",
  "finding",
  "message",
] as const;

export type CitationKind = (typeof CITATION_KINDS)[number];

export type ScopedRecord = {
  organizationId: string;
  projectId: string;
};

export type ContextRequirement = ScopedRecord & {
  id: string;
  ref: string;
  title: string;
  statement: string;
};

export type ContextBusinessRule = ScopedRecord & {
  id: string;
  ref: string;
  title: string;
  statement: string;
};

export type ContextEvidence = ScopedRecord & {
  id: string;
  filePath: string;
  symbol: string | null;
  kind: string;
  commitSha: string | null;
  excerpt: string | null;
};

export type ContextDecision = ScopedRecord & {
  id: string;
  title: string;
  rationale: string | null;
  status: "proposed" | "accepted" | "rejected" | "superseded";
};

export type ContextArchitecture = ScopedRecord & {
  id: string;
  name: string;
  kind: string;
};

export type ContextAlignment = ScopedRecord & {
  id: string;
  requirementRef: string;
  status: string;
  explanation: string;
};

export type ContextHealthFinding = ScopedRecord & {
  id: string;
  ruleId: string;
  title: string;
  status: string;
  businessExplanation: string;
  technicalExplanation: string;
  recommendedCorrection: string;
};

export type ProjectContext = {
  organizationId: string;
  projectId: string;
  projectName: string;
  requirements: ContextRequirement[];
  businessRules: ContextBusinessRule[];
  evidence: ContextEvidence[];
  decisions: ContextDecision[];
  architecture: ContextArchitecture[];
  alignment: ContextAlignment[];
  healthFindings: ContextHealthFinding[];
};

export type RetrievedFact = {
  kind: CitationKind;
  ref: string;
  title: string;
  text: string;
  epistemic: Extract<EpistemicKind, "verified" | "approved_decision">;
};

export type Citation = {
  kind: CitationKind;
  ref: string;
  title: string;
};

export type CopilotClaim = {
  text: string;
  epistemic: EpistemicKind;
  citations: Citation[];
};

export type BlueprintChange = {
  op: "add" | "update" | "retire";
  kind: "requirement" | "business_rule" | "decision";
  ref: string;
  title: string;
  statement: string;
};

export type ChangeImpact = {
  business: string;
  technical: string;
  requirementsAffected: string[];
};

export type CopilotProposalDraft = {
  title: string;
  summary: string;
  impact: ChangeImpact;
  blueprintChanges: BlueprintChange[];
};

export type CopilotStructuredResponse = {
  answer: string;
  claims: CopilotClaim[];
  unknown: string[];
  proposal: CopilotProposalDraft | null;
};

export type ChatTurn = {
  role: "user" | "assistant" | "system";
  content: string;
};

export type BlueprintVersion = {
  version: number;
  label: string;
  proposalId: string | null;
  requirements: ContextRequirement[];
  businessRules: ContextBusinessRule[];
  createdAt: string;
};
