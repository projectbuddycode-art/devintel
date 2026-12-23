import type {
  BlueprintChange,
  BlueprintVersion,
  ContextBusinessRule,
  ContextRequirement,
  CopilotProposalDraft,
  ProjectContext,
} from "./types";

export type AppliedBlueprint = {
  version: BlueprintVersion;
  requirements: ContextRequirement[];
  businessRules: ContextBusinessRule[];
};

export function currentBlueprint(
  context: ProjectContext,
  versions: readonly BlueprintVersion[],
): { requirements: ContextRequirement[]; businessRules: ContextBusinessRule[]; version: number } {
  const latest = versions[versions.length - 1];
  if (!latest) {
    return {
      requirements: context.requirements,
      businessRules: context.businessRules,
      version: 1,
    };
  }
  return {
    requirements: latest.requirements,
    businessRules: latest.businessRules,
    version: latest.version,
  };
}

export function applyApprovedProposal(
  context: ProjectContext,
  versions: readonly BlueprintVersion[],
  proposalId: string,
  draft: CopilotProposalDraft,
  createdAt: string,
): AppliedBlueprint {
  const current = currentBlueprint(context, versions);
  let requirements = current.requirements.map((row) => ({ ...row }));
  let rules = current.businessRules.map((row) => ({ ...row }));

  for (const change of draft.blueprintChanges) {
    if (change.kind === "requirement") {
      requirements = applyChange(requirements, change, context);
    }
    if (change.kind === "business_rule") {
      rules = applyChange(rules, change, context);
    }
  }

  return {
    version: {
      version: current.version + 1,
      label: draft.title,
      proposalId,
      requirements,
      businessRules: rules,
      createdAt,
    },
    requirements,
    businessRules: rules,
  };
}

function applyChange<T extends ContextRequirement | ContextBusinessRule>(
  rows: T[],
  change: BlueprintChange,
  context: ProjectContext,
): T[] {
  if (change.op === "add") {
    const next = {
      organizationId: context.organizationId,
      projectId: context.projectId,
      id: `${change.kind}-${change.ref}`,
      ref: change.ref,
      title: change.title,
      statement: change.statement,
    } as T;
    return [...rows, next];
  }
  if (change.op === "retire") {
    return rows.filter((row) => row.ref !== change.ref);
  }
  return rows.map((row) =>
    row.ref === change.ref ? { ...row, title: change.title, statement: change.statement } : row,
  );
}
