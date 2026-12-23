import { z } from "zod";

export const SOURCE_FORMATS = ["pdf", "docx", "txt", "md", "csv"] as const;
export type SourceFormat = (typeof SOURCE_FORMATS)[number];

export const EXTRACTION_ITEM_KINDS = [
  "requirement",
  "objective",
  "business_rule",
  "workflow",
  "acceptance_criterion",
  "dependency",
  "ambiguity",
  "contradiction",
] as const;
export type ExtractionItemKind = (typeof EXTRACTION_ITEM_KINDS)[number];

export const PROVENANCE_KINDS = ["explicit", "inferred"] as const;
export type Provenance = (typeof PROVENANCE_KINDS)[number];

export const EXTRACTION_ITEM_STATUSES = ["proposed", "approved", "rejected"] as const;
export type ExtractionItemStatus = (typeof EXTRACTION_ITEM_STATUSES)[number];

export const EXTRACTION_RUN_STATUSES = [
  "queued",
  "running",
  "awaiting_review",
  "approved",
  "rejected",
  "failed",
  "skipped_duplicate",
] as const;
export type ExtractionRunStatus = (typeof EXTRACTION_RUN_STATUSES)[number];

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const sourceFormatSchema = z.enum(SOURCE_FORMATS);
export const provenanceSchema = z.enum(PROVENANCE_KINDS);
export const extractionItemKindSchema = z.enum(EXTRACTION_ITEM_KINDS);

export const extractionItemSchema = z.object({
  stableKey: z.string().min(1),
  kind: extractionItemKindSchema,
  provenance: provenanceSchema,
  title: z.string().min(1),
  statement: z.string().min(1),
  sourceRef: z.string().min(1),
  quote: z.string().nullable(),
  payload: z.record(z.string(), z.unknown()).default({}),
  sortOrder: z.number().int().nonnegative().default(0),
});

export type ExtractionItemDraft = z.infer<typeof extractionItemSchema>;

export const projectBlueprintSchema = z.object({
  title: z.string().min(1),
  summary: z.string(),
  explicitCount: z.number().int().nonnegative(),
  inferredCount: z.number().int().nonnegative(),
  sections: z.object({
    objectives: z.array(z.string()),
    requirements: z.array(z.string()),
    businessRules: z.array(z.string()),
    workflows: z.array(z.string()),
    dependencies: z.array(z.string()),
    ambiguities: z.array(z.string()),
    contradictions: z.array(z.string()),
  }),
});

export type ProjectBlueprint = z.infer<typeof projectBlueprintSchema>;

export const aiExtractionSchema = z.object({
  requirements: z.array(
    z.object({
      title: z.string().min(1),
      statement: z.string().min(1),
      sourceRef: z.string().min(1),
    }),
  ),
  objectives: z.array(
    z.object({
      title: z.string().min(1),
      statement: z.string().min(1),
      sourceRef: z.string().min(1),
    }),
  ),
  businessRules: z.array(
    z.object({
      title: z.string().min(1),
      statement: z.string().min(1),
      sourceRef: z.string().min(1),
    }),
  ),
  workflows: z.array(
    z.object({
      title: z.string().min(1),
      statement: z.string().min(1),
      sourceRef: z.string().min(1),
    }),
  ),
  acceptanceCriteria: z.array(
    z.object({
      title: z.string().min(1),
      statement: z.string().min(1),
      sourceRef: z.string().min(1),
      requirementKey: z.string().optional(),
    }),
  ),
  dependencies: z.array(
    z.object({
      title: z.string().min(1),
      statement: z.string().min(1),
      sourceRef: z.string().min(1),
    }),
  ),
  ambiguities: z.array(
    z.object({
      title: z.string().min(1),
      statement: z.string().min(1),
      sourceRef: z.string().min(1),
    }),
  ),
  contradictions: z.array(
    z.object({
      title: z.string().min(1),
      statement: z.string().min(1),
      sourceRef: z.string().min(1),
    }),
  ),
});

export type AiExtraction = z.infer<typeof aiExtractionSchema>;

export const extractionStatsSchema = z.object({
  byteSize: z.number().int().nonnegative(),
  textLength: z.number().int().nonnegative(),
  itemCount: z.number().int().nonnegative(),
  explicitCount: z.number().int().nonnegative(),
  inferredCount: z.number().int().nonnegative(),
  aiUsed: z.boolean(),
  duplicate: z.boolean(),
});

export type ExtractionStats = z.infer<typeof extractionStatsSchema>;
