import type {
  ContextAlignment,
  ContextArchitecture,
  ContextBusinessRule,
  ContextDecision,
  ContextEvidence,
  ContextHealthFinding,
  ContextRequirement,
  ProjectContext,
  ScopedRecord,
} from "./types";

export type ContextSources = {
  organizationId: string;
  projectId: string;
  projectName: string;
  requirements: ContextRequirement[];
  businessRules: ContextBusinessRule[];
  evidence: ContextEvidence[];
  decisions: ContextDecision[];
  architecture: ContextArchitecture[];
  alignment: ContextAlignment[];
  healthFindings?: ContextHealthFinding[];
};

export function assembleContext(input: ContextSources): ProjectContext {
  const scoped = {
    organizationId: input.organizationId,
    projectId: input.projectId,
  };
  const healthFindings = input.healthFindings ?? [];
  assertScope("requirement", input.requirements, scoped);
  assertScope("business_rule", input.businessRules, scoped);
  assertScope("evidence", input.evidence, scoped);
  assertScope("decision", input.decisions, scoped);
  assertScope("architecture", input.architecture, scoped);
  assertScope("alignment", input.alignment, scoped);
  assertScope("finding", healthFindings, scoped);

  return {
    organizationId: input.organizationId,
    projectId: input.projectId,
    projectName: input.projectName,
    requirements: input.requirements,
    businessRules: input.businessRules,
    evidence: input.evidence,
    decisions: input.decisions,
    architecture: input.architecture,
    alignment: input.alignment,
    healthFindings,
  };
}

function assertScope(kind: string, rows: readonly ScopedRecord[], expected: ScopedRecord): void {
  for (const row of rows) {
    if (row.organizationId !== expected.organizationId || row.projectId !== expected.projectId) {
      throw new Error(
        `Refusing to assemble ${kind} from another organization or project.`,
      );
    }
  }
}
