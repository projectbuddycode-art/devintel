import type { AiGateway } from "../ai/gateway";
import { createAiGateway } from "../ai/gateway";
import { extractText } from "../files/extract-text";
import { hashFileBytes } from "../files/hash";
import { validateUpload } from "../files/validate";
import {
  extractionItemSchema,
  extractionStatsSchema,
  type AiExtraction,
  type ExtractionItemDraft,
  type ExtractionStats,
  type ProjectBlueprint,
  type SourceFormat,
} from "../schemas";
import { buildBlueprint, firstParagraph } from "./blueprint";
import { detectAmbiguitiesAndContradictions, extractExplicitItems } from "./explicit";

export type ProcessDocumentInput = {
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
  title?: string;
  knownChecksum?: string | null;
};

export type ProcessDocumentSuccess = {
  ok: true;
  duplicate: boolean;
  checksum: string;
  format: SourceFormat;
  text: string;
  items: ExtractionItemDraft[];
  blueprint: ProjectBlueprint;
  stats: ExtractionStats;
  aiError: string | null;
};

export type ProcessDocumentFailure = {
  ok: false;
  message: string;
};

export type ProcessDocumentResult = ProcessDocumentSuccess | ProcessDocumentFailure;

function inferredAcceptanceCriteria(items: ExtractionItemDraft[]): ExtractionItemDraft[] {
  const requirements = items.filter((item) => item.kind === "requirement");
  const existing = new Set(
    items
      .filter((item) => item.kind === "acceptance_criterion")
      .map((item) => {
        const payload = item.payload;
        const key = payload["requirementKey"];
        return typeof key === "string" ? key : item.title;
      }),
  );

  const generated: ExtractionItemDraft[] = [];
  let sortOrder = items.length;
  for (const requirement of requirements) {
    if (existing.has(requirement.stableKey)) {
      continue;
    }
    generated.push(
      extractionItemSchema.parse({
        stableKey: `AC-GEN-${requirement.stableKey}`,
        kind: "acceptance_criterion",
        provenance: "inferred",
        title: `${requirement.stableKey} acceptance`,
        statement: `Given the documented requirement ${requirement.stableKey}, when it is exercised, then: ${requirement.statement}`,
        sourceRef: `Derived from ${requirement.stableKey}`,
        quote: null,
        payload: { requirementKey: requirement.stableKey, derived: true },
        sortOrder: sortOrder++,
      }),
    );
  }
  return generated;
}

function mergeAiItems(existing: ExtractionItemDraft[], ai: AiExtraction): ExtractionItemDraft[] {
  const keys = new Set(existing.map((item) => `${item.kind}:${item.statement.toLowerCase()}`));
  const extras: ExtractionItemDraft[] = [];
  let sortOrder = existing.length;

  const groups = [
    ["requirement", ai.requirements],
    ["objective", ai.objectives],
    ["business_rule", ai.businessRules],
    ["workflow", ai.workflows],
    ["acceptance_criterion", ai.acceptanceCriteria],
    ["dependency", ai.dependencies],
    ["ambiguity", ai.ambiguities],
    ["contradiction", ai.contradictions],
  ] as const;

  for (const [kind, rows] of groups) {
    for (const row of rows) {
      const fingerprint = `${kind}:${row.statement.toLowerCase()}`;
      if (keys.has(fingerprint)) {
        continue;
      }
      keys.add(fingerprint);
      extras.push(
        extractionItemSchema.parse({
          stableKey: `INF-${kind}-${extras.length + 1}`,
          kind,
          provenance: "inferred",
          title: row.title,
          statement: row.statement,
          sourceRef: row.sourceRef,
          quote: null,
          payload: {},
          sortOrder: sortOrder++,
        }),
      );
    }
  }

  return extras;
}

export type ProcessExtractedTextInput = {
  title: string;
  text: string;
  checksum: string;
  format: SourceFormat;
  byteSize: number;
};

export async function processExtractedText(
  input: ProcessExtractedTextInput,
  gateway: AiGateway = createAiGateway(),
): Promise<ProcessDocumentSuccess> {
  const explicit = extractExplicitItems({ title: input.title, text: input.text });
  const findings = detectAmbiguitiesAndContradictions(explicit, input.text);
  let items = [...explicit, ...findings, ...inferredAcceptanceCriteria([...explicit, ...findings])];
  let aiError: string | null = null;
  let aiUsed = false;

  const aiResult = await gateway.completeExtraction({
    documentTitle: input.title,
    text: input.text.slice(0, 24_000),
  });
  if (aiResult.ok) {
    aiUsed = true;
    items = [...items, ...mergeAiItems(items, aiResult.data)];
  } else if (gateway.configured) {
    aiError = aiResult.reason;
  }

  const blueprint = buildBlueprint({
    title: input.title,
    summary: firstParagraph(input.text),
    items,
  });

  return {
    ok: true,
    duplicate: false,
    checksum: input.checksum,
    format: input.format,
    text: input.text,
    items,
    blueprint,
    stats: extractionStatsSchema.parse({
      byteSize: input.byteSize,
      textLength: input.text.length,
      itemCount: items.length,
      explicitCount: items.filter((item) => item.provenance === "explicit").length,
      inferredCount: items.filter((item) => item.provenance === "inferred").length,
      aiUsed,
      duplicate: false,
    }),
    aiError,
  };
}

export async function processDocument(
  input: ProcessDocumentInput,
  gateway: AiGateway = createAiGateway(),
): Promise<ProcessDocumentResult> {
  const validated = validateUpload({
    filename: input.filename,
    mimeType: input.mimeType,
    byteSize: input.bytes.byteLength,
  });
  if (!validated.ok) {
    return validated;
  }

  const checksum = hashFileBytes(input.bytes);
  if (input.knownChecksum && input.knownChecksum === checksum) {
    return {
      ok: true,
      duplicate: true,
      checksum,
      format: validated.format,
      text: "",
      items: [],
      blueprint: buildBlueprint({
        title: input.title ?? input.filename,
        summary: "Duplicate content was not reprocessed.",
        items: [],
      }),
      stats: extractionStatsSchema.parse({
        byteSize: input.bytes.byteLength,
        textLength: 0,
        itemCount: 0,
        explicitCount: 0,
        inferredCount: 0,
        aiUsed: false,
        duplicate: true,
      }),
      aiError: null,
    };
  }

  const extracted = await extractText(input.bytes, validated.format);
  if (!extracted.ok) {
    return extracted;
  }

  return processExtractedText(
    {
      title: input.title ?? stripExtension(input.filename),
      text: extracted.text,
      checksum,
      format: validated.format,
      byteSize: input.bytes.byteLength,
    },
    gateway,
  );
}

function stripExtension(filename: string): string {
  return filename.replace(/\.[^.]+$/, "");
}

export function findDuplicateChecksum(
  existingChecksums: readonly string[],
  checksum: string,
): boolean {
  return existingChecksums.includes(checksum);
}
