import { z } from "zod";
import { CITATION_KINDS, EPISTEMIC_KINDS } from "./types";

export const citationSchema = z.object({
  kind: z.enum(CITATION_KINDS),
  ref: z.string().min(1),
  title: z.string().min(1),
});

export const claimSchema = z.object({
  text: z.string().min(1),
  epistemic: z.enum(EPISTEMIC_KINDS),
  citations: z.array(citationSchema),
});

export const blueprintChangeSchema = z.object({
  op: z.enum(["add", "update", "retire"]),
  kind: z.enum(["requirement", "business_rule", "decision"]),
  ref: z.string().min(1),
  title: z.string().min(1),
  statement: z.string().min(1),
});

export const proposalDraftSchema = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  impact: z.object({
    business: z.string().min(1),
    technical: z.string().min(1),
    requirementsAffected: z.array(z.string()),
  }),
  blueprintChanges: z.array(blueprintChangeSchema),
});

export const copilotResponseSchema = z.object({
  answer: z.string().min(1),
  claims: z.array(claimSchema).min(1),
  unknown: z.array(z.string()),
  proposal: proposalDraftSchema.nullable(),
});
