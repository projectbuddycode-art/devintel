import { projectBlueprintSchema, type ExtractionItemDraft, type ProjectBlueprint } from "../schemas";

export function buildBlueprint(input: {
  title: string;
  summary: string;
  items: ExtractionItemDraft[];
}): ProjectBlueprint {
  const titles = (kind: ExtractionItemDraft["kind"]): string[] =>
    input.items.filter((item) => item.kind === kind).map((item) => `${item.title}: ${item.statement}`);

  return projectBlueprintSchema.parse({
    title: input.title,
    summary: input.summary,
    explicitCount: input.items.filter((item) => item.provenance === "explicit").length,
    inferredCount: input.items.filter((item) => item.provenance === "inferred").length,
    sections: {
      objectives: titles("objective"),
      requirements: titles("requirement"),
      businessRules: titles("business_rule"),
      workflows: titles("workflow"),
      dependencies: titles("dependency"),
      ambiguities: titles("ambiguity"),
      contradictions: titles("contradiction"),
    },
  });
}

export function firstParagraph(text: string): string {
  const block = text.replace(/\r\n/g, "\n").split(/\n{2,}/)[0];
  return (block ?? text).replace(/^#.+\n/, "").trim().slice(0, 400);
}
