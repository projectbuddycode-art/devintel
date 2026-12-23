import { z } from "zod";
import type { ExtractionItemDraft } from "../schemas";

export const promotionDecisionSchema = z.object({
  itemKeys: z.array(z.string().min(1)).min(1),
});

export type PromotionDecision = z.infer<typeof promotionDecisionSchema>;

export type PromotedRequirement = {
  key: string;
  title: string;
  statement: string;
  documentQuote: string | null;
  sourceRef: string;
  provenance: "explicit" | "inferred";
  acceptanceCriteria: string[];
};

export type PromotedKnowledge = {
  requirements: PromotedRequirement[];
  objectives: ExtractionItemDraft[];
  businessRules: ExtractionItemDraft[];
  workflows: ExtractionItemDraft[];
  dependencies: ExtractionItemDraft[];
};

export function promoteApprovedItems(
  items: ExtractionItemDraft[],
  itemKeys: readonly string[],
): PromotedKnowledge {
  const allowed = new Set(itemKeys);
  const selected = items.filter((item) => allowed.has(item.stableKey));
  const requirements = selected.filter((item) => item.kind === "requirement");
  const criteria = selected.filter((item) => item.kind === "acceptance_criterion");

  return {
    requirements: requirements.map((requirement) => ({
      key: requirement.stableKey,
      title: requirement.title,
      statement: requirement.statement,
      documentQuote: requirement.quote,
      sourceRef: requirement.sourceRef,
      provenance: requirement.provenance,
      acceptanceCriteria: criteria
        .filter((item) => {
          const linked = item.payload["requirementKey"];
          return linked === requirement.stableKey || item.title.startsWith(requirement.stableKey);
        })
        .map((item) => item.statement),
    })),
    objectives: selected.filter((item) => item.kind === "objective"),
    businessRules: selected.filter((item) => item.kind === "business_rule"),
    workflows: selected.filter((item) => item.kind === "workflow"),
    dependencies: selected.filter((item) => item.kind === "dependency"),
  };
}
